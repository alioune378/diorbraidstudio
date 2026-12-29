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
  ok(!sent.some(s => s.to[0] === 'awa@example.com' && /demain/.test(s.subject)) && sent.some(s => /Rappel 24 h/.test(s.subject)), 'at 24 h only Dior gets a reminder (client 24 h reminder dropped)');
  sent.length = 0;
  await run(st, at('2026-12-20T22:00:00Z')); // 17:00 local, appointment still running (ends 18:00)
  ok(sent.length === 0, 'no review e-mail while the appointment is still going');
  await run(st, at('2026-12-20T23:35:00Z')); // 18:35 local
  ok(sent.length === 0, 'backup review waits 3 h so Dior can send her receipt first');
  await run(st, at('2026-12-21T14:30:00Z')); // 9:30 next morning (ended 18:00, +3 h falls after 21 h)
  const rv = sent.find(s => /Merci pour votre visite/.test(s.subject));
  ok(rv && rv.html.includes('writereview?placeid=') && rv.html.includes('qr-avis.png'), 'after the visit, the client gets the thank-you with the Google review button + QR code');
  sent.length = 0; await run(st, at('2026-12-21T15:40:00Z'));
  ok(sent.length === 0, 'review e-mail is sent only once');
  // rescheduled appointment gets new reminders; confirmed late = no redundant reminder
  const b = { id: 'x2', status: 'confirmed', date: '2026-12-22', time: '11:00', duration: 120, name: 'Fatou', email: 'f@example.com', service_name: 'Box braids', lang: 'en', history: [{ at: '2026-12-21T17:00:00Z', what: 'confirmed' }] };
  await st.setJSON('appt/x2', b); sent.length = 0;
  await run(st, at('2026-12-21T17:30:00Z')); // confirmed 22.5 h before
  ok(!sent.some(s => s.to[0] === 'f@example.com'), 'no reminder right after a last-minute confirmation (client just got it)');
  // text-preference client: no e-mails at all; Dior's reminder has a ready-to-send text
  const c = { id: 'x3', ref: 'DB-X3', status: 'confirmed', date: '2026-12-28', time: '10:00', duration: 180, name: 'Khady Sarr', email: 'k@example.com', phone: '438 555 0199', contact_pref: 'Téléphone / texto', service_name: 'Knotless', lang: 'fr', price_confirmed: 160, history: [{ at: '2026-12-20T15:00:00Z', what: 'confirmed' }] };
  await st.setJSON('appt/x3', c); sent.length = 0;
  await run(st, at('2026-12-26T15:00:00Z'));
  ok(!sent.some(s => s.to[0] === 'k@example.com'), 'client who chose text gets no e-mail reminder');
  const own = sent.find(s => s.to[0] === 'diorbraidstudio@gmail.com');
  ok(own && /Envoyer le rappel par texto/.test(own.html) && own.html.includes('sms:'), 'Dior’s reminder has a one-tap text with the reminder already written');
  // receipts
  r0: {
    const ownerTok = JSON.parse((await owner({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ action: 'login', pin: '482917' }) }, {})).body).token;
    const H = { authorization: 'Bearer pin.' + ownerTok };
    sent.length = 0;
    let r = await owner({ httpMethod: 'POST', headers: H, body: JSON.stringify({ action: 'receipt', id: 'x1', lines: [{ label: 'Fulani', amount: 150 }, { label: 'Perles', amount: 10 }], deposit: 30, method: 'cash' }) }, {});
    let j = JSON.parse(r.body);
    ok(r.statusCode === 200 && j.via === 'email' && j.emailed && sent[0].to[0] === 'awa@example.com' && /reçu/.test(sent[0].subject), 'e-mail client gets her receipt by e-mail');
    ok(sent[0].html.includes('160') && sent[0].html.includes('130') && sent[0].html.includes('writereview'), 'receipt shows total 160, deposit, balance 130 and the Google review button');
    r = await owner({ httpMethod: 'POST', headers: H, body: JSON.stringify({ action: 'receipt', id: 'x3', lines: [{ label: 'Knotless', amount: 160 }], deposit: 30 }) }, {});
    j = JSON.parse(r.body); sent.length = sent.length;
    ok(j.via === 'text' && !j.emailed && /\/recu\?id=x3&t=/.test(j.sms) && /\/avis/.test(j.sms), 'text client: no e-mail, Dior gets a ready text with the receipt link + review link');
    const recu = require('../netlify/functions/recu').handler, u = new URL(j.url);
    r = await recu({ queryStringParameters: Object.fromEntries(u.searchParams) });
    ok(r.statusCode === 200 && r.body.includes('Knotless') && r.body.includes('Laisser un avis Google'), 'the receipt link opens the receipt page with the review button');
    r = await recu({ queryStringParameters: { id: 'x3', t: 'bad.sig' } });
    ok(r.statusCode === 403, 'receipt link cannot be guessed');
    const x3 = await st.get('appt/x3', { type: 'json' }); sent.length = 0;
    await run(st, at('2026-12-28T20:00:00Z'));
    ok(x3.review_sent && !sent.some(s => /visite/.test(s.subject)), 'no extra review e-mail once the receipt was sent');
  }
  // microlocs: next retie suggested on the receipt, then reminder 10 days before
  {
    const core = require('../netlify/functions/_lib/core'), recu = require('../netlify/functions/recu').handler;
    ok(core.variationPrice('locs', 'Retie — 6 semaines') === 170 && core.variationPrice('locs', 'Resserrage — 6 semaines') === 170 && core.variationPrice('locs', 'Retie — 6 weeks') === 170, 'old and new retie names keep their price');
    ok(core.variationPrice('locs', 'Retie — 11 semaines') === 245 && core.serviceDuration('locs', 'Resserrage — 11 semaines') === 345, 'extra weeks still computed under both names');
    ok(core.variationPrice('locs', 'Resserrage — 8 semaines') === 200 && core.serviceDuration('locs', 'Retie — 8 weeks') === 300 && core.variationPrice('locs', 'Resserrage — 8 semaines et plus') === 200 && core.variationPrice('locs', 'Resserrage — 9 semaines') === 215, '8 weeks = $200, then +$15 per additional week');
    const tk = JSON.parse((await owner({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ action: 'login', pin: '482917' }) }, {})).body).token, H = { authorization: 'Bearer pin.' + tk };
    const mk = (id, o) => Object.assign({ id, ref: 'DB-' + id, status: 'confirmed', created: '2026-12-20T15:00:00Z', date: '2027-01-10', time: '10:00', duration: 270, name: 'Fatou Ba', email: id + '@example.com', phone: '', service: 'locs', service_name: 'Microlocs', lang: 'fr', history: [] }, o);
    const rc = id => owner({ httpMethod: 'POST', headers: H, body: JSON.stringify({ action: 'receipt', id, lines: [{ label: 'Microlocs', amount: 170 }], deposit: 30, next_weeks: 6 }) }, {});
    for (const x of [mk('r1'), mk('r2', { phone: '514 555 0101', contact_pref: 'Texto' }), mk('r3'), mk('r4')]) await st.setJSON('appt/' + x.id, x);
    sent.length = 0; await rc('r1'); const j2 = JSON.parse((await rc('r2')).body); await rc('r3'); await rc('r4');
    ok(sent[0].html.includes('Réserver mon resserrage') && sent[0].html.includes('need=retie&amp;w=6') && sent[0].html.includes('21 février'), 'receipt suggests the next retie (6 weeks later) with a booking button');
    ok(/need=retie&w=6/.test(j2.sms), 'text client: the ready text carries the booking link');
    for (const id of ['r1', 'r2', 'r3', 'r4']) { const a = await st.get('appt/' + id, { type: 'json' }); a.receipt.date = '2027-01-10'; await st.setJSON('appt/' + id, a); }
    await st.setJSON('appt/r3b', mk('r3b', { email: 'r3@example.com', date: '2027-02-20', status: 'pending', created: '2027-02-01T15:00:00Z' }));
    sent.length = 0; await run(st, at('2027-02-05T17:00:00Z')); ok(!sent.some(s => /resserrage/i.test(s.subject)), 'nothing sent more than 10 days before');
    await run(st, at('2027-02-12T17:00:00Z'));
    const rem = sent.filter(s => /resserrage/i.test(s.subject));
    ok(rem.some(s => s.to[0] === 'r1@example.com') && rem.some(s => s.to[0] === 'diorbraidstudio@gmail.com' && s.html.includes('sms:')), 'e-mail client reminded; for a text client Dior gets a ready text');
    ok(!rem.some(s => s.to[0] === 'r3@example.com'), 'no reminder when she has already booked');
    ok(!rem.some(s => s.to[0] === 'r2@example.com'), 'text client gets no e-mail');
    const c0 = rem.length; await run(st, at('2027-02-12T18:00:00Z')); ok(sent.filter(s => /resserrage/i.test(s.subject)).length === c0, 'reminder sent only once');
    const u = new URL(/https?:[^\s"]*stop=1[^\s"]*/.exec(rem.find(s => s.to[0] === 'r1@example.com').text)[0]), qs = Object.fromEntries(u.searchParams);
    await recu({ httpMethod: 'GET', queryStringParameters: qs }); ok(!(await st.get('appt/r1', { type: 'json' })).no_retie_reminder, 'opening the stop link alone changes nothing');
    await recu({ httpMethod: 'POST', queryStringParameters: qs }); ok((await st.get('appt/r1', { type: 'json' })).no_retie_reminder, 'one tap stops the reminders');
    ok((await recu({ httpMethod: 'POST', queryStringParameters: Object.assign({}, qs, { id: 'r4' }) })).statusCode === 403, 'a stop link only works for its own client');
    for (const id of ['r1', 'r2', 'r3', 'r3b', 'r4']) await st.delete('appt/' + id);
  }
  // PIN sign-in
  let r = await owner({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ action: 'login', pin: '000000' }) }, {});
  ok(r.statusCode === 401, 'wrong PIN refused');
  r = await owner({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ action: 'login', pin: '482917' }) }, {});
  const tok = JSON.parse(r.body).token; ok(r.statusCode === 200 && tok, 'right PIN gives a token');
  r = await owner({ httpMethod: 'GET', headers: { authorization: 'Bearer pin.' + tok }, queryStringParameters: { action: 'list' } }, {});
  const L = JSON.parse(r.body);
  ok(r.statusCode === 200 && L.appointments.length === 3 && /writereview/.test(L.review_url), 'with the token, Dior sees all her appointments');
  r = await owner({ httpMethod: 'GET', headers: { authorization: 'Bearer pin.forged.token' }, queryStringParameters: { action: 'list' } }, {});
  ok(r.statusCode === 401, 'forged token refused');
  console.log(pass + ' reminder/review/PIN checks passed');
})().catch(e => { console.error(e); process.exit(1); });
