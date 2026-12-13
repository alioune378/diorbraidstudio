'use strict';
/* Reminders (48 h + 24 h, client + Dior), post-visit Google review e-mail, PIN sign-in. Run: node tests/reminders.test.js */
const assert = require('assert');
global.__DIOR_STORE = require('./memstore')();
Object.assign(process.env, { RESEND_API_KEY: 'test', MAIL_FROM: 'Dior Braid Studio <rendezvous@diorbraidstudio.com>', OWNER_EMAIL: 'diorbraidstudio@gmail.com', OWNER_PIN: '482917', STUDIO_ADDRESS: '1 Rue Test, Laval' });
const sent = []; global.fetch = async (u, o) => { sent.push(JSON.parse(o.body)); return { ok: true }; };
const { run } = require('../netlify/functions/reminders');
const owner = require('../netlify/functions/owner').handler;
const st = global.__DIOR_STORE;
let pass = 0; const ok = (c, m) => { assert.ok(c, m); pass++; console.log('  ✓', m); };
// Toronto is UTC-5 in December: local 10:00 = 15:00Z
const at = iso => new Date(iso);
(async () => {
  const a = { id: 'x1', ref: 'DB-X1', status: 'confirmed', date: '2026-12-20', time: '14:00', duration: 240, name: 'Awa Diop', email: 'awa@example.com', phone: '514 555 0101', service_name: 'Fulani', lang: 'fr',
    history: [{ at: '2026-12-14T15:00:00Z', what: 'confirmed' }] };
  await st.setJSON('appt/x1', a);
  await run(st, at('2026-12-17T19:00:00Z')); // 14:00 local, 3 days before
  ok(sent.length === 0, 'nothing sent 3 days before');
  await run(st, at('2026-12-18T19:00:00Z')); // exactly 48 h before
  ok(sent.some(s => s.to[0] === 'awa@example.com' && /2 jours/.test(s.subject)), 'client gets the 48 h reminder');
  ok(sent.some(s => s.to[0] === 'diorbraidstudio@gmail.com' && /Rappel 48 h/.test(s.subject)), 'Dior gets her 48 h reminder');
  ok(sent.find(s => /2 jours/.test(s.subject)).html.includes('48'), '48 h reminder repeats the 48 h cancellation rule');
  const n1 = sent.length; await run(st, at('2026-12-18T20:00:00Z'));
  ok(sent.length === n1, 'no duplicate on the next hourly run');
  await run(st, at('2026-12-19T19:00:00Z'));
  ok(sent.some(s => s.to[0] === 'awa@example.com' && /demain/.test(s.subject)) && sent.some(s => /Rappel 24 h/.test(s.subject)), 'client and Dior get the 24 h reminder');
  sent.length = 0;
  await run(st, at('2026-12-20T22:00:00Z')); // 17:00 local, appointment still running (ends 18:00)
  ok(sent.length === 0, 'no review e-mail while the appointment is still going');
  await run(st, at('2026-12-20T23:35:00Z')); // 18:35 local
  const rv = sent.find(s => /Merci pour votre visite/.test(s.subject));
  ok(rv && rv.html.includes('writereview?placeid=') && rv.html.includes('qr-avis.png'), 'after the visit, the client gets the thank-you with the Google review button + QR code');
  sent.length = 0; await run(st, at('2026-12-21T00:35:00Z'));
  ok(sent.length === 0, 'review e-mail is sent only once');
  // rescheduled appointment gets new reminders; confirmed late = no redundant reminder
  const b = { id: 'x2', status: 'confirmed', date: '2026-12-22', time: '11:00', duration: 120, name: 'Fatou', email: 'f@example.com', service_name: 'Box braids', lang: 'en', history: [{ at: '2026-12-21T17:00:00Z', what: 'confirmed' }] };
  await st.setJSON('appt/x2', b); sent.length = 0;
  await run(st, at('2026-12-21T17:30:00Z')); // confirmed 22.5 h before
  ok(!sent.some(s => s.to[0] === 'f@example.com'), 'no reminder right after a last-minute confirmation (client just got it)');
  // PIN sign-in
  let r = await owner({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ action: 'login', pin: '000000' }) }, {});
  ok(r.statusCode === 401, 'wrong PIN refused');
  r = await owner({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ action: 'login', pin: '482917' }) }, {});
  const tok = JSON.parse(r.body).token; ok(r.statusCode === 200 && tok, 'right PIN gives a token');
  r = await owner({ httpMethod: 'GET', headers: { authorization: 'Bearer pin.' + tok }, queryStringParameters: { action: 'list' } }, {});
  const L = JSON.parse(r.body);
  ok(r.statusCode === 200 && L.appointments.length === 2 && /writereview/.test(L.review_url), 'with the token, Dior sees all her appointments');
  r = await owner({ httpMethod: 'GET', headers: { authorization: 'Bearer pin.forged.token' }, queryStringParameters: { action: 'list' } }, {});
  ok(r.statusCode === 401, 'forged token refused');
  console.log(pass + ' reminder/review/PIN checks passed');
})().catch(e => { console.error(e); process.exit(1); });
