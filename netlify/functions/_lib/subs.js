'use strict';
/* Mailing list ("La liste Dior"). Each signup keeps CASL proof of express consent:
   the email, date, page, language and the exact consent wording shown. Synced to Brevo when configured. */
const crypto = require('crypto');
const core = require('./core');
const CONSENT = {
  fr: 'J’accepte de recevoir les courriels de Dior Braid Studio (nouvelles, conseils, disponibilités et offres). Je peux me désabonner en tout temps.',
  en: 'I agree to receive emails from Dior Braid Studio (news, tips, openings and offers). I can unsubscribe at any time.'
};
const key = email => 'sub/' + crypto.createHash('sha256').update(email).digest('hex').slice(0, 32);
function valid(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160; }
async function brevo(sub) {
  if (!process.env.BREVO_API_KEY) return false;
  try {
    const r = await fetch('https://api.brevo.com/v3/contacts', {
      method: 'POST', headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: sub.email, updateEnabled: true, listIds: process.env.BREVO_LIST_ID ? [Number(process.env.BREVO_LIST_ID)] : undefined,
        attributes: Object.assign({ LANGUE: sub.lang }, sub.name ? { PRENOM: sub.name } : {}) })
    });
    return r.ok || r.status === 204;
  } catch (e) { return false; }
}
async function add(st, { email, name, lang, source }) {
  email = core.clean(email, 160).toLowerCase(); lang = lang === 'en' ? 'en' : 'fr';
  if (!valid(email)) return { error: 'email' };
  const k = key(email), prev = await st.get(k, { type: 'json' });
  const now = new Date().toISOString();
  const sub = Object.assign({}, prev || {}, {
    email, name: core.clean(name, 80) || (prev && prev.name) || '', lang, status: 'subscribed',
    consent: { at: now, source: core.clean(source, 40) || 'site', text: CONSENT[lang] },
    first_at: (prev && prev.first_at) || now
  });
  sub.history = ((prev && prev.history) || []).concat([{ at: now, what: prev ? 'resubscribed' : 'subscribed', source: sub.consent.source }]).slice(-20);
  sub.brevo = await brevo(sub) || (prev && prev.brevo) || false;
  await st.setJSON(k, sub);
  return { ok: true, already: !!(prev && prev.status === 'subscribed') };
}
module.exports = { add, key, valid, CONSENT };
