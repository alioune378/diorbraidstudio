'use strict';
/* Runs every hour (netlify.toml). For each confirmed appointment:
   - 48 h before: reminder e-mail to the client (only if she chose e-mail) + reminder to Dior
   - 24 h before: reminder to Dior only
   - backup: if Dior hasn't sent the receipt (which already carries the review link) 3 h after the end,
     the client gets the thank-you + Google review e-mail (e-mail clients only)
   - microlocs: 10 days before the next retie Dior suggested on the receipt, unless the client has already booked or opted out
   A reminder is skipped if the appointment was confirmed/moved after that point (the client just got the confirmation). */
const core = require('./_lib/core');
const S = require('./_lib/store');
const mail = require('./_lib/mail');

function lastConfirmAbs(a) {
  const h = (a.history || []).filter(x => ['confirmed', 'rescheduled', 'created'].includes(x.what)).pop();
  if (!h || !h.at) return null;
  const n = core.nowLocal(new Date(h.at)); return core.abs(n.date, n.min);
}

/* One-time cleanup (Dec 13 2026): remove the test requests made by Pape before launch (his e-mail / phone), never real clients. */
async function cleanupTests(st) {
  if (await st.get('cleanup/tests-2026-12-13')) return 0;
  let n = 0;
  for (const a of await S.listJSON(st, 'appt/')) {
    const isTest = String(a.email || '').toLowerCase() === 'alioune378@icloud.com' || String(a.phone || '').replace(/\D/g, '').endsWith('6145892962');
    if (!isTest) continue;
    await S.release(st, a.locks || [], a.id); await st.delete('photo/' + a.id); await st.delete('appt/' + a.id); n++;
  }
  await st.set('cleanup/tests-2026-12-13', String(n));
  console.log('[cleanup] removed ' + n + ' test requests');
  return n;
}
const person = a => [String(a.email || '').toLowerCase(), String(a.phone || '').replace(/\D/g, '').slice(-10)].filter(Boolean);
const samePerson = (a, b) => person(a).some(x => person(b).includes(x));
/* One reminder per visit, during the day, only if no newer appointment or request exists. Returns true when the record changed. */
async function retieDue(a, all, n, out) {
  const nx = a.receipt && a.receipt.next;
  if (!nx || nx.done || n.date < core.addDays(nx.date, -10) || n.min < 10 * 60 || n.min >= 19 * 60) return false;
  const again = all.some(b => b.id !== a.id && samePerson(a, b) && !['declined', 'cancelled'].includes(b.status) && ((b.date && b.date > a.date) || (b.created || '') > ((a.receipt.date || a.date) + 'T')));
  const stopped = all.some(b => b.no_retie_reminder && samePerson(a, b));
  if (again || stopped || n.date > core.addDays(nx.date, 21)) { nx.done = again ? 'booked' : stopped ? 'stopped' : 'expired'; return true; }
  if (nx.tries >= 3) { nx.done = 'failed'; return true; }
  if (await mail.notifyRetie(a)) { nx.done = new Date().toISOString(); out.retie++; } else nx.tries = (nx.tries || 0) + 1;
  return true;
}
async function run(st, now) {
  await cleanupTests(st);
  const n = core.nowLocal(now), nowAbs = core.abs(n.date, n.min);
  const all = await S.listJSON(st, 'appt/');
  const out = { r48: 0, r24: 0, owner: 0, review: 0, retie: 0 };
  for (const a of all) {
    if (a.status !== 'confirmed' || !a.date || !a.time) continue;
    const start = core.abs(a.date, core.toMin(a.time)), mins = start - nowAbs, conf = lastConfirmAbs(a);
    let changed = false;
    for (const [h, key, kind] of [[48, 'r48', 'reminder48'], [24, 'r24', 'reminder']]) {
      const due = start - h * 60;
      if (mins <= 0 || nowAbs < due) continue;
      a.reminders = a.reminders || {};
      if (key === 'r24' && a.reminded && !a.reminders.r24) a.reminders.r24 = a.reminded; // legacy flag
      if (a.reminders[key] && a.reminders[key + '_for'] === a.date + 'T' + a.time) continue;
      if (h === 48 && mins <= 24 * 60) { a.reminders.r48 = 'skipped'; a.reminders.r48_for = a.date + 'T' + a.time; changed = true; continue; } // already inside 24 h
      const fresh = conf != null && conf > due; // confirmed after the reminder point: client already has all the details
      if (!fresh && h === 48 && await mail.notifyClient(kind, a)) out[key]++;
      if (!fresh && await mail.notifyOwnerReminder(a, h)) out.owner++;
      a.reminders[key] = new Date().toISOString(); a.reminders[key + '_for'] = a.date + 'T' + a.time; changed = true;
    }
    // backup thank-you + Google review, 3 h after the end if no receipt was sent, during the day only (9 h – 21 h)
    const end = start + Number(a.duration || 60);
    if (!a.review_sent && !a.receipt_sent && mail.reviewUrl() && nowAbs >= end + 180 && nowAbs - end < 3 * 1440 && n.min >= 9 * 60 && n.min < 21 * 60) {
      a.review_sent = new Date().toISOString(); changed = true;
      if (await mail.notifyClient('review', a)) { out.review++; a.review_emailed = true; }
    }
    if (await retieDue(a, all, n, out)) changed = true;
    if (changed) await st.setJSON('appt/' + a.id, a);
  }
  return out;
}

exports.run = run;
exports.handler = async (event) => {
  if (!mail.configured()) { await cleanupTests(S.store(event)); return { statusCode: 200, body: 'email not configured' }; }
  const out = await run(S.store(event), new Date());
  console.log('[reminders]', JSON.stringify(out));
  return { statusCode: 200, body: JSON.stringify(out) };
};
