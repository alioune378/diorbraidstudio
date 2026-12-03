'use strict';
/* Netlify Blobs wrapper. Tests inject global.__DIOR_STORE. */
const crypto = require('crypto');
function store(event) {
  if (global.__DIOR_STORE) return global.__DIOR_STORE;
  const { getStore, connectLambda } = require('@netlify/blobs');
  if (event && connectLambda) { try { connectLambda(event); } catch (e) { /* v2 runtime */ } }
  // Lambda-compatible functions cannot use strong consistency (BlobsConsistencyError), so use the default
  // (eventual) reads; slot locks rely on conditional writes (onlyIfNew), which are atomic server-side.
  return getStore({ name: 'dior-booking' });
}
const newId = () => new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + crypto.randomBytes(4).toString('hex');

async function listJSON(st, prefix) {
  const { blobs } = await st.list({ prefix });
  const out = await Promise.all(blobs.map(b => st.get(b.key, { type: 'json' })));
  return out.filter(Boolean);
}
async function getSettings(st) { return (await st.get('settings', { type: 'json' })) || null; }

/* Acquire every lock for `id`; on any conflict undo what we took. onlyIfNew makes each write atomic. */
async function acquire(st, keys, id) {
  const taken = [];
  for (const k of keys) {
    const cur = await st.get(k);
    if (cur && cur !== id) { await undo(st, taken); return false; }
    if (cur === id) continue;
    let r; try { r = await st.set(k, id, { onlyIfNew: true }); } catch (e) { r = await st.set(k, id); }
    if (r && r.modified === false) { await undo(st, taken); return false; } // someone else holds this cell
    taken.push(k);
  }
  return true;
}
async function undo(st, keys) { for (const k of keys) await st.delete(k); } // keys we just wrote ourselves
async function release(st, keys, id) {
  for (const k of keys) { const cur = await st.get(k); if (cur === id) await st.delete(k); }
}
module.exports = { store, newId, listJSON, getSettings, acquire, release };
