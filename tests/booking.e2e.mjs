/* End-to-end booking tests (Chromium; phone/tablet sizes emulated). Needs: node tests/dev-server.js  Run: node tests/booking.e2e.mjs */
import { createRequire } from 'node:module';
const require = createRequire('/opt/npm-tools/node_modules/'); const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:8899', OUT = process.env.SHOTS || '/tmp/shots';
require('fs').mkdirSync(OUT, { recursive: true });
const mode = m => fetch(BASE + '/__mode', { method: 'POST', body: JSON.stringify(Object.assign({ api: 'ok', delay: 0, form: 'ok' }, m)) });
const state = () => fetch(BASE + '/__state').then(r => r.json());
let n = 0, pass = 0, fails = []; const RUN = Math.floor(Math.random() * 90) + 10;
async function test(name, fn) { try { await fn(); pass++; console.log('  ✓', name); } catch (e) { fails.push(name); console.log('  ✗', name, '—', e.message.split('\n')[0]); } }
const eq = (a, b, m) => { if (a !== b) throw new Error(m + ` (got ${a}, want ${b})`); };
const truthy = (a, m) => { if (!a) throw new Error(m); };
const browser = await chromium.launch();
async function page(ctxOpts = { viewport: { width: 1366, height: 768 } }, lang = 'en') {
  const ctx = await browser.newContext(ctxOpts); const p = await ctx.newPage(); p.setDefaultTimeout(10000);
  p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await p.goto(BASE + (lang === 'en' ? '/en/booking/' : '/fr/reservation/'), { waitUntil: 'load' });
  return p;
}
async function fill(p, { name = 'Test Client', phone, consent = true, slot = true } = {}) {
  n++;
  await p.locator('input[data-id="fulani"]').click();
  await p.locator('#var-choices input').nth(2).click();
  await p.locator('#addon-choices input').first().click();
  if (slot) {
    await p.waitForSelector('#cal-grid button.av');
    const days = p.locator('#cal-grid button.av'); await days.nth(n % Math.min(5, await days.count())).click();
    await p.waitForSelector('#times button'); const times = p.locator('#times button'); await times.nth((n * 3) % (await times.count())).click();
  }
  if (name) await p.fill('#f-name', name);
  await p.fill('#f-phone', phone || '438 5' + String(RUN).padStart(2, '0') + ' ' + String(1000 + n));
  if (consent) await p.check('#f-consent');
}
async function notUnderHeader(p, sel) {
  const hb = await p.locator('.hdr').boundingBox(), eb = await p.locator(sel).boundingBox();
  truthy(eb.y >= hb.y + hb.height - 2, `${sel} hidden under the header (top ${Math.round(eb.y)} vs header bottom ${Math.round(hb.y + hb.height)})`);
}

