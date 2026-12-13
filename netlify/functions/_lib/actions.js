'use strict';
/* Appointment actions shared by the dashboard (owner.js) and the one-tap links in Dior's e-mail (action.js). */
const core = require('./core');
const S = require('./store');
const mail = require('./mail');

async function apply(st, settings, action, body, by) {
  const load = id => st.get('appt/' + String(id || '').replace(/[^\w-]/g, ''), { type: 'json' });
  const save = a => st.setJSON('appt/' + a.id, a);
  const log = (a, what, extra) => { a.history = a.history || []; a.history.push(Object.assign({ at: new Date().toISOString(), what, by }, extra || {})); };
  async function place(a, date, time, duration) {
    // check against confirmed/pending appointments + blocks, ignoring this appointment, then lock
    const [appts, blocks] = await Promise.all([S.listJSON(st, 'appt/'), S.listJSON(st, 'block/')]);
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
    case 'propose':
    case 'confirm':
    case 'reschedule': {
      const a = await load(body.id); if (!a) return [404, { error: 'not_found' }];
      const date = body.date || a.date, time = body.time || a.time;
      const duration = Number(body.duration || a.duration || 0);
      if (!core.isDate(date) || !core.isTime(time)) return [422, { error: 'need_slot' }];
      if (!(duration >= 15 && duration <= 720)) return [422, { error: 'need_duration' }];
      if (!(await place(a, date, time, duration))) return [409, { error: 'conflict' }];
      const was = a.status;
      if (body.price !== undefined && body.price !== '' && body.price !== null) {
        const pr = Number(body.price); if (!(pr >= 0 && pr <= 5000)) return [422, { error: 'price' }];
        a.price_confirmed = pr;
      }
      a.status = action === 'propose' ? 'proposed' : 'confirmed';
      a.client_message = core.clean(body.message, 1000) || undefined;
      log(a, action === 'propose' ? 'proposed' : action === 'confirm' ? 'confirmed' : 'rescheduled', { date, time, duration, price: a.price_confirmed, message: a.client_message });
      await save(a);
      const kind = action === 'propose' ? 'proposed' : (action === 'confirm' || was !== 'confirmed') ? 'confirmed' : 'rescheduled';
      const emailed = await mail.notifyClient(kind, a);
      return [200, { ok: true, appointment: a, emailed }];
    }
    case 'decline':
    case 'cancel': {
      const a = await load(body.id); if (!a) return [404, { error: 'not_found' }];
      a.status = action === 'decline' ? 'declined' : 'cancelled';
      if (body.reason) a.reason = core.clean(body.reason, 500);           // private note for Dior
      a.client_message = core.clean(body.message, 1000) || undefined;      // explanation sent to the client
      await S.release(st, a.locks || [], a.id); a.locks = [];
      if (a.photo) { await st.delete('photo/' + a.id); a.photo = false; a.photo_deleted = true; } // keep personal data only as long as needed
      log(a, a.status, { message: a.client_message }); await save(a);
      const emailed = await mail.notifyClient(action === 'decline' ? 'declined' : 'cancelled', a);
      return [200, { ok: true, appointment: a, emailed }];
    }
  }
  return null;
}
module.exports = { apply };
