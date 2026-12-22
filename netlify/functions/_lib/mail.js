'use strict';
/* Optional email via Resend. Configured only when RESEND_API_KEY and MAIL_FROM are set in Netlify env vars. */
const SITE = require('../../../content/site.json');
const B = SITE.business;
const T = {
  fr: {
    received: ['Votre demande a bien été reçue', 'Merci {name}. Nous avons bien reçu votre demande pour « {service} »{when}. Elle n’est pas encore confirmée : Dior vous contactera pour confirmer le tarif, la durée et le créneau.'],
    confirmed: ['Votre rendez-vous est confirmé', 'Bonjour {name}, votre rendez-vous « {service} » est confirmé le {when}. L’adresse exacte du studio à Laval vous sera communiquée par Dior.'],
    confirmed_addr: ['Votre rendez-vous est confirmé', 'Bonjour {name}, votre rendez-vous « {service} » est confirmé le {when}. Au plaisir de vous accueillir au studio !'],
    declined: ['Votre demande de rendez-vous', 'Bonjour {name}, Dior n’est malheureusement pas disponible pour « {service} »{when}. N’hésitez pas à proposer une autre date.'],
    declined_msg: ['Votre demande de rendez-vous', 'Bonjour {name}, merci pour votre demande « {service} »{when}. Dior ne peut malheureusement pas l’accepter.'],
    trust: 'Dior vous répondra par courriel depuis {from} ou par texto au {phone}. Pensez à enregistrer ce numéro.',
    addr_label: 'Adresse du studio', bal_label: 'Reste du paiement', bal_value: 'En argent comptant, le jour du rendez-vous', map: 'Itinéraire',
    dep_label: 'Dépôt à envoyer', dep_value: '{amount} $ par virement Interac au {phone}', dep_ref: 'Message du virement', word: 'Mot de Dior',
    rescheduled: ['Votre rendez-vous a été déplacé', 'Bonjour {name}, votre rendez-vous « {service} » a été déplacé au {when}.'],
    cancelled: ['Votre rendez-vous est annulé', 'Bonjour {name}, votre rendez-vous « {service} »{when} est annulé. Contactez Dior pour en fixer un autre.'],
    proposed: ['Dior vous propose un autre horaire', 'Bonjour {name}, Dior n’est pas disponible au moment demandé pour « {service} » et vous propose le {when}. Répondez par texto ou appelez pour accepter ; le créneau vous est réservé en attendant.'],
    message: ['Un message de Dior', '{text}'],
    reminder: ['Rappel : votre rendez-vous de demain', 'Bonjour {name}, petit rappel : votre rendez-vous « {service} » a lieu demain, le {when}. À demain !'],
    reminder48: ['Rappel : votre rendez-vous dans 2 jours', 'Bonjour {name}, petit rappel : votre rendez-vous « {service} » a lieu dans 2 jours, le {when}. Si vous devez annuler ou déplacer, merci de prévenir Dior dès maintenant.'],
    review: ['Merci pour votre visite', 'Merci {name} d’être venue au studio ! Si vous avez aimé votre « {service} », un petit avis Google aide énormément Dior à faire connaître le studio. Cela prend moins d’une minute.'],
    receipt: ['Merci pour votre visite — votre reçu', 'Merci {name} d’être venue au studio ! Voici votre reçu. Si vous avez aimé votre « {service} », un petit avis Google aide énormément Dior à faire connaître le studio.'],
    review_btn: 'Laisser un avis Google', review_qr: 'Ou scannez ce code avec votre téléphone',
    sign: 'Dior Braid Studio — Laval, Québec'
  },
  en: {
    received: ['We received your request', 'Thank you {name}. We received your request for “{service}”{when}. It is not confirmed yet: Dior will contact you to confirm the price, duration and time.'],
    confirmed: ['Your appointment is confirmed', 'Hello {name}, your “{service}” appointment is confirmed for {when}. Dior will share the exact studio address in Laval.'],
    confirmed_addr: ['Your appointment is confirmed', 'Hello {name}, your “{service}” appointment is confirmed for {when}. We look forward to welcoming you to the studio!'],
    declined: ['About your appointment request', 'Hello {name}, unfortunately Dior is not available for “{service}”{when}. Feel free to suggest another date.'],
    declined_msg: ['About your appointment request', 'Hello {name}, thank you for your “{service}” request{when}. Unfortunately Dior cannot accept it.'],
    trust: 'Dior will reply by e-mail from {from} or by text from {phone}. Please save this number.',
    addr_label: 'Studio address', bal_label: 'Balance', bal_value: 'In cash, on the day of the appointment', map: 'Directions',
    dep_label: 'Deposit to send', dep_value: '${amount} by Interac e-Transfer to {phone}', dep_ref: 'e-Transfer message', word: 'A word from Dior',
    rescheduled: ['Your appointment has been moved', 'Hello {name}, your “{service}” appointment has been moved to {when}.'],
    cancelled: ['Your appointment is cancelled', 'Hello {name}, your “{service}” appointment{when} has been cancelled. Contact Dior to book another time.'],
    proposed: ['Dior suggests another time', 'Hello {name}, Dior is not available at the requested time for “{service}” and suggests {when} instead. Reply by text or call to accept; the slot is held for you in the meantime.'],
    message: ['A message from Dior', '{text}'],
    reminder: ['Reminder: your appointment tomorrow', 'Hello {name}, a quick reminder: your “{service}” appointment is tomorrow, {when}. See you tomorrow!'],
    reminder48: ['Reminder: your appointment in 2 days', 'Hello {name}, a quick reminder: your “{service}” appointment is in 2 days, on {when}. If you need to cancel or reschedule, please let Dior know now.'],
    review: ['Thank you for your visit', 'Thank you {name} for coming to the studio! If you loved your “{service}”, a short Google review helps Dior so much to grow the studio. It takes less than a minute.'],
    receipt: ['Thank you for your visit — your receipt', 'Thank you {name} for coming to the studio! Here is your receipt. If you loved your “{service}”, a short Google review helps Dior so much to grow the studio.'],
    review_btn: 'Leave a Google review', review_qr: 'Or scan this code with your phone',
    sign: 'Dior Braid Studio — Laval, Québec'
  }
};
function when(a, lang, bare) {
  if (!a.date) return bare ? '' : '';
  const d = new Date(a.date + 'T12:00:00Z').toLocaleDateString(lang === 'en' ? 'en-CA' : 'fr-CA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const t = a.time ? (lang === 'en' ? ` at ${a.time}` : ` à ${a.time.replace(':', ' h ')}`) : '';
  return d + t;
}
function reviewUrl() { return (B.google_review_url || '').trim(); }
function address() { return (process.env.STUDIO_ADDRESS || '').trim(); } // private: kept out of the public repo, shown only once an appointment is confirmed
function fromAddr() { const m = /<([^>]+)>/.exec(process.env.MAIL_FROM || ''); return m ? m[1] : (process.env.MAIL_FROM || ''); }
function deposit(lang) {
  const d = (SITE.booking || {}).deposit; if (!d || d.status !== 'READY') return null;
  const n = /(\d+)\s*\$|\$\s*(\d+)/.exec((d.text && (d.text.fr || d.text.en)) || ''); return n ? (n[1] || n[2]) : null;
}
/* Deposit never exceeds the confirmed price (e.g. a 20 $ microlocs consultation is paid in full by Interac, with no cash balance). */
function depAmount(a) { const d = Number(deposit()); if (!d) return null; return a && a.price_confirmed != null && a.price_confirmed < d ? a.price_confirmed : d; }
function hasBalance(a) { return !(a && a.price_confirmed != null && depAmount(a) != null && a.price_confirmed <= depAmount(a)); }
function fill(str, a) { return str.replace('{from}', fromAddr() || 'rendezvous@diorbraidstudio.com').replace('{phone}', B.phone).replace('{amount}', depAmount(a) || ''); }
function compose(kind, a, extra) {
  if (kind === 'declined' && a.client_message) kind = 'declined_msg';
  const tkind = kind === 'confirmed' && address() ? 'confirmed_addr' : kind;
  const L = T[a.lang === 'en' ? 'en' : 'fr'];
  const w = when(a, a.lang);
  const inline = ['received', 'declined', 'declined_msg', 'cancelled'].includes(kind) ? (w ? (a.lang === 'en' ? ` on ${w}` : ` le ${w}`) : '') : w;
  const body = L[tkind][1].replace('{name}', a.name).replace('{service}', a.service_name).replace('{when}', inline).replace('{text}', extra || '');
  const lang = a.lang === 'en' ? 'en' : 'fr', BK = SITE.booking || {};
  const pol = ['deposit', 'cancellation_policy'].map(k => BK[k] && BK[k].status === 'READY' && BK[k].text && (BK[k].text[lang] || BK[k].text.fr)).filter(Boolean);
  const polT = ['confirmed', 'rescheduled'].includes(kind) && deposit() ? pol.slice(1) : pol;
  const policy = ['received', 'confirmed', 'rescheduled'].includes(kind) && polT.length ? '\n\n' + polT.join('\n') : '';
  const money = v => lang === 'en' ? '$' + v + ' CAD' : v + ' $ CA';
  const ref = a.ref ? (lang === 'en' ? '\nReference: ' : '\nRéférence : ') + a.ref : '';
  const price = a.price_confirmed != null && ['confirmed', 'rescheduled', 'proposed'].includes(kind) ? (lang === 'en' ? '\nConfirmed price: ' : '\nTarif confirmé : ') + money(a.price_confirmed) : '';
  const word = a.client_message && !['message', 'reminder', 'reminder48', 'received', 'review', 'receipt'].includes(kind) ? '\n\n' + L.word + ' : ' + a.client_message : '';
  const trust = kind === 'received' ? '\n\n' + fill(L.trust, a) : '';
  const dep = ['confirmed', 'rescheduled'].includes(kind) && deposit() ? '\n' + L.dep_label + (lang === 'en' ? ': ' : ' : ') + fill(L.dep_value, a) + ' (' + L.dep_ref + (lang === 'en' ? ': ' : ' : ') + (a.ref || a.name) + ')' : '';
  const sep = lang === 'en' ? ': ' : ' : ';
  const addrT = ['confirmed', 'rescheduled', 'reminder', 'reminder48'].includes(kind) && address() ? '\n' + L.addr_label + sep + address() : '';
  const bal = ['confirmed', 'rescheduled'].includes(kind) && hasBalance(a) ? '\n' + L.bal_label + sep + L.bal_value : '';
  const rv = (kind === 'review' || kind === 'receipt') && reviewUrl() ? '\n\n' + L.review_btn + (lang === 'en' ? ': ' : ' : ') + reviewUrl() : '';
  const rc = kind === 'receipt' && a.receipt ? '\n\n' + require('./receipt').text(a, a.receipt, lang) : '';
  return { subject: L[kind][0] + ' — Dior Braid Studio', text: `${body}${rc}${rv}${word}${addrT}${ref}${price}${dep}${bal}${policy}${trust}\n\n${B.phone}\n${L.sign}` };
}

/* ---- Branded HTML (ivory / chocolate / gold), table-based so it renders in Gmail, Yahoo, Outlook and Apple Mail */
const escH = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function btn(href, label, primary) {
  return `<a href="${escH(href)}" style="display:inline-block;margin:6px 4px;padding:14px 26px;border-radius:999px;font:600 13px/1 Georgia,serif;letter-spacing:.14em;text-transform:uppercase;text-decoration:none;${primary ? 'background:#C99A4E;color:#1F110B' : 'border:1px solid #C99A4E;color:#8A5F26;background:#fff'}">${escH(label)}</a>`;
}
function rowsHtml(rows) {
  return rows.filter(r => r[1]).map(r => `<tr><td style="padding:10px 0;border-bottom:1px solid #EAD9BF;color:#6B5141;font:15px Georgia,serif">${escH(r[0])}</td><td style="padding:10px 0;border-bottom:1px solid #EAD9BF;text-align:right;color:#2B1810;font:600 15px Georgia,serif">${escH(r[1])}</td></tr>`).join('');
}
function layout({ kicker, title, intro, note, rows, after, buttons, lang, extra }) {
  const logo = (B.site_url || '').replace(/\/$/, '') + '/assets/brand/logo-full-white.png';
  return `<!doctype html><html lang="${lang || 'fr'}"><body style="margin:0;background:#F4E8D6"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4E8D6;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FBF5EA;border-radius:18px;overflow:hidden;border:1px solid #E2C896">
<tr><td align="center" style="background:#2B1810;padding:26px 20px"><img src="${logo}" alt="Dior Braid Studio" width="150" style="display:block;width:150px;height:auto"></td></tr>
<tr><td style="height:4px;background:#C99A4E;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:30px 30px 8px">
${kicker ? `<p style="margin:0 0 8px;font:600 11px Georgia,serif;letter-spacing:.24em;text-transform:uppercase;color:#8A5F26">${escH(kicker)}</p>` : ''}
<h1 style="margin:0 0 14px;font:400 28px/1.2 Georgia,serif;color:#2B1810">${escH(title)}</h1>
${intro ? `<p style="margin:0 0 16px;font:16px/1.6 Georgia,serif;color:#4A3326">${escH(intro)}</p>` : ''}
${note ? `<div style="margin:0 0 16px;padding:12px 16px;background:#FFF8EC;border-left:3px solid #C99A4E;border-radius:8px;font:italic 15px/1.6 Georgia,serif;color:#4A3326">${escH(note)}</div>` : ''}
${rows && rows.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 14px;border-top:1px solid #EAD9BF">${rowsHtml(rows)}</table>` : ''}
${after ? `<p style="margin:0 0 12px;font:15px/1.6 Georgia,serif;color:#6B5141">${escH(after)}</p>` : ''}${extra || ''}
</td></tr>
${buttons ? `<tr><td align="center" style="padding:8px 20px 26px">${buttons}</td></tr>` : ''}
<tr><td align="center" style="background:#2B1810;padding:18px;font:13px/1.6 Georgia,serif;color:#CDB79A">Dior Braid Studio · Chomedey, Laval · ${escH(B.phone)}<br><a href="${escH(B.site_url)}" style="color:#EBCF92">${escH((B.site_url || '').replace(/^https?:\/\//, ''))}</a></td></tr>
</table></td></tr></table></body></html>`;
}
function smsHref(phone, text) { const p = String(phone || '').replace(/[^\d+]/g, ''); return 'sms:' + p + '?&body=' + encodeURIComponent(text); }

function configured() { return !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM); }
async function send(to, subject, text, html, replyTo) {
  if (!to) return false;
  if (!configured()) { console.warn('[mail] not sent: missing ' + ['RESEND_API_KEY', 'MAIL_FROM'].filter(k => !process.env[k]).join(' + ')); return false; }
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000); // never hold up a booking for e-mail
    const r = await fetch('https://api.resend.com/emails', { signal: ctl.signal,
      method: 'POST', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, text, ...(html ? { html } : {}), ...((replyTo || process.env.OWNER_EMAIL) ? { reply_to: replyTo || process.env.OWNER_EMAIL } : {}) })
    });
    clearTimeout(t);
    if (!r.ok) { let b = ''; try { b = (await r.text()).slice(0, 300); } catch (e) {} console.warn('[mail] Resend refused (' + r.status + '): ' + b); }
    else console.log('[mail] sent: ' + subject);
    return r.ok;
  } catch (e) { console.warn('[mail] send failed: ' + (e && e.message)); return false; }
}
function clientHtml(kind, a, m) {
  const lang = a.lang === 'en' ? 'en' : 'fr', fr = lang === 'fr';
  const body = kind === 'message' ? m.text.split('\n\n')[0].split(/\n(?:Reference|Référence|Confirmed price|Tarif confirmé)/)[0] : m.text.split('\n')[0];
  const rows = [[fr ? 'Service' : 'Service', a.service_name + (a.variation ? ' — ' + a.variation : '')], [fr ? 'Date' : 'Date', when(a, lang)],
    [fr ? 'Options' : 'Add-ons', (a.addons || []).join(', ')], [fr ? 'Tarif confirmé' : 'Confirmed price', a.price_confirmed != null ? (fr ? a.price_confirmed + ' $' : '$' + a.price_confirmed) : ''], [fr ? 'N° de demande' : 'Request number', a.ref]];
  const L = T[lang];
  if (['confirmed', 'rescheduled', 'reminder', 'reminder48'].includes(kind) && address()) rows.splice(2, 0, [L.addr_label, address()]);
  if (['confirmed', 'rescheduled'].includes(kind) && deposit()) rows.push([L.dep_label, fill(L.dep_value, a)], [L.dep_ref, a.ref || a.name]);
  if (['confirmed', 'rescheduled'].includes(kind) && hasBalance(a)) rows.push([L.bal_label, L.bal_value]);
  const BK = SITE.booking || {}, pol = ['deposit', 'cancellation_policy'].map(k => BK[k] && BK[k].status === 'READY' && BK[k].text && (BK[k].text[lang] || BK[k].text.fr)).filter(Boolean);
  const note = a.client_message && !['message', 'reminder', 'reminder48', 'received', 'review'].includes(kind) ? L.word + ' : « ' + a.client_message + ' »' : '';
  const depRows = ['confirmed', 'rescheduled'].includes(kind) && deposit();
  const polShown = depRows ? [BK.cancellation_policy].filter(x => x && x.status === 'READY' && x.text).map(x => x.text[lang] || x.text.fr) : pol;
  const after = (['received', 'confirmed', 'rescheduled'].includes(kind) ? polShown.join(' ') : kind === 'reminder48' ? pol.slice(-1).join(' ') : '') + (kind === 'received' ? ' ' + fill(L.trust, a) : '');
  const tel = 'tel:' + String(B.phone_href || B.phone || '').replace(/[^\d+]/g, '');
  const maps = ['confirmed', 'rescheduled', 'reminder', 'reminder48'].includes(kind) && address() ? btn('https://maps.google.com/?q=' + encodeURIComponent(address()), L.map, false) : '';
  const buttons = maps + btn(smsHref(B.phone_href || B.phone, (fr ? 'Bonjour Dior, au sujet de ma demande ' : 'Hello Dior, about my request ') + (a.ref || '')), fr ? 'Écrire à Dior' : 'Text Dior', true) + btn(tel, fr ? 'Appeler' : 'Call', false);
  if (kind === 'receipt' && a.receipt) {
    const R = require('./receipt');
    return layout({ kicker: 'Dior Braid Studio', title: L.receipt[0].split(' — ')[0], intro: body, rows: [], buttons: reviewUrl() ? btn(reviewUrl(), '★ ' + L.review_btn, true) : '', lang, extra: R.block(a, a.receipt, lang, when(a, lang)) });
  }
  if (kind === 'review') {
    const site = (B.site_url || '').replace(/\/$/, '');
    const qr = `<div style="margin-top:18px;font:14px Georgia,serif;color:#6B5141">${escH(L.review_qr)}<br><img src="${site}/assets/brand/qr-avis.png" alt="QR" width="150" height="150" style="display:inline-block;margin-top:10px;width:150px;height:150px"></div>`;
    return layout({ kicker: 'Dior Braid Studio', title: L.review[0], intro: body, rows: [], buttons: btn(reviewUrl(), '★ ' + L.review_btn, true) + qr, lang });
  }
  return layout({ kicker: 'Dior Braid Studio', title: T[lang][kind][0], intro: body, note, rows, after: after.trim(), buttons, lang });
}
/* How the client wants to hear from the studio: 'email' or 'text' (chosen on the booking form).
   Text clients get no automatic e-mail at all; Dior texts them from her own phone (the dashboard pre-fills the message). */
function channel(a) {
  const p = String(a.contact_pref || '').toLowerCase(), hasPhone = String(a.phone || '').replace(/\D/g, '').length >= 10;
  if (!a.email) return 'text';
  if (!hasPhone) return 'email';
  if (/courriel|e-?mail/.test(p)) return 'email';
  if (/t[ée]l[ée]phone|phone|texto|text/.test(p)) return 'text';
  return 'email';
}
async function notifyClient(kind, a, extra) { if (!a.email || channel(a) !== 'email') return false; const m = compose(kind, a, extra); const k = kind === 'declined' && a.client_message ? 'declined_msg' : kind; return send(a.email, m.subject, m.text, clientHtml(k, a, m)); }
/* Ready-to-send text message (used when the client left no e-mail, or Dior also wants to text). */
function smsText(kind, a) {
  const m = compose(kind, a);
  return m.text.split('\n\n' + B.phone)[0].replace(/\n+/g, ' ') + ' — Dior Braid Studio';
}
async function notifyOwner(a) {
  const to = process.env.OWNER_EMAIL; // set privately in Netlify env vars (never in the public repo)
  if (!to) return false;
  const lines = [`Nouvelle demande ${a.ref || ''} — ${a.service_name}${a.variation ? ' / ' + a.variation : ''}`, `Cliente : ${a.name}`, `Tél : ${a.phone || '—'} · Courriel : ${a.email || '—'}`,
    `Date : ${a.date || '—'} ${a.time || a.time_pref || ''}`, `Style : ${a.style || '—'}`, `Longueur / taille : ${a.length || '—'} / ${a.size || '—'}`,
    `Options : ${(a.addons || []).join(', ') || '—'}`, `Photo : ${a.photo ? 'oui (voir le tableau de bord)' : 'non'}`, `Statut : ${a.status}`, '', `Gérer : ${B.site_url}/gestion/`];
  const site = (B.site_url || '').replace(/\/$/, '');
  const first = String(a.name || '').split(' ')[0];
  const reply = (a.lang === 'en'
    ? `Hello ${first}, this is Dior from Dior Braid Studio. Thank you for your request for ${a.service_name}${a.date ? ' on ' + when(a, 'en') : ''}. `
    : `Bonjour ${first}, c’est Dior de Dior Braid Studio. Merci pour votre demande (${a.service_name}${a.date ? ', ' + when(a, 'fr') : ''}). `);
  const rows = [['Cliente', a.name], ['Service', a.service_name + (a.variation ? ' — ' + a.variation : '')], ['Date souhaitée', when(a, 'fr') || a.time_pref || ''],
    ['Options', (a.addons || []).join(', ')], ['Longueur / taille', [a.length, a.size].filter(Boolean).join(' / ')], ['Style décrit', a.style], ['Message', a.notes],
    ['Téléphone', a.phone], ['Courriel', a.email], ['Préfère être contactée par', a.contact_pref], ['Photo d’inspiration', a.photo ? 'oui — dans le tableau de bord' : ''], ['N° de demande', a.ref]];
  const t = require('./sign').token(a.id), quick = site + '/.netlify/functions/action?id=' + encodeURIComponent(a.id) + '&t=' + encodeURIComponent(t);
  const buttons = (t ? btn(quick, '✓ Confirmer', true) + btn(quick + '&do=propose', 'Autre horaire', false) + btn(quick + '&do=decline', '✕ Refuser', false) : btn(site + '/gestion/#a=' + a.id, 'Confirmer ou proposer un horaire', true)) + '<br>' +
    (a.phone ? btn(smsHref(a.phone, reply), 'Texter la cliente', false) : '') + (a.email ? btn('mailto:' + a.email + '?subject=' + encodeURIComponent('Votre rendez-vous — Dior Braid Studio'), 'Répondre par courriel', false) : '');
  const html = layout({ kicker: 'Nouvelle demande de rendez-vous', title: a.name + ' — ' + a.service_name, intro: 'Une cliente vient de demander un rendez-vous sur votre site. Touchez un bouton ci-dessous : la page s’ouvre sans mot de passe, vous vérifiez l’heure et le tarif, et la cliente reçoit automatiquement un courriel à l’image du studio.', rows, buttons, lang: 'fr' });
  return send(to, `Nouvelle demande ${a.ref || ''} — ${a.name} · ${a.service_name}`, lines.join('\n'), html, a.email || undefined);
}
/* Reminder to Dior herself, 48 h and 24 h before each confirmed appointment. */
async function notifyOwnerReminder(a, hours) {
  const to = process.env.OWNER_EMAIL; if (!to) return false;
  const site = (B.site_url || '').replace(/\/$/, '');
  const label = hours >= 48 ? 'dans 2 jours' : 'demain';
  const rows = [['Cliente', a.name], ['Service', a.service_name + (a.variation ? ' — ' + a.variation : '')], ['Date', when(a, 'fr')], ['Durée', a.duration ? Math.floor(a.duration / 60) + ' h' + (a.duration % 60 ? ' ' + String(a.duration % 60).padStart(2, '0') : '') : ''],
    ['Tarif confirmé', a.price_confirmed != null ? a.price_confirmed + ' $' : ''], ['Téléphone', a.phone], ['Courriel', a.email], ['Note privée', a.owner_note], ['N° de demande', a.ref]];
  const first = String(a.name || '').split(' ')[0];
  const sms = a.lang === 'en' ? `Hello ${first}, this is Dior from Dior Braid Studio. Just a reminder of your appointment on ${when(a, 'en')}. See you soon!` : `Bonjour ${first}, c’est Dior de Dior Braid Studio. Petit rappel de votre rendez-vous le ${when(a, 'fr')}. À bientôt !`;
  const isText = channel(a) === 'text' && a.phone, remind = hours >= 48 ? smsText('reminder48', a) : sms;
  const buttons = (isText ? btn(smsHref(a.phone, remind), 'Envoyer le rappel par texto', true) : '') + btn(site + '/gestion/#a=' + a.id, 'Voir dans le tableau de bord', !isText) + (a.phone && !isText ? btn(smsHref(a.phone, sms), 'Texter la cliente', false) : '');
  const intro = `Vous avez un rendez-vous ${label}, le ${when(a, 'fr')}.` + (isText ? (hours >= 48 ? ' Cette cliente préfère les textos : elle n’a pas reçu de courriel. Touchez « Envoyer le rappel par texto », le message est déjà écrit.' : ' Cette cliente préfère les textos.') : (hours >= 48 ? ' La cliente a reçu son rappel par courriel.' : ''));
  const html = layout({ kicker: 'Rappel — rendez-vous ' + label, title: a.name + ' — ' + a.service_name, intro, rows, buttons, lang: 'fr' });
  const text = `Rappel : rendez-vous ${label}\n${a.name} — ${a.service_name}\n${when(a, 'fr')}\nTél : ${a.phone || '—'}\n\n${site}/gestion/`;
  return send(to, `Rappel ${hours} h — ${a.name} · ${when(a, 'fr')}`, text, html, a.email || undefined);
}
/* Next-retie reminder, 10 days before the date Dior suggested on the receipt. Every e-mail carries a stop link. */
const nextStopId = a => 'noretie:' + a.id;
async function notifyRetie(a) {
  const R = require('./receipt'), lang = a.lang === 'en' ? 'en' : 'fr', fr = lang === 'fr', site = (B.site_url || '').replace(/\/$/, '');
  const first = String(a.name || '').split(' ')[0], on = R.nextDate(a, lang), link = R.nextUrl(a);
  const body = fr ? `Bonjour ${first}, votre prochain resserrage de microlocs approche : Dior vous le conseille vers le ${on}. Choisissez le moment qui vous convient.`
    : `Hello ${first}, your next microlocs retie is coming up: Dior suggests around ${on}. Pick the time that suits you.`;
  if (channel(a) === 'email') {
    const t = require('./sign').token(nextStopId(a), 400), stop = site + '/recu?stop=1&id=' + encodeURIComponent(a.id) + '&t=' + encodeURIComponent(t);
    const stopT = fr ? 'Ne plus recevoir ces rappels' : 'Stop these reminders';
    const html = layout({ kicker: 'Microlocs', title: fr ? 'Votre prochain resserrage' : 'Your next retie', intro: body, rows: [], buttons: btn(link, fr ? 'Réserver mon resserrage' : 'Book my retie', true) + `<p style="margin:18px 0 0;font:13px Georgia,serif"><a href="${escH(stop)}" style="color:#6B5141">${stopT}</a></p>`, lang });
    return send(a.email, (fr ? 'Votre prochain resserrage approche' : 'Your next retie is coming up') + ' — Dior Braid Studio', `${body}\n\n${link}\n\n${stopT} : ${stop}\n\n${B.phone}\n${T[lang].sign}`, html);
  }
  const to = process.env.OWNER_EMAIL; if (!to || !a.phone) return false;
  const sms = body + ' ' + link + ' — Dior Braid Studio';
  const html = layout({ kicker: 'Resserrage à proposer', title: a.name, intro: `Le prochain resserrage de ${a.name} est conseillé vers le ${R.nextDate(a, 'fr')}. Cette cliente préfère les textos : touchez le bouton, le message est déjà écrit.`, rows: [['Téléphone', a.phone], ['Dernière visite', when(a, 'fr')]], buttons: btn(smsHref(a.phone, sms), 'Envoyer le rappel par texto', true), lang: 'fr' });
  return send(to, `Resserrage à proposer — ${a.name}`, `${a.name} · ${a.phone}\n\n${sms}`, html);
}
module.exports = { notifyRetie, nextStopId, channel, smsHref, reviewUrl, notifyOwnerReminder, compose, configured, notifyClient, notifyOwner, when, smsText };
