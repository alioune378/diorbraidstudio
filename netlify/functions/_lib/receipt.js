'use strict';
/* Receipts (reçus) — Dior is a small supplier: no GST/QST lines. Shared by the e-mail, the public receipt page and the dashboard. */
const core = require('./core');
const sign = require('./sign');
const SITE = require('../../../content/site.json');
const B = SITE.business;
const site = () => (B.site_url || '').replace(/\/$/, '');
const num = v => Math.round(Number(v) * 100) / 100;
const money = (v, lang) => { const n = num(v).toFixed(2).replace(/\.00$/, ''); return lang === 'en' ? '$' + n : n.replace('.', ',') + ' $'; };

/* Clean what Dior sent from the dashboard. */
function build(a, body) {
  const lines = (Array.isArray(body.lines) ? body.lines : []).map(l => ({ label: core.clean(l.label, 120), amount: num(l.amount) }))
    .filter(l => l.label && isFinite(l.amount) && Math.abs(l.amount) <= 5000).slice(0, 15);
  if (!lines.length) return null;
  const total = num(lines.reduce((s, l) => s + l.amount, 0));
  const deposit = Math.max(0, Math.min(total, num(body.deposit || 0) || 0));
  const method = ['cash', 'interac', 'other'].includes(body.method) ? body.method : 'cash';
  const prev = a.receipt || {};
  return { number: prev.number || 'R-' + String(a.ref || a.id).replace(/^DB-/, ''), date: prev.date || core.nowLocal().date, lines, total, deposit, balance: num(total - deposit),
    method, note: core.clean(body.note, 500) || '', updated: new Date().toISOString() };
}
function url(a) { const t = sign.token('rcpt:' + a.id, 400); return t ? site() + '/recu?id=' + encodeURIComponent(a.id) + '&t=' + encodeURIComponent(t) : ''; }
function verify(id, t) { return sign.verify('rcpt:' + id, t); }
const L = {
  fr: { title: 'Reçu', no: 'Reçu n°', date: 'Date', total: 'Total', dep: 'Dépôt reçu (Interac)', bal: 'Solde payé', methods: { cash: 'en argent comptant', interac: 'par Interac', other: '' }, tax: 'Aucune taxe facturée (petit fournisseur).', client: 'Cliente', svc: 'Rendez-vous du' },
  en: { title: 'Receipt', no: 'Receipt #', date: 'Date', total: 'Total', dep: 'Deposit received (Interac)', bal: 'Balance paid', methods: { cash: 'in cash', interac: 'by Interac', other: '' }, tax: 'No sales tax charged (small supplier).', client: 'Client', svc: 'Appointment on' }
};
/* Table-based HTML block that renders in every mail app and on the receipt page. */
function block(a, r, lang, when) {
  const T = L[lang === 'en' ? 'en' : 'fr'], esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const td = 'padding:9px 0;border-bottom:1px solid #EAD9BF;font:15px Georgia,serif;color:#4A3326', tdr = td + ';text-align:right;color:#2B1810;font-weight:600';
  const row = (k, v, strong) => `<tr><td style="${td}${strong ? ';font-weight:600;color:#2B1810' : ''}">${esc(k)}</td><td style="${tdr}">${esc(v)}</td></tr>`;
  let h = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 8px"><tr><td style="font:12px Georgia,serif;letter-spacing:.18em;text-transform:uppercase;color:#8A5F26;padding:0 0 6px">${esc(T.no)} ${esc(r.number)}</td><td style="font:13px Georgia,serif;color:#6B5141;text-align:right;padding:0 0 6px">${esc(T.client)} : ${esc(a.name)}</td></tr></table>`;
  h += `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #EAD9BF">`;
  if (when) h += row(T.svc, when);
  r.lines.forEach(l => { h += row(l.label, money(l.amount, lang)); });
  h += row(T.total, money(r.total, lang), true);
  if (r.deposit) h += row(T.dep, '− ' + money(r.deposit, lang));
  if (r.balance > 0) h += row(T.bal + (T.methods[r.method] ? ' ' + T.methods[r.method] : ''), money(r.balance, lang));
  h += `</table><p style="margin:10px 0 0;font:13px Georgia,serif;color:#8A7060">${esc(T.tax)}</p>`;
  if (r.note) h += `<p style="margin:10px 0 0;font:italic 14px Georgia,serif;color:#4A3326">${esc(r.note)}</p>`;
  return h;
}
function text(a, r, lang) {
  const T = L[lang === 'en' ? 'en' : 'fr'];
  return [T.no + ' ' + r.number].concat(r.lines.map(l => l.label + ' : ' + money(l.amount, lang)), [T.total + ' : ' + money(r.total, lang)],
    r.deposit ? [T.dep + ' : −' + money(r.deposit, lang)] : [], r.balance > 0 ? [T.bal + ' : ' + money(r.balance, lang)] : [], [T.tax]).join('\n');
}
module.exports = { build, url, verify, block, text, money };
