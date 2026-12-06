'use strict';
/* Local test server: serves dist/ and runs the real booking functions against an in-memory store.
   Test knobs (POST /__mode {api, delay, form}): api = ok | 500 | hang ; delay = ms ; form = ok | 500 */
const http = require('http'), fs = require('fs'), path = require('path');
global.__DIOR_STORE = require('./memstore')();
const fns = { request: require('../netlify/functions/request').handler, availability: require('../netlify/functions/availability').handler };
let mode = { api: 'ok', delay: 0, form: 'ok' }, calls = { request: 0, form: 0 };
const DIST = path.join(__dirname, '..', 'dist');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.json': 'application/json' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); let body = [];
  req.on('data', c => body.push(c)).on('end', async () => {
    body = Buffer.concat(body).toString();
    if (u.pathname === '/__mode') { mode = Object.assign(mode, JSON.parse(body || '{}')); calls = { request: 0, form: 0 }; return res.end('ok'); }
    if (u.pathname === '/__state') { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ calls, appts: [...global.__DIOR_STORE._m.keys()].filter(k => k.startsWith('appt/')).length })); }
    const fn = u.pathname.startsWith('/api/') && fns[u.pathname.slice(5)];
    if (fn) {
      if (u.pathname === '/api/request') calls.request++;
      if (u.pathname === '/api/request' && mode.api === 'hang') return; // never answers
      if (u.pathname === '/api/request' && mode.api === '500') { res.writeHead(500); return res.end('{}'); }
      const r = await fn({ httpMethod: req.method, body, queryStringParameters: Object.fromEntries(u.searchParams) });
      return setTimeout(() => { res.writeHead(r.statusCode, r.headers); res.end(r.body); }, u.pathname === '/api/request' ? mode.delay : 0);
    }
    if (req.method === 'POST') { calls.form++; res.writeHead(mode.form === 'ok' ? 200 : 500); return res.end('ok'); } // Netlify Forms stand-in
    let f = path.join(DIST, decodeURIComponent(u.pathname)); if (f.endsWith('/')) f += 'index.html';
    fs.readFile(f, (e, data) => { if (e) { res.writeHead(404); return res.end('nf'); } res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(data); });
  });
}).listen(process.env.PORT || 8899, () => console.log('test server on', process.env.PORT || 8899));
