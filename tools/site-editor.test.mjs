/* The main page, edited from the portal (Admin > Main page) and read back by the main page.

   Everything runs against a stand-in for the portal's database: the browser's requests to Supabase are
   answered here, so nothing reaches the real project. The portal and the main page are served from one
   local origin, as on my.facerinna.com, so the editor's preview reaches the main page like it does there.

   What it has to do: open on every section from the hero to the footer, start each one from what the page
   shows, add / reorder / remove rows, save a draft (the main page does not change), save live (it does),
   preview without saving, and go back to the page's own. The main page must use only what is live. */
import pkg from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './paths.mjs';
const { chromium } = pkg;
const PORT = 8304, BASE = 'http://127.0.0.1:' + PORT;
let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++;
  console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 8000, step = 80) { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(step); } return fn(); }

if (!fs.existsSync(ROOT + 'portal/index.html') || !fs.existsSync(ROOT + 'index.html')) { console.log('build first: cd app && npm run build'); process.exit(1); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.pdf': 'application/pdf' };
const srv = http.createServer((req, res) => {
  let f = decodeURIComponent(new URL(req.url, BASE).pathname); if (f.endsWith('/')) f += 'index.html';
  if (f === '/sw.js') { res.writeHead(404); res.end(); return; }
  const fp = path.join(ROOT, f);
  if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(fs.readFileSync(fp));
});
await new Promise(r => srv.listen(PORT, '127.0.0.1', r));

/* ── the stand-in database ── */
const UID = '00000000-0000-4000-8000-00000000abcd';
const USER = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'editor@test.invalid', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, role: 'authenticated', exp: 4102444800 }) + '.sig';
const SESSION = { access_token: JWT, token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r', user: USER };
const site = new Map();   // key -> row
const writes = [];
async function db(route) {
  const req = route.request(), u = new URL(req.url()), p = u.pathname, m = req.method();
  const one = /vnd\.pgrst\.object/.test(req.headers()['accept'] || '');
  const send = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }, body: JSON.stringify(body) });
  if (m === 'OPTIONS') return send({});
  if (p === '/auth/v1/user') return send(USER);
  if (p.startsWith('/auth/v1/')) return send(SESSION);
  if (p === '/rest/v1/fx_profiles') { const me = { id: UID, full_name: 'Test Editor', phone: '0', role: 'admin', status: 'active', areas: [], prefs: {}, wants_staff: false, created_at: '2026-01-01T00:00:00Z' }; return send(one ? me : [me]); }
  if (process.env.DEBUG) console.log('db', m, p, u.search);
  if (p === '/rest/v1/fx_site') {
    const anon = !(req.headers()['authorization'] || '').includes(JWT);
    if (m === 'GET') {
      let rows = [...site.values()];
      if (anon || u.searchParams.get('live') === 'eq.true') rows = rows.filter(r => r.live);
      return send(rows);
    }
    if (m === 'POST') {
      const body = JSON.parse(req.postData() || '{}'); const list = Array.isArray(body) ? body : [body];
      const out = list.map(r => { const row = { key: r.key, live: r.live === true, data: r.data || {}, updated_at: new Date().toISOString() }; site.set(r.key, row); writes.push(['save', row.key, row.live]); return row; });
      return send(one ? out[0] : out, 201);
    }
    if (m === 'DELETE') { const k = (u.searchParams.get('key') || '').replace(/^eq\./, ''); site.delete(k); writes.push(['reset', k]); return send([], 200); }
  }
  return send([]);
}

const b = await chromium.launch();
async function open(url, { signedIn = false, init } = {}) {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } });
  if (signedIn) await c.addInitScript(s => { try { localStorage.setItem('fx.portal.auth', s); } catch (e) {} }, JSON.stringify(SESSION));
  if (init) await c.addInitScript(init);
  const errs = [];
  c.on('page', pg => pg.on('pageerror', e => errs.push(e.message)));
  // (the route added last is asked first)
  await c.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await c.route('https://hjnqcunyjfnpnunkiacw.supabase.co/**', db);
  const p = await c.newPage();
  await p.goto(BASE + url, { waitUntil: 'load' });
  return { c, p, errs };
}
const mainText = (p, sel) => p.evaluate(s => (document.querySelector(s) || {}).textContent || '', sel);

