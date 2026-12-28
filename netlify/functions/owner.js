'use strict';
/* Owner API — requires a logged-in Netlify Identity user (registration is invite-only). */
const core = require('./_lib/core');
const S = require('./_lib/store');
const mail = require('./_lib/mail');
const subs = require('./_lib/subs');
const actions = require('./_lib/actions');
const { json, parse } = require('./_lib/http');

const sign = require('./_lib/sign');
const crypto = require('crypto');
const B_SITE = () => (require('../../content/site.json').business.site_url || '').replace(/\/$/, '');
/* Simple PIN sign-in for Dior's phone (OWNER_PIN env var, private). Gives a signed token valid 180 days. */
function pinUser(event) {
  const h = (event.headers || {}), auth = h.authorization || h.Authorization || '';
  const m = /^Bearer pin\.(.+)$/.exec(auth);
  return m && process.env.OWNER_PIN && sign.verify('owner-pin', m[1]) ? { email: 'dior (PIN)' } : null;
}
async function pinLogin(event, body) {
  const pin = String(body.pin || '').replace(/\s/g, ''), want = String(process.env.OWNER_PIN || '');
  if (!want) return json(503, { error: 'pin_not_set' });
  const st = S.store(event), now = Date.now();
  const f = (await st.get('auth/pinfail', { type: 'json' })) || { n: 0, since: now };
  if (now - f.since > 15 * 60e3) { f.n = 0; f.since = now; }
  if (f.n >= 8) return json(429, { error: 'locked' });
  const ok = pin.length === want.length && crypto.timingSafeEqual(Buffer.from(pin), Buffer.from(want));
  if (!ok) { f.n++; await st.setJSON('auth/pinfail', f); return json(401, { error: 'pin' }); }
  await st.setJSON('auth/pinfail', { n: 0, since: now });
  return json(200, { ok: true, token: sign.token('owner-pin', 180) });
}

