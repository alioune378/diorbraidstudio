'use strict';
/* Optional email via Resend. Configured only when RESEND_API_KEY and MAIL_FROM are set in Netlify env vars. */
const SITE = require('../../../content/site.json');
const B = SITE.business;
const T = {
  fr: {
    received: ['Votre demande a bien été reçue', 'Merci {name}. Nous avons bien reçu votre demande pour « {service} »{when}. Elle n’est pas encore confirmée : Dior vous contactera pour confirmer le tarif, la durée et le créneau.'],
    confirmed: ['Votre rendez-vous est confirmé', 'Bonjour {name}, votre rendez-vous « {service} » est confirmé le {when}. L’adresse exacte du studio à Laval vous sera communiquée par Dior.'],
    declined: ['Votre demande de rendez-vous', 'Bonjour {name}, Dior n’est malheureusement pas disponible pour « {service} »{when}. N’hésitez pas à proposer une autre date.'],
    rescheduled: ['Votre rendez-vous a été déplacé', 'Bonjour {name}, votre rendez-vous « {service} » a été déplacé au {when}.'],
    cancelled: ['Votre rendez-vous est annulé', 'Bonjour {name}, votre rendez-vous « {service} »{when} est annulé. Contactez Dior pour en fixer un autre.'],
    proposed: ['Dior vous propose un autre horaire', 'Bonjour {name}, Dior n’est pas disponible au moment demandé pour « {service} » et vous propose le {when}. Répondez par texto ou appelez pour accepter ; le créneau vous est réservé en attendant.'],
    reminder: ['Rappel : votre rendez-vous de demain', 'Bonjour {name}, petit rappel : votre rendez-vous « {service} » a lieu le {when}. À demain !'],
    sign: 'Dior Braid Studio — Laval, Québec'
  },
  en: {
    received: ['We received your request', 'Thank you {name}. We received your request for “{service}”{when}. It is not confirmed yet: Dior will contact you to confirm the price, duration and time.'],
    confirmed: ['Your appointment is confirmed', 'Hello {name}, your “{service}” appointment is confirmed for {when}. Dior will share the exact studio address in Laval.'],
    declined: ['About your appointment request', 'Hello {name}, unfortunately Dior is not available for “{service}”{when}. Feel free to suggest another date.'],
    rescheduled: ['Your appointment has been moved', 'Hello {name}, your “{service}” appointment has been moved to {when}.'],
    cancelled: ['Your appointment is cancelled', 'Hello {name}, your “{service}” appointment{when} has been cancelled. Contact Dior to book another time.'],
    proposed: ['Dior suggests another time', 'Hello {name}, Dior is not available at the requested time for “{service}” and suggests {when} instead. Reply by text or call to accept; the slot is held for you in the meantime.'],
    reminder: ['Reminder: your appointment tomorrow', 'Hello {name}, a quick reminder: your “{service}” appointment is on {when}. See you tomorrow!'],
    sign: 'Dior Braid Studio — Laval, Québec'
  }
};
function when(a, lang, bare) {
  if (!a.date) return bare ? '' : '';
  const d = new Date(a.date + 'T12:00:00Z').toLocaleDateString(lang === 'en' ? 'en-CA' : 'fr-CA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const t = a.time ? (lang === 'en' ? ` at ${a.time}` : ` à ${a.time.replace(':', ' h ')}`) : '';
  return d + t;
}
function compose(kind, a) {
  const L = T[a.lang === 'en' ? 'en' : 'fr'];
  const w = when(a, a.lang);
  const inline = ['received', 'declined', 'cancelled'].includes(kind) ? (w ? (a.lang === 'en' ? ` on ${w}` : ` le ${w}`) : '') : w;
  const body = L[kind][1].replace('{name}', a.name).replace('{service}', a.service_name).replace('{when}', inline);
  const lang = a.lang === 'en' ? 'en' : 'fr', BK = SITE.booking || {};
  const pol = ['deposit', 'cancellation_policy'].map(k => BK[k] && BK[k].status === 'READY' && BK[k].text && (BK[k].text[lang] || BK[k].text.fr)).filter(Boolean);
  const policy = ['received', 'confirmed', 'rescheduled'].includes(kind) && pol.length ? '\n\n' + pol.join('\n') : '';
  const money = v => lang === 'en' ? '$' + v + ' CAD' : v + ' $ CA';
  const ref = a.ref ? (lang === 'en' ? '\nReference: ' : '\nRéférence : ') + a.ref : '';
  const price = a.price_confirmed != null && ['confirmed', 'rescheduled', 'proposed'].includes(kind) ? (lang === 'en' ? '\nConfirmed price: ' : '\nTarif confirmé : ') + money(a.price_confirmed) : '';
  return { subject: L[kind][0] + ' — Dior Braid Studio', text: `${body}${ref}${price}${policy}\n\n${B.phone}\n${L.sign}` };
}
function configured() { return !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM); }
async function send(to, subject, text) {
  if (!configured() || !to) return false;
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000); // never hold up a booking for e-mail
    const r = await fetch('https://api.resend.com/emails', { signal: ctl.signal,
      method: 'POST', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, text, ...(process.env.OWNER_EMAIL ? { reply_to: process.env.OWNER_EMAIL } : {}) })
    });
    clearTimeout(t);
    return r.ok;
  } catch (e) { return false; }
}
async function notifyClient(kind, a) { if (!a.email) return false; const m = compose(kind, a); return send(a.email, m.subject, m.text); }
async function notifyOwner(a) {
  const to = process.env.OWNER_EMAIL; // set privately in Netlify env vars (never in the public repo)
  if (!to) return false;
  const lines = [`Nouvelle demande ${a.ref || ''} — ${a.service_name}${a.variation ? ' / ' + a.variation : ''}`, `Cliente : ${a.name}`, `Tél : ${a.phone || '—'} · Courriel : ${a.email || '—'}`,
    `Date : ${a.date || '—'} ${a.time || a.time_pref || ''}`, `Style : ${a.style || '—'}`, `Longueur / taille : ${a.length || '—'} / ${a.size || '—'}`,
    `Options : ${(a.addons || []).join(', ') || '—'}`, `Photo : ${a.photo ? 'oui (voir le tableau de bord)' : 'non'}`, `Statut : ${a.status}`, '', `Gérer : ${B.site_url}/gestion/`];
  return send(to, `Nouvelle demande de rendez-vous ${a.ref || ''} — ${a.name}`, lines.join('\n'));
}
module.exports = { compose, configured, notifyClient, notifyOwner, when };