console.log('the editor opens on every section, starting from what the page shows');
const { c, p, errs } = await open('/portal/#/admin/site', { signedIn: true });
const dialogs = []; p.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
await until(() => p.locator('[data-testid="site-sections"] button').count().then(n => n > 0));
if (process.env.DEBUG) { console.log(p.url(), (await p.textContent('body')).slice(0, 400), errs); }
const keys = await p.$$eval('[data-testid="site-sections"] button', bs => bs.map(x => x.dataset.key));
chk('hero to footer, plus extra sections', JSON.stringify(keys) === JSON.stringify(['hero', 'events', 'range', 'heroes', 'evidence', 'gallery', 'clinic', 'footer', 'extra']), keys);
chk('the sidebar has the Main page link', await p.locator('a[href="#/admin/site"]').count() > 0);
await p.click('[data-key="hero"]');
chk('hero: the moving line starts as the page has it', await p.inputValue('[data-field="marquee"]') === 'WELCOME TO FACERINNA BOOTH');
chk('hero: seven slides, as the page has', (await p.textContent('[data-list="slides"] legend')).includes('(7)'));
await p.click('[data-key="range"]');
chk('range: nineteen products', (await p.textContent('[data-list="products"] legend')).includes('(19)'));
chk('range: seven series', (await p.textContent('[data-list="series"] legend')).includes('(7)'));
chk('range: the heading as the page has it', await p.inputValue('[data-field="title"]') === 'A complete, layer-able routine');
await p.click('[data-testid="add-products"]');
chk('add: a twentieth product, opened for editing', (await p.textContent('[data-list="products"] legend')).includes('(20)') && await p.locator('[data-list="products"] li[data-row="19"] [data-field="name"]').count() === 1);
await p.click('[data-list="products"] li[data-row="19"] button[aria-label^="Remove"]');
chk('remove: back to nineteen', (await p.textContent('[data-list="products"] legend')).includes('(19)'));
const firstTwo = () => p.$$eval('[data-list="products"] li > div > button:first-child', bs => bs.slice(0, 2).map(x => x.textContent.replace(/^\d+\./, '').trim()));
const before = await firstTwo();
await p.click('[data-list="products"] li[data-row="1"] button[aria-label="Move up"]');
const after = await firstTwo();
chk('reorder: the second product moves to the top', after[0] === before[1] && after[1] === before[0], { before, after });
const asked = dialogs.length;
await p.click('[data-key="heroes"]');
chk('leaving a section with unsaved changes asks first', dialogs.length === asked + 1 && /without saving/.test(dialogs.at(-1)), dialogs.at(-1));
for (const k of ['heroes', 'evidence', 'gallery', 'clinic', 'footer', 'extra', 'events']) {
  await p.click(`[data-key="${k}"]`);
  chk(`${k}: opens`, await p.locator(`[data-testid="site-editor"][data-section="${k}"]`).count() === 1);
}
chk('evidence: the four headline figures', await p.click('[data-key="evidence"]').then(() => p.textContent('[data-list="metrics"] legend')).then(t => t.includes('(4)')));
chk('footer: the phone number as the page has it', await p.click('[data-key="footer"]').then(() => p.inputValue('[data-field="phone"]')) === '+6012-9449134');

console.log('\na draft stays off the main page; preview shows it without saving');
await p.click('[data-key="clinic"]');
await p.fill('[data-field="title"]', 'Draft heading for the test');
await p.click('[data-testid="site-draft"]');
await until(() => p.locator('[data-key="clinic"] >> text=Draft').count().then(n => n > 0));
chk('saved as a draft', site.get('clinic')?.live === false && site.get('clinic')?.data.title === 'Draft heading for the test', site.get('clinic'));
const [pv] = await Promise.all([c.waitForEvent('page'), p.click('[data-testid="site-preview"]')]);
await pv.waitForLoadState('load'); await sleep(1200);
chk('preview: the main page shows the unsaved words', (await mainText(pv, '[data-site="clinic.title"]')) === 'Draft heading for the test', await mainText(pv, '[data-site="clinic.title"]'));
await pv.close();
const m1 = await open('/?site=1');
await sleep(1500);
chk('the public page: still its own heading', (await mainText(m1.p, '[data-site="clinic.title"]')) === 'Grow your clinic together with FACERINNA', await mainText(m1.p, '[data-site="clinic.title"]'));
await m1.c.close();

