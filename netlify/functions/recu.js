'use strict';
/* Public receipt page (link sent by text or e-mail). Signed link, nothing to log in to. */
const S = require('./_lib/store');
const R = require('./_lib/receipt');
const mail = require('./_lib/mail');
const SITE = require('../../content/site.json');
const B = SITE.business;
const html = (code, body) => ({ statusCode: code, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' }, body });
exports.handler = async (event) => {
  const q = event.queryStringParameters || {}, id = String(q.id || '').replace(/[^\w-]/g, '');
  const lang = /^en/.test(q.lang || '') ? 'en' : null;
  if (!R.verify(id, q.t)) return html(403, '<!doctype html><meta charset="utf-8"><p style="font-family:Georgia;padding:30px">Lien invalide ou expiré — Invalid or expired link.</p>');
  const a = await S.store(event).get('appt/' + id, { type: 'json' });
  if (!a || !a.receipt) return html(404, '<!doctype html><meta charset="utf-8"><p style="font-family:Georgia;padding:30px">Reçu introuvable — Receipt not found.</p>');
  const l = lang || (a.lang === 'en' ? 'en' : 'fr'), fr = l === 'fr', site = (B.site_url || '').replace(/\/$/, '');
  const rv = mail.reviewUrl();
  return html(200, `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${fr ? 'Reçu' : 'Receipt'} ${a.receipt.number} — Dior Braid Studio</title>
<style>body{margin:0;background:#F4E8D6;font:16px/1.5 Georgia,serif;color:#2B1810}.top{background:#2B1810;text-align:center;padding:22px;border-bottom:4px solid #C99A4E}.top img{width:130px}
main{max-width:560px;margin:0 auto;padding:22px 16px 40px}.card{background:#FBF5EA;border:1px solid #E2C896;border-radius:18px;padding:24px}h1{font-weight:400;font-size:28px;margin:0 0 6px}
.btn{display:block;text-align:center;margin:18px 0 0;padding:16px;border-radius:999px;background:#C99A4E;color:#1F110B;font:600 14px Georgia,serif;letter-spacing:.12em;text-transform:uppercase;text-decoration:none}
.small{font-size:13px;color:#6B5141;text-align:center;margin-top:18px}@media print{.btn,.noprint{display:none}body{background:#fff}}</style></head><body>
<div class="top"><img src="${site}/assets/brand/logo-full-white.png" alt="Dior Braid Studio"></div><main><div class="card">
<h1>${fr ? 'Merci pour votre visite' : 'Thank you for your visit'}, ${String(a.name || '').split(' ')[0].replace(/[<>&"]/g, '')}</h1>
${R.block(a, a.receipt, l, mail.when(a, l))}
${rv ? `<a class="btn" href="${rv}">★ ${fr ? 'Laisser un avis Google' : 'Leave a Google review'}</a>` : ''}
<p class="small noprint"><a href="?id=${encodeURIComponent(id)}&t=${encodeURIComponent(q.t)}&lang=${fr ? 'en' : 'fr'}" style="color:#8A5F26">${fr ? 'English' : 'Français'}</a> · <a href="javascript:print()" style="color:#8A5F26">${fr ? 'Imprimer / PDF' : 'Print / PDF'}</a></p>
</div><p class="small">Dior Braid Studio · Chomedey, Laval · ${B.phone}</p></main></body></html>`);
};
