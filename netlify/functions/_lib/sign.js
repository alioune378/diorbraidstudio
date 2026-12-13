'use strict';
/* Signed one-tap links for Dior's notification e-mail: no login needed, valid 30 days, tied to one request. */
const crypto = require('crypto');
function secret() {
  const s = process.env.ACTION_SECRET || process.env.RESEND_API_KEY || '';
  return s ? crypto.createHash('sha256').update('dior-action:' + s).digest() : null;
}
function token(id, days = 30) {
  const k = secret(); if (!k) return '';
  const exp = Math.floor(Date.now() / 1000) + days * 86400;
  const mac = crypto.createHmac('sha256', k).update(id + '.' + exp).digest('base64url').slice(0, 32);
  return exp + '.' + mac;
}
function verify(id, t) {
  const k = secret(); if (!k || !id || !t) return false;
  const [exp, mac] = String(t).split('.');
  if (!exp || !mac || Number(exp) < Date.now() / 1000) return false;
  const want = crypto.createHmac('sha256', k).update(id + '.' + exp).digest('base64url').slice(0, 32);
  return mac.length === want.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want));
}
module.exports = { token, verify };
