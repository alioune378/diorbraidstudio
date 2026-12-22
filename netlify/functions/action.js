'use strict';
/* One-tap page opened from Dior's "new request" e-mail: Confirm, propose another time or decline, without logging in.
   GET only shows the page (so e-mail link scanners can never act); the action happens on the button press (POST). */
const core = require('./_lib/core');
const S = require('./_lib/store');
const mail = require('./_lib/mail');
const sign = require('./_lib/sign');
const actions = require('./_lib/actions');
const SITE = require('../../content/site.json');

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const html = (code, body) => ({ statusCode: code, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' }, body });
const STATUS = { pending: 'En attente de votre réponse', proposed: 'Autre horaire proposé', confirmed: 'Confirmé', declined: 'Refusé', cancelled: 'Annulé' };

function page(title, inner) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)} — Dior Braid Studio</title><style>
*{box-sizing:border-box}body{margin:0;background:#F4E8D6;font:16px/1.5 Georgia,serif;color:#2B1810}
.top{background:#2B1810;color:#EBCF92;text-align:center;padding:18px;letter-spacing:.2em;text-transform:uppercase;font-size:13px;border-bottom:4px solid #C99A4E}
main{max-width:560px;margin:0 auto;padding:20px 16px 48px}.card{background:#FBF5EA;border:1px solid #E2C896;border-radius:18px;padding:20px;margin:0 0 16px}
h1{font-weight:400;font-size:26px;margin:0 0 4px}h2{font-weight:400;font-size:20px;margin:0 0 10px}.k{color:#8A5F26;font-size:12px;letter-spacing:.2em;text-transform:uppercase;margin:0 0 6px}
table{width:100%;border-collapse:collapse}td{padding:8px 0;border-bottom:1px solid #EAD9BF;vertical-align:top}td:last-child{text-align:right;font-weight:600}
label{display:block;font-size:14px;color:#6B5141;margin:10px 0 4px}input,textarea{width:100%;font:16px Georgia,serif;padding:12px;border:1px solid #D9BF92;border-radius:12px;background:#fff;color:#2B1810}
.row{display:flex;gap:10px}.row>div{flex:1}button{width:100%;margin-top:14px;padding:16px;border-radius:999px;border:0;font:600 14px Georgia,serif;letter-spacing:.12em;text-transform:uppercase;cursor:pointer}
.gold{background:#C99A4E;color:#1F110B}.out{background:#fff;color:#8A5F26;border:1px solid #C99A4E}.red{background:#fff;color:#9B2C1F;border:1px solid #C9897F}
details{background:#FBF5EA;border:1px solid #E2C896;border-radius:18px;padding:16px 20px;margin:0 0 12px}summary{cursor:pointer;font-size:18px;list-style:none}summary::-webkit-details-marker{display:none}
.small{font-size:13px;color:#6B5141}.ok{border-color:#9CB98A}.note{background:#FFF8EC;border-left:3px solid #C99A4E;padding:10px 12px;border-radius:8px;font-size:14px}
a{color:#8A5F26}</style></head><body><div class="top">Dior Braid Studio</div><main>${inner}</main></body></html>`;
}
function when(a) { return mail.when(a, 'fr') || a.time_pref || 'date non précisée'; }
function details(a) {
  const rows = [['Service', a.service_name + (a.variation ? ' — ' + a.variation : '')], ['Date demandée', when(a)], ['Options', (a.addons || []).join(', ')],
    ['Longueur / taille', [a.length, a.size].filter(Boolean).join(' / ')], ['Style décrit', a.style], ['Message', a.notes], ['Téléphone', a.phone], ['Courriel', a.email], ['N° de demande', a.ref]];
  return '<table>' + rows.filter(r => r[1]).map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('') + '</table>';
}
function form(a, t, open) {
  const dur = a.duration || core.serviceDuration(a.service, a.variation) || '';
  const svc = core.service(a.service), v = svc && (svc.variations || []).find(x => x.name && (x.name.fr === core.canon(a.variation) || x.name.en === a.variation));
  const price = a.price_confirmed != null ? a.price_confirmed : (v && v.price_cad != null ? v.price_cad : '');
  const hid = `<input type="hidden" name="id" value="${esc(a.id)}"><input type="hidden" name="t" value="${esc(t)}">`;
  const slot = (d, tm) => `<div class="row"><div><label>Date</label><input type="date" name="date" required value="${esc(d || '')}"></div><div><label>Heure</label><input type="time" name="time" required value="${esc(tm || '')}"></div></div>`;
  const noEmail = a.email ? '' : '<p class="note">Cette cliente n’a pas laissé de courriel : après votre choix, un bouton vous permettra de lui envoyer le texto déjà rédigé.</p>';
  return `${noEmail}
<details ${open === 'confirm' ? 'open' : ''} class="card"><summary><b>✓ Confirmer</b> <span class="small">— la cliente reçoit la confirmation et les instructions du dépôt</span></summary>
<form method="post">${hid}<input type="hidden" name="do" value="confirm">${slot(a.date, a.time)}
<div class="row"><div><label>Durée (minutes)</label><input type="number" name="duration" min="15" max="720" step="15" required value="${esc(dur)}" placeholder="ex. 240"></div><div><label>Tarif ($ CA)</label><input type="number" name="price" min="0" max="5000" value="${esc(price)}"></div></div>
<label>Petit mot pour la cliente (facultatif)</label><textarea name="message" rows="2" placeholder="Ex. : Venez avec les cheveux lavés et démêlés."></textarea>
<button class="gold">Confirmer le rendez-vous</button></form></details>
<details ${open === 'propose' ? 'open' : ''} class="card"><summary><b>↻ Proposer un autre horaire</b></summary>
<form method="post">${hid}<input type="hidden" name="do" value="propose">${slot('', '')}
<div class="row"><div><label>Durée (minutes)</label><input type="number" name="duration" min="15" max="720" step="15" required value="${esc(dur)}" placeholder="ex. 240"></div><div><label>Tarif ($ CA)</label><input type="number" name="price" min="0" max="5000" value="${esc(price)}"></div></div>
<label>Petit mot pour la cliente (facultatif)</label><textarea name="message" rows="2"></textarea>
<p class="small">Le créneau est gardé pour la cliente en attendant sa réponse.</p><button class="out">Envoyer la proposition</button></form></details>
<details ${open === 'decline' ? 'open' : ''} class="card"><summary><b>✕ Refuser</b></summary>
<form method="post">${hid}<input type="hidden" name="do" value="decline">
<label>Explication pour la cliente (envoyée par courriel)</label><textarea name="message" rows="3" placeholder="Ex. : Je suis complète cette semaine, mais je serais ravie de vous recevoir la semaine prochaine."></textarea>
<button class="red">Refuser la demande</button></form></details>
<p class="small" style="text-align:center"><a href="${esc((SITE.business.site_url || '').replace(/\/$/, ''))}/gestion/#a=${esc(a.id)}">Ouvrir le tableau de bord complet</a></p>`;
}
const ERR = { conflict: 'Ce créneau chevauche un autre rendez-vous ou un temps bloqué. Choisissez une autre heure.', need_slot: 'Indiquez la date et l’heure.', need_duration: 'Indiquez la durée.', price: 'Tarif invalide.' };

exports.handler = async (event) => {
  const q = event.queryStringParameters || {};
  let b = {};
  if (event.httpMethod === 'POST') {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString() : (event.body || '');
    b = Object.fromEntries(new URLSearchParams(raw));
  }
  const id = String(b.id || q.id || '').replace(/[^\w-]/g, ''), t = b.t || q.t;
  if (!sign.verify(id, t)) return html(403, page('Lien expiré', '<div class="card"><h1>Lien expiré</h1><p>Ce lien n’est plus valide. Ouvrez la demande depuis votre tableau de bord.</p><p><a href="/gestion/">Tableau de bord</a></p></div>'));
  try {
    const st = S.store(event);
    const settings = core.mergeSettings(await S.getSettings(st));
    let a = await st.get('appt/' + id, { type: 'json' });
    if (!a) return html(404, page('Introuvable', '<div class="card"><h1>Demande introuvable</h1></div>'));
    let notice = '';
    if (event.httpMethod === 'POST' && ['confirm', 'propose', 'decline'].includes(b.do)) {
      const [code, res] = await actions.apply(st, settings, b.do, b, 'lien courriel');
      if (code !== 200) notice = `<div class="card note">${esc(ERR[res.error] || 'Une erreur est survenue, réessayez.')}</div>`;
      else {
        a = res.appointment;
        const done = { confirm: 'Rendez-vous confirmé', propose: 'Horaire proposé', decline: 'Demande refusée' }[b.do];
        const sent = res.emailed ? `${esc(a.name)} vient de recevoir un courriel aux couleurs du studio${b.do === 'confirm' ? ', avec le tarif et les instructions du dépôt' : ''}.` : '';
        const sms = a.phone ? `<a href="sms:${esc(a.phone.replace(/[^\d+]/g, ''))}?&body=${encodeURIComponent(mail.smsText(b.do === 'confirm' ? 'confirmed' : b.do === 'propose' ? 'proposed' : 'declined', a))}"><button class="${res.emailed ? 'out' : 'gold'}" type="button">${res.emailed ? 'Envoyer aussi un texto (facultatif)' : 'Prévenir la cliente par texto'}</button></a>` : '';
        return html(200, page(done, `<div class="card ok"><p class="k">C’est fait</p><h1>${esc(done)}</h1><p>${sent}</p>${details(a)}${sms}</div><p class="small" style="text-align:center"><a href="/gestion/#a=${esc(a.id)}">Ouvrir le tableau de bord</a></p>`));
      }
    }
    const head = `<div class="card"><p class="k">Demande de rendez-vous · ${esc(STATUS[a.status] || a.status)}</p><h1>${esc(a.name)}</h1>${details(a)}</div>`;
    const body = (a.status === 'pending' || a.status === 'proposed') ? form(a, t, ['propose', 'decline'].includes(b.do || q.do) ? (b.do || q.do) : 'confirm')
      : `<div class="card"><p>Cette demande est déjà <b>${esc((STATUS[a.status] || a.status).toLowerCase())}</b>.</p><p><a href="/gestion/#a=${esc(a.id)}">Gérer depuis le tableau de bord</a></p></div>`;
    return html(200, page(a.name, notice + head + body));
  } catch (e) {
    console.error(e);
    return html(503, page('Indisponible', '<div class="card"><h1>Service momentanément indisponible</h1><p>Réessayez dans un instant.</p></div>'));
  }
};