console.log('\nlive: the main page uses it');
await p.click('[data-key="range"]');
await p.fill('[data-field="title"]', 'The whole routine');
await p.click('[data-list="products"] li[data-row="1"] button[aria-label="Move up"]');
await p.click('[data-list="products"] li[data-row="0"] > div > button:first-child');
await p.fill('[data-list="products"] li[data-row="0"] [data-field="active"]', 'Test actives line');
await p.click('[data-testid="site-live"]');
await until(() => site.get('range')?.live === true);
chk('saved live', site.get('range')?.live === true);
await p.click('[data-key="hero"]');
await p.selectOption('[data-field="style"]', 'classic');
await p.fill('[data-field="marquee"]', 'HELLO FROM THE PORTAL');
await p.click('[data-testid="site-live"]');
await until(() => site.get('hero')?.live === true);
await p.click('[data-key="extra"]');
await p.click('[data-testid="add-blocks"]');
await p.selectOption('[data-list="blocks"] [data-field="after"]', 'heroes');
await p.fill('[data-list="blocks"] [data-field="title"]', 'A section of our own');
await p.fill('[data-list="blocks"] [data-field="text"]', 'Words <b>typed</b> here.');
await p.fill('[data-list="blocks"] [data-field="button"]', 'Talk to us');
await p.fill('[data-list="blocks"] [data-field="link"]', 'javascript:alert(1)');
await p.click('[data-testid="site-live"]');
await until(() => site.get('extra')?.live === true);
chk('a link that is not an address is not kept', site.get('extra')?.data.blocks?.[0]?.link === '', site.get('extra')?.data.blocks);

const m2 = await open('/?site=1');
await sleep(2500);
chk('the heading changed', (await mainText(m2.p, '[data-site="range.title"]')) === 'The whole routine');
chk('the product line changed, the clinical sheet still found by name', await m2.p.evaluate(() => PRODUCTS[0].active === 'Test actives line' && PRODUCTS.length === 19));
chk('the products were reordered as saved', await m2.p.evaluate(n => PRODUCTS[0].name === n, after[0]));
chk('the moving line changed', (await mainText(m2.p, '.marquee-track span')) === 'HELLO FROM THE PORTAL');
chk('classic style: no orbit, the slideshow runs', await m2.p.evaluate(() => !document.getElementById('heroOrbit') && !document.getElementById('heroShow').hidden && document.querySelectorAll('#heroShow .slide').length === 7));
const ex = await m2.p.evaluate(() => { const s = document.getElementById('extra-1'); return s && { after: s.previousElementSibling && s.previousElementSibling.id, h: s.querySelector('h2')?.textContent, p: s.querySelector('p')?.textContent, html: s.querySelector('p')?.innerHTML, btn: !!s.querySelector('a') }; });
chk('the extra section sits after the hero products', ex && ex.after === 'heroes' && ex.h === 'A section of our own', ex);
chk('...its words are shown as typed, never as markup', ex && ex.p === 'Words <b>typed</b> here.' && !/<b>/.test(ex.html), ex);
chk('...and a button with no proper address is left out', ex && ex.btn === false, ex);
chk('the draft clinic heading is still not shown', (await mainText(m2.p, '[data-site="clinic.title"]')) === 'Grow your clinic together with FACERINNA');
chk('the main page: no errors', m2.errs.length === 0, m2.errs[0]);
await m2.c.close();

console.log('\nback to the page\'s own');
for (const k of ['range', 'hero', 'extra', 'clinic']) {
  await p.click(`[data-key="${k}"]`);
    await p.click('[data-testid="site-reset"]');
  await until(() => !site.has(k));
}
chk('every saved section removed', site.size === 0, [...site.keys()]);
const m3 = await open('/?site=1');
await sleep(2000);
chk('the main page is its own again', (await mainText(m3.p, '[data-site="range.title"]')) === 'A complete, layer-able routine' && await m3.p.evaluate(() => !!document.getElementById('heroOrbit')));
await m3.c.close();
chk('the editor: no errors', errs.length === 0, errs[0]);
await c.close();

console.log('\nthe log in page, on a desk (its sliding frame once collapsed to nothing there)');
{
  const l = await open('/portal/#/login');
  await sleep(1200);
  const box = await l.p.evaluate(() => { const r = document.querySelector('.asw-box')?.getBoundingClientRect(); return r && { w: Math.round(r.width), h: Math.round(r.height) }; });
  chk('the frame is there, wide and tall', box && box.w >= 700 && box.h >= 600, box);
  chk('...with the e-mail field on screen', await l.p.locator('#li-email').isVisible());
  await l.p.click('.asw-left .asw-ghost'); await sleep(2400);
  chk('sign up slides in, the address follows', await l.p.locator('#su-email').isVisible() && await l.p.evaluate(() => location.hash.startsWith('#/signup')));
  await l.c.close();
}

await b.close(); srv.close();
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
