'use strict';
const core = require('./_lib/core');
const S = require('./_lib/store');
const mail = require('./_lib/mail');
const subs = require('./_lib/subs');
const { json, parse } = require('./_lib/http');
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'method' });
  const b = parse(event); if (!b) return json(400, { error: 'json' });
  if (b.company) return json(200, { ok: true, status: 'pending' }); // honeypot
  const { errs, data } = core.validateRequest(b);
  // inspiration photo (resized in the browser): JPEG/PNG/WebP data URL, max ~3 MB
  let photo = null;
  if (b.photo_data) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.photo_data));
    if (!m || m[2].length > 4200000) errs.push('photo'); else photo = { type: m[1], data: m[2] };
  }
  if (errs.length) return json(422, { error: 'invalid', fields: errs });
  const key = /^[a-z0-9]{12,40}$/i.test(b.request_key || '') ? b.request_key : '';
  try {
    const st = S.store(event);
    if (key) { // same submission sent twice (double tap, retry): answer with the first result, store nothing new
      const prev = await st.get('idem/' + key, { type: 'json' });
      if (prev) return json(200, Object.assign({ duplicate: true }, prev));
    }
    // Same person + same service + same day again within 15 minutes (e.g. reloaded page, new tab): return the first request.
    const who = (data.phone || '').replace(/\D/g, '').slice(-10) || (data.email || '').toLowerCase();
    const dupKey = who ? 'dup/' + require('crypto').createHash('sha256').update([who, data.service, data.variation || '', data.date || ''].join('|')).digest('hex').slice(0, 32) : '';
    if (dupKey) {
      const prev = await st.get(dupKey, { type: 'json' });
      if (prev && prev.res && Date.now() - prev.at < 15 * 60 * 1000) {
        const still = await st.get('appt/' + prev.res.id, { type: 'json' });
        if (still && still.status !== 'cancelled' && still.status !== 'declined') return json(200, Object.assign({ duplicate: true }, prev.res));
      }
    }
    const settings = core.mergeSettings(await S.getSettings(st));
    const slotsMode = core.hasHours(settings);
    const a = Object.assign({ id: S.newId(), created: new Date().toISOString(), status: 'pending', history: [] }, data);
    a.ref = core.refOf(a.id);
    a.duration = core.serviceDuration(a.service, a.variation);
    if (slotsMode) {
      if (!a.date || !a.time) return json(422, { error: 'invalid', fields: ['slot'] });
      const [appts, blocks] = await Promise.all([S.listJSON(st, 'appt/'), S.listJSON(st, 'block/')]);
      const ok = core.slotIsAvailable({ settings, appts, blocks, serviceId: a.service, variation: a.variation }, a.date, a.time);
      if (!ok) return json(409, { error: 'slot_taken' });
      const len = (a.duration || settings.step) + (a.duration ? settings.buffer : 0);
      a.locks = core.lockKeys(a.date, a.time, len, settings.step);
      if (!(await S.acquire(st, a.locks, a.id))) return json(409, { error: 'slot_taken' });
      if (settings.instant && a.duration) a.status = 'confirmed';
    } else {
      a.time = ''; // preference only — never presented as a reserved slot
      a.locks = [];
    }
    a.history.push({ at: a.created, what: a.status === 'confirmed' ? 'booked' : 'requested' });
    if (photo) { await st.setJSON('photo/' + a.id, photo); a.photo = true; }
    await st.setJSON('appt/' + a.id, a);
    const res = { ok: true, id: a.id, ref: a.ref, status: a.status, mode: slotsMode ? 'slots' : 'preference' };
    if (key) await st.setJSON('idem/' + key, res);
    if (dupKey) await st.setJSON(dupKey, { at: Date.now(), res });
    if ((b.newsletter === true || b.newsletter === 'yes') && a.email) { try { await subs.add(st, { email: a.email, name: a.name, lang: a.lang, source: 'reservation' }); } catch (e) { /* booking still succeeds */ } }
    // the request is saved: notifications are best-effort and bounded (each send aborts after 4 s)
    let emailed = false;
    try { [emailed] = await Promise.all([mail.notifyClient(a.status === 'confirmed' ? 'confirmed' : 'received', a), mail.notifyOwner(a)]); } catch (e) { /* saved anyway */ }
    return json(200, Object.assign({ emailed }, res));
  } catch (e) {
    console.error(e);
    return json(503, { error: 'unavailable' });
  }
};