function authorised(context, event) {
  const p = pinUser(event); if (p) return p;
  const u = context && context.clientContext && context.clientContext.user;
  if (!u) return null;
  const allow = (process.env.OWNER_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  if (allow.length && !allow.includes(String(u.email || '').toLowerCase())) return null;
  return u;
}

exports.handler = async (event, context) => {
  const q = event.queryStringParameters || {};
  const body = event.httpMethod === 'POST' ? parse(event) : {};
  if (body === null) return json(400, { error: 'json' });
  if ((q.action || body.action) === 'login') { try { return await pinLogin(event, body); } catch (e) { console.error(e); return json(503, { error: 'unavailable' }); } }
  const user = authorised(context, event);
  if (!user) return json(401, { error: 'auth' });
  const action = q.action || body.action;
  try {
    const st = S.store(event);
    const settings = core.mergeSettings(await S.getSettings(st));
    const load = id => st.get('appt/' + id, { type: 'json' });
    const save = a => st.setJSON('appt/' + a.id, a);
    const all = () => S.listJSON(st, 'appt/');
    const log = (a, what, extra) => { a.history = a.history || []; a.history.push(Object.assign({ at: new Date().toISOString(), what, by: user.email }, extra || {})); };

    async function place(a, date, time, duration) {
      // check against confirmed/pending appointments + blocks, ignoring this appointment, then lock
      const [appts, blocks] = await Promise.all([all(), S.listJSON(st, 'block/')]);
      const busy = core.busyIntervals(appts, blocks, settings, a.id);
      const s = core.abs(date, core.toMin(time)), e = s + duration + settings.buffer;
      if (core.overlaps(s, e, busy)) return false;
      const keys = core.lockKeys(date, time, duration + settings.buffer, settings.step);
      if (!(await S.acquire(st, keys, a.id))) return false;
      const old = (a.locks || []).filter(k => !keys.includes(k));
      await S.release(st, old, a.id);
      Object.assign(a, { date, time, duration, locks: keys });
      return true;
    }

    switch (action) {
      case 'list': {
        let list = await all();
        if (q.from) list = list.filter(a => !a.date || a.date >= q.from);
        if (q.to) list = list.filter(a => !a.date || a.date <= q.to);
        list.forEach(a => { a.channel = mail.channel(a); if (a.price_confirmed == null) a.price_est = core.variationPrice(a.service, a.variation); });
        list.sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time) || x.created.localeCompare(y.created));
        const blocks = await S.listJSON(st, 'block/');
        const services = core.services().map(x => ({ id: x.id, name: x.name.fr, duration_min: x.duration_min || null,
          variations: (x.variations || []).map(v => ({ name: v.name.fr, name_en: v.name.en, duration_min: v.duration_min || null, price_cad: v.price_cad == null ? null : v.price_cad })) }));
        return json(200, { appointments: list, blocks, settings, services, email: mail.configured(), review_url: mail.reviewUrl(), site_url: require('../../content/site.json').business.site_url });
      }
      case 'subscribers': {
        const list = (await S.listJSON(st, 'sub/')).filter(x => x.status === 'subscribed')
          .map(x => ({ key: subs.key(x.email).slice(4), email: x.email, name: x.name, lang: x.lang, since: x.first_at, consent_at: x.consent && x.consent.at, source: x.consent && x.consent.source, consent_text: x.consent && x.consent.text, brevo: !!x.brevo }));
        list.sort((x, y) => (y.since || '').localeCompare(x.since || ''));
        return json(200, { subscribers: list });
      }
      case 'unsubscribe': {
        const k = 'sub/' + String(body.key || '').replace(/[^a-f0-9]/g, '');
        const x = await st.get(k, { type: 'json' }); if (!x) return json(404, { error: 'not_found' });
        x.status = 'unsubscribed'; x.history = (x.history || []).concat([{ at: new Date().toISOString(), what: 'unsubscribed', by: user.email }]);
        await st.setJSON(k, x); return json(200, { ok: true });
      }
      case 'photo': {
        const ph = await st.get('photo/' + String(q.id || body.id).replace(/[^\w-]/g, ''), { type: 'json' });
        return ph ? json(200, ph) : json(404, { error: 'not_found' });
      }
      case 'propose':
      case 'confirm':
      case 'reschedule':
      case 'decline':
      case 'cancel': {
        const [code, res] = await actions.apply(st, settings, action, body, user.email);
        return json(code, res);
      }
      case 'message': { // free message from Dior, sent as a branded studio e-mail
        const a = await load(body.id); if (!a) return json(404, { error: 'not_found' });
        const text = core.clean(body.text, 2000); if (!text) return json(422, { error: 'text' });
        log(a, 'message', { text }); await save(a);
        const emailed = await mail.notifyClient('message', a, text);
        return json(200, { ok: true, appointment: a, emailed });
      }
      case 'review': { // Dior sent the review link herself (text / WhatsApp) or wants the e-mail now
        const a = await load(body.id); if (!a) return json(404, { error: 'not_found' });
        let emailed = false;
        if (body.send_email) emailed = await mail.notifyClient('review', a);
        a.review_sent = new Date().toISOString(); if (emailed) a.review_emailed = true;
        log(a, 'review_asked', { emailed }); await save(a);
        return json(200, { ok: true, appointment: a, emailed });
      }
      case 'receipt': { // Dior got paid: save (and optionally send) the receipt, which also carries the Google review link
        const a = await load(body.id); if (!a) return json(404, { error: 'not_found' });
        const R = require('./_lib/receipt');
        const r = R.build(a, body); if (!r) return json(422, { error: 'lines' });
        a.receipt = r; a.paid = true;
        const via = ['email', 'text', 'none'].includes(body.via) ? body.via : mail.channel(a);
        let emailed = false;
        if (via === 'email' && a.email) { const keep = a.contact_pref; a.contact_pref = 'email'; emailed = await mail.notifyClient('receipt', a); a.contact_pref = keep; }
        const link = R.url(a), first = String(a.name || '').split(' ')[0];
        const sms = (a.lang === 'en' ? `Hello ${first}, thank you for coming to Dior Braid Studio! Here is your receipt: ${link}` : `Bonjour ${first}, merci d’être venue chez Dior Braid Studio ! Voici votre reçu : ${link}`)
          + (mail.reviewUrl() ? (a.lang === 'en' ? ` If you loved your braids, a short Google review would mean a lot: ${B_SITE()}/avis` : ` Si vous avez aimé vos tresses, un petit avis Google m’aiderait énormément : ${B_SITE()}/avis`) : '') + (a.receipt.next ? ' ' + R.nextText(a, a.lang === 'en' ? 'en' : 'fr') + (a.lang === 'en' ? '. Book it here: ' : '. Pour le réserver : ') + R.nextUrl(a) : '') + ' 💛 Dior';
        if (via !== 'none') { a.receipt_sent = new Date().toISOString(); a.review_sent = a.review_sent || a.receipt_sent; a.receipt.via = via; }
        log(a, 'receipt', { total: r.total, via, emailed }); await save(a);
        return json(200, { ok: true, appointment: a, emailed, via, url: link, sms });
      }
      case 'delete': { // test or spam request: remove it completely and free the slot
        const a = await load(body.id); if (!a) return json(404, { error: 'not_found' });
        await S.release(st, a.locks || [], a.id); await st.delete('photo/' + a.id); await st.delete('appt/' + a.id);
        return json(200, { ok: true });
      }
      case 'note': {
        const a = await load(body.id); if (!a) return json(404, { error: 'not_found' });
        a.owner_note = core.clean(body.note, 2000); await save(a);
        return json(200, { ok: true, appointment: a });
      }
      case 'create': {
        const { errs, data } = core.validateRequest(Object.assign({ consent: true }, body));
        if (errs.length) return json(422, { error: 'invalid', fields: errs });
        const a = Object.assign({ id: S.newId(), created: new Date().toISOString(), status: 'pending', history: [], source: 'owner' }, data);
        const duration = Number(body.duration || core.serviceDuration(a.service, a.variation) || 0);
        if (!(duration >= 15) || !a.date || !a.time) return json(422, { error: 'need_slot' });
        if (!(await place(a, a.date, a.time, duration))) return json(409, { error: 'conflict' });
        a.status = 'confirmed'; log(a, 'created'); await save(a);
        return json(200, { ok: true, appointment: a });
      }
      case 'block': {
        const b = { id: S.newId(), date: body.date, end_date: body.end_date || body.date, all_day: !!body.all_day, start: body.start || '00:00', end: body.end || '23:59', label: core.clean(body.label, 120) };
        if (!core.isDate(b.date) || !core.isDate(b.end_date) || b.end_date < b.date || (!b.all_day && (!core.isTime(b.start) || !core.isTime(b.end) || (b.date === b.end_date && b.end <= b.start)))) return json(422, { error: 'invalid' });
        await st.setJSON('block/' + b.id, b);
        return json(200, { ok: true, block: b });
      }
      case 'unblock': { await st.delete('block/' + String(body.id).replace(/[^\w-]/g, '')); return json(200, { ok: true }); }
      case 'dates': { // “Mes dates”: open or close the chosen dates for clients
        const dates = [...new Set(Array.isArray(body.dates) ? body.dates : [])].slice(0, 100), open = body.open === true;
        const today = core.nowLocal().date;
        if (!dates.length || dates.some(x => !core.isDate(x) || x < today)) return json(422, { error: 'dates' });
        if (open && (!core.isTime(body.start) || !core.isTime(body.end) || body.end <= body.start)) return json(422, { error: 'hours' });
        for (const k of Object.keys(settings.dates)) if (k < today) delete settings.dates[k];
        let blocks = await S.listJSON(st, 'block/');
        const before = blocks;
        for (const x of dates) {
          settings.dates[x] = open ? [[body.start, body.end]] : [];
          if (!open) continue;
          const { remove, add } = core.openBlocks(blocks, x);
          blocks = blocks.filter(b => !remove.includes(b)).concat(add.map(b => Object.assign(b, { id: S.newId() })));
        }
        for (const b of blocks) if (!before.includes(b)) await st.setJSON('block/' + b.id, b);
        await st.setJSON('settings', settings);
        for (const b of before) if (!blocks.includes(b)) await st.delete('block/' + b.id);
        return json(200, { ok: true, settings, blocks });
      }
      case 'open_only': {
        settings.open_only = body.on === true;
        await st.setJSON('settings', settings);
        return json(200, { ok: true, settings });
      }
      case 'settings': {
        if (event.httpMethod === 'GET') return json(200, { settings });
        const n = core.mergeSettings(body.settings);
        for (const d of Object.keys(n.weekly)) {
          const iv = (n.weekly[d] || []).filter(x => Array.isArray(x) && core.isTime(x[0]) && core.isTime(x[1]) && x[1] > x[0]);
          n.weekly[d] = iv.slice(0, 4);
        }
        n.step = [15, 30, 60].includes(Number(n.step)) ? Number(n.step) : 30;
        n.buffer = Math.max(0, Math.min(120, Number(n.buffer) || 0));
        n.lead_hours = Math.max(0, Math.min(336, Number(n.lead_hours) || 0));
        n.horizon_days = Math.max(7, Math.min(180, Number(n.horizon_days) || 60));
        n.instant = !!n.instant;
        n.open_only = settings.open_only; n.dates = settings.dates; // changed only from “Mes dates”
        await st.setJSON('settings', n);
        return json(200, { ok: true, settings: n });
      }
      default: return json(400, { error: 'action' });
    }
  } catch (e) {
    console.error(e);
    return json(503, { error: 'unavailable' });
  }
};
