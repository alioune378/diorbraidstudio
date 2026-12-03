'use strict';
const S = require('./_lib/store');
const subs = require('./_lib/subs');
const { json, parse } = require('./_lib/http');
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'method' });
  const b = parse(event); if (!b) return json(400, { error: 'json' });
  if (b.company) return json(200, { ok: true }); // honeypot
  if (b.consent !== true && b.consent !== 'yes') return json(422, { error: 'consent' });
  try {
    const r = await subs.add(S.store(event), { email: b.email, name: b.name, lang: b.lang, source: b.source });
    return r.error ? json(422, r) : json(200, { ok: true });
  } catch (e) { console.error(e); return json(503, { error: 'unavailable' }); }
};