console.log('Windows laptop (1366×768, Chrome)');
await test('happy path: saved, branded confirmation in under 5 s', async () => {
  await mode({}); const p = await page(); await fill(p);
  await p.locator('#s5').scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + '/1-send-block-desktop.png' });
  const t0 = Date.now(); await p.click('#send2');
  await p.waitForSelector('#done:not([hidden])', { timeout: 5000 }); const ms = Date.now() - t0;
  const txt = await p.textContent('#done');
  truthy(/Fulani/.test(txt) && /\$/.test(txt) && /Request number/.test(txt), 'confirmation lists service, price and reference');
  truthy(/personally contact you/.test(txt), 'confirmation explains Dior confirms personally');
  eq(await p.isVisible('.done-check'), true, 'checkmark visible');
  eq(await p.isHidden('#bk'), true, 'form replaced by confirmation');
  await p.waitForTimeout(700); await notUnderHeader(p, '#done h2');
  await p.screenshot({ path: OUT + '/2-confirmation-desktop.png' });
  truthy(!(await p.textContent('#send')).includes('Sending'), 'sidebar button not stuck on “Sending…”');
  eq(await p.isVisible('.summary .actions'), false, 'sidebar buttons hidden after success');
  eq(p.errors.length, 0, 'no script errors: ' + p.errors.join(' | '));
  console.log('     saved and confirmed in', ms, 'ms');
});
await test('missing name: inline message, page jumps to the field, field focused, not under header', async () => {
  await mode({}); const p = await page(); await fill(p, { name: '' });
  await p.click('#send2'); await p.waitForTimeout(900);
  truthy((await p.textContent('#e-name')).length > 3, 'inline error shown');
  eq(await p.evaluate(() => document.activeElement && document.activeElement.id), 'f-name', 'focus moved to name');
  await notUnderHeader(p, '#f-name');
  eq((await state()).calls.request, 0, 'nothing sent');
});
await test('nothing filled: jumps to service choice first', async () => {
  const p = await page(); await p.locator('#s5').scrollIntoViewIfNeeded(); await p.click('#send2'); await p.waitForTimeout(900);
  eq(await p.evaluate(() => document.activeElement && document.activeElement.name), 'service', 'focus on service');
  await notUnderHeader(p, '#e-service');
});
await test('repeated clicks send one request and create one appointment', async () => {
  await mode({ delay: 1500 }); const before = (await state()).appts; const p = await page(); await fill(p);
  await p.locator('#send2').click(); await p.locator('#send2').click({ force: true }).catch(() => {}); await p.locator('#send').click({ force: true }).catch(() => {});
  await p.waitForSelector('#done:not([hidden])', { timeout: 6000 });
  const s = await state(); eq(s.calls.request, 1, 'one request'); eq(s.appts, before + 1, 'one appointment');
});
await test('slow connection (4 s): instant “Sending…” feedback, then confirmation', async () => {
  await mode({ delay: 4000 }); const p = await page(); await fill(p);
  await p.click('#send2'); await p.waitForTimeout(150);
  truthy(/Sending/.test(await p.textContent('#send2')), 'button shows Sending immediately');
  eq(await p.isDisabled('#send2'), true, 'button disabled while sending');
  await p.waitForSelector('#done:not([hidden])', { timeout: 8000 });
});
await test('server error + backup also down: clear failure, details kept, Try again works', async () => {
  await mode({ api: '500', form: '500' }); const p = await page(); await fill(p, { name: 'Keep Me' });
  await p.click('#send2'); await p.waitForSelector('#fail:not([hidden])', { timeout: 8000 });
  eq(await p.inputValue('#f-name'), 'Keep Me', 'name still filled'); eq(await p.isVisible('#bk'), true, 'form still there');
  truthy(!(await p.textContent('#send2')).includes('Sending'), 'button back to normal');
  await p.screenshot({ path: OUT + '/3-failure-desktop.png' });
  await mode({}); await p.click('#retry'); await p.waitForSelector('#done:not([hidden])', { timeout: 6000 });
});
await test('server error but backup copy received: success without a reference', async () => {
  await mode({ api: '500', form: 'ok' }); const p = await page(); await fill(p);
  await p.click('#send2'); await p.waitForSelector('#done:not([hidden])', { timeout: 8000 });
  truthy(!/Request number/.test(await p.textContent('#done')), 'no reference claimed');
});
await test('no answer at all: never stuck — “still sending” at 6 s, verified retry, ends by ~30 s', async () => {
  await mode({ api: 'hang', form: '500' }); const p = await page(); await fill(p);
  const t0 = Date.now(); await p.click('#send2'); await p.waitForTimeout(6600);
  truthy(/keep this page open/.test(await p.textContent('#send-status')), 'reassurance message after 6 s');
  await p.waitForSelector('#fail:not([hidden])', { timeout: 30000 }); const s = Date.now() - t0;
  eq((await state()).calls.request, 2, 'checked once more with the same key before giving up');
  truthy(!(await p.textContent('#send2')).includes('Sending'), 'button restored');
  console.log('     gave up cleanly after', Math.round(s / 1000), 's');
});
await test('optional inspiration photo is uploaded with the request', async () => {
  await mode({}); const p = await page(); await fill(p);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await p.setInputFiles('#f-photo', { name: 'braids.png', mimeType: 'image/png', buffer: png });
  await p.click('#send2'); await p.waitForSelector('#done:not([hidden])', { timeout: 8000 });
});
console.log('French');
await test('French labels, button and confirmation', async () => {
  await mode({}); const p = await page(undefined, 'fr');
  truthy((await p.textContent('#send2')).includes('Envoyer ma demande de rendez-vous'), 'French button label');
  await fill(p); await p.click('#send2'); await p.waitForSelector('#done:not([hidden])', { timeout: 5000 });
  truthy(/Merci/.test(await p.textContent('#done')) && /N° de demande/.test(await p.textContent('#done')), 'French confirmation');
});
for (const [label, opts] of [['iPhone 13 size', devices['iPhone 13']], ['Android (Pixel 7) size', devices['Pixel 7']], ['iPad size', devices['iPad (gen 7)']], ['small laptop 1280×720', { viewport: { width: 1280, height: 720 } }]]) {
  console.log(label);
  await test(label + ': full journey, no sideways scrolling, button full width', async () => {
    await mode({}); const o = Object.assign({}, opts); delete o.defaultBrowserType; const p = await page(o);
    await fill(p); await p.locator('#s5').scrollIntoViewIfNeeded();
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); truthy(over <= 1, 'page wider than screen by ' + over + 'px');
    await p.locator('#send2').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    const bb = await p.locator('#send2').boundingBox(), sb = await p.locator('#s5').boundingBox(); truthy(bb.width > sb.width * 0.8, 'button spans the block');
    truthy(!(await p.evaluate(() => { const m = document.getElementById('mbar'); return m && m.classList.contains('show'); })), 'floating mobile bar hidden when the main button is on screen');
    const slug = label.split(' ')[0].toLowerCase(); await p.screenshot({ path: `${OUT}/4-${slug}-send.png` });
    await p.click('#send2'); await p.waitForSelector('#done:not([hidden])', { timeout: 5000 }); await p.waitForTimeout(700);
    await notUnderHeader(p, '#done h2'); await p.screenshot({ path: `${OUT}/5-${slug}-done.png` });
    eq(p.errors.length, 0, 'no script errors: ' + p.errors.join(' | '));
  });
}
await browser.close();
console.log(`\n${pass} passed, ${fails.length} failed`); if (fails.length) process.exit(1);
