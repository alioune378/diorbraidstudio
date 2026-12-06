'use strict';
/* In-memory stand-in for the Netlify Blobs store used by the functions (tests only). */
module.exports = function memStore() {
  const m = new Map();
  return {
    _m: m,
    async get(k, o) { if (!m.has(k)) return null; const v = m.get(k); return o && o.type === 'json' ? JSON.parse(v) : v; },
    async set(k, v, o) { if (o && o.onlyIfNew && m.has(k)) return { modified: false }; m.set(k, String(v)); return { modified: true }; },
    async setJSON(k, v) { m.set(k, JSON.stringify(v)); return { modified: true }; },
    async delete(k) { m.delete(k); },
    async list({ prefix }) { return { blobs: [...m.keys()].filter(k => k.startsWith(prefix || '')).map(key => ({ key })) }; }
  };
};
