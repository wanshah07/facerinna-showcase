/* The portal's Google Drive path, in a real browser against the real database, with the Drive script stood in
   for (the script itself is tested in tools/case-photos.test.mjs). The stand-in keeps the picture in memory and
   makes the same database calls the script makes, as the person signed in.
   Needs the same temporary logins as live.mjs, removed afterwards, and is run by hand:
     npm run build && FXPW='<the temporary password>' OUT=/tmp node tests/drive.mjs */
import pkg from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const { chromium } = pkg;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), PORT = 8392, BASE = 'http://127.0.0.1:' + PORT + '/portal/', PW = process.env.FXPW, OUT = process.env.OUT;
const SB = 'https://hjnqcunyjfnpnunkiacw.supabase.co', KEY = 'sb_publishable_-54D0iRJs5X7LtEgDHM8sw_UARijlyf', SCRIPT = 'https://script.google.com/macros/s/AKfycbSTANDINSTANDINSTANDINSTANDIN/exec';
let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => { let f = decodeURIComponent(new URL(req.url, BASE).pathname); if (f.endsWith('/')) f += 'index.html';
  const fp = path.join(ROOT, f); if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(fp)] || 'application/octet-stream' }); res.end(fs.readFileSync(fp)); }).listen(PORT, '127.0.0.1');
if (!PW) { console.log('FXPW is not set: nothing run.'); process.exit(0); }
const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1' } } : {});
const kept = {}; let calls = [];
async function ctx() { const c = await b.newContext({ viewport: { width: 1280, height: 860 } }); const p = await c.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  /* the admin's setting, as if the script address had been saved in Content */
  await p.route('**/rest/v1/fx_content*', async r => { if (!/uploads\.drive_url/.test(decodeURIComponent(r.request().url()))) return r.continue(); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ key: 'uploads.drive_url', value: SCRIPT }]) }); });
  await p.route(SCRIPT, async r => { const q = r.request().postDataJSON(); calls.push({ action: q.action, type: r.request().headers()['content-type'] });
    const h = { apikey: KEY, Authorization: 'Bearer ' + q.token, 'Content-Type': 'application/json' }; const say = o => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
    if (q.action === 'add') { const mine = await c.request.post(SB + '/rest/v1/rpc/fx_my_open_enrolment', { headers: h, data: { p_enrolment: q.enrolment } }); if ((await mine.json()) !== true) return say({ ok: false, error: 'This ticket is not open for you to add to.' });
      const id = 'standin_' + Math.random().toString(36).slice(2).padEnd(20, '0'); const made = await c.request.post(SB + '/rest/v1/fx_uploads?select=*', { headers: { ...h, Prefer: 'return=representation' }, data: { enrolment_id: q.enrolment, kind: q.kind, drive_id: id, caption: q.caption, note: q.note } });
      if (made.status() !== 201) return say({ ok: false, error: (await made.json()).message }); kept[id] = { mime: q.mime, data: q.data }; return say({ ok: true, row: (await made.json())[0] }); }
    const rows = await (await c.request.get(SB + '/rest/v1/fx_uploads?id=eq.' + q.id + '&select=id,enrolment_id,drive_id', { headers: h })).json(); if (!Array.isArray(rows) || rows.length !== 1 || !kept[rows[0].drive_id]) return say({ ok: false, error: 'Not found.' });
    if (q.action === 'get') return say({ ok: true, ...kept[rows[0].drive_id] });
    if (q.action === 'remove') { const gone = await (await c.request.delete(SB + '/rest/v1/fx_uploads?id=eq.' + q.id + '&select=id', { headers: { ...h, Prefer: 'return=representation' } })).json(); if (gone.length !== 1) return say({ ok: false, error: 'That entry is not yours to remove.' }); delete kept[rows[0].drive_id]; return say({ ok: true }); }
    say({ ok: false, error: 'unknown action' }); });
  return { c, p, errs }; }
async function login(p, who) { await p.goto(BASE + '#/login'); await p.fill('#li-email', who + '@fx-test.invalid'); await p.fill('#li-pass', PW); await p.click('button:has-text("Log in")'); await p.waitForSelector('text=Log out', { timeout: 20000 }); await sleep(800); }
let PNG;

const A = await ctx(); await login(A.p, 'admin');
{ const p = A.p; await p.goto(BASE + '#/admin/case-studies'); await sleep(1200);
  if (!(await p.locator('[data-study="ZZT"]').count())) { await p.click('button:has-text("New study")'); await p.fill('#st-code', 'zzt'); await p.fill('#st-title', 'Test study, not a real one'); await p.fill('#st-sum', 'x'); await p.fill('#st-det', 'x');
  await p.click('button:has-text("Add as a draft")'); await sleep(1500); }
  if (await p.locator('[data-study="ZZT"] button:has-text("Open to invited patients")').count()) { await p.click('[data-study="ZZT"] button:has-text("Open to invited patients")'); await sleep(1500); }
  if (!/\(1\)/.test(await p.locator('[data-invited="ZZT"] button').first().innerText())) { await p.click('[data-invited="ZZT"] button'); await p.fill('#inv-ZZT', 'patient@fx-test.invalid'); await p.click('[data-invited="ZZT"] button:has-text("Invite")'); await p.waitForSelector('[data-invited="ZZT"] li', { timeout: 20000 }); } }
const S = await ctx(); await login(S.p, 'staff');
{ await A.p.goto(BASE + '#/admin/members'); await A.p.waitForSelector('[data-member="staff@fx-test.invalid"]', { timeout: 20000 }); const row = A.p.locator('[data-member="staff@fx-test.invalid"]'); await row.locator('select').first().selectOption('staff'); if (!(await row.locator('label:has-text("Case studies") input').isChecked())) await row.locator('label:has-text("Case studies")').click(); if (await row.locator('button:has-text("Save")').isEnabled()) await row.locator('button:has-text("Save")').click(); await sleep(1500); }
const P = await ctx(); await login(P.p, 'patient'); let ticket = '';
PNG = Buffer.from(await P.p.evaluate(() => { const k = document.createElement('canvas'); k.width = k.height = 40; const g = k.getContext('2d'); g.fillStyle = '#9aa'; g.fillRect(0, 0, 40, 40); return k.toDataURL('image/png').split(',')[1]; }), 'base64');
{ const p = P.p; await p.goto(BASE + '#/case-studies'); await p.waitForSelector('text=Test study, not a real one'); await sleep(1200);
  if (await p.locator('a:has-text("Join this case study")').count()) { await p.click('a:has-text("Join this case study")'); await p.waitForSelector('#j-year');
  await p.fill('#j-year', '1992'); await p.selectOption('#j-gender', 'female'); await p.selectOption('#j-state', 'Selangor'); await p.selectOption('#j-skin', 'dry'); await p.selectOption('#j-preg', 'no'); await p.click('label:has-text("Dryness")');
  await p.fill('#j-sign', 'Temp Patient'); for (const s of ['I have read and understood', 'explicit consent', 'photographs of the skin area being taken']) await p.locator('label', { hasText: s }).locator('input').check();
  await p.click('button:has-text("Agree and join")'); await p.waitForSelector('[data-testid="ticket"]', { timeout: 20000 }); ticket = await p.locator('[data-testid="ticket"]').innerText(); }
  await p.goto(BASE + '#/my'); await p.waitForSelector('text=/ZZT-\\d\\d-\\d{4}/'); ticket = (await p.evaluate(() => document.body.innerText)).match(/ZZT-\d\d-\d{4}/)[0]; const up = p.locator('[data-uploads]');
  await up.locator('select').selectOption('before'); await up.locator('input[type="file"]').setInputFiles({ name: 'cheek.png', mimeType: 'image/png', buffer: PNG }); await up.locator('input[maxlength="300"]').fill('Left cheek, day 0'); await up.locator('form button').last().click();
  await up.locator('[data-upload="before"] img').waitFor({ timeout: 30000 }); await sleep(800);
  chk('with a Drive script set, the photograph goes to the script, not to the project\'s storage', calls.some(x => x.action === 'add') && Object.keys(kept).length === 1, calls);
  chk('the request is a plain one an Apps Script can answer', calls.every(x => /^text\/plain/.test(x.type || '')), calls);
  chk('what reaches the script is the redrawn JPEG, not the original file', Object.values(kept)[0].mime === 'image/jpeg', Object.values(kept)[0].mime + ' ' + Object.values(kept)[0].data.length);
  const src = await up.locator('[data-upload="before"] img').getAttribute('src');
  chk('the subject sees it, held only in the tab (a blob address)', /^blob:/.test(src) && await up.locator('[data-upload="before"] img').evaluate(i => i.complete && i.naturalWidth > 0), src);
  const n = calls.length; await up.locator('input[type="file"]').setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('this is not a picture') }); await up.locator('form button').last().click(); await sleep(1500);
  chk('a picture that cannot be redrawn is refused, never sent as it is', /cannot be read/.test(await up.innerText()) && calls.length === n);
  await p.screenshot({ path: OUT + '/drive-my.png', fullPage: true }); }
{ const p = S.p; await p.goto(BASE + '#/admin/case-studies'); await p.reload(); await p.waitForSelector('text=' + ticket, { timeout: 20000 }); await p.click('tr:has-text("' + ticket + '")'); const up = p.locator('[role="dialog"] [data-uploads]');
  await up.locator('[data-upload="before"] img').waitFor({ timeout: 30000 }); await sleep(600);
  chk('staff with the Case studies area see it through the script', await up.locator('[data-upload="before"] img').evaluate(i => i.complete && i.naturalWidth > 0) && await up.locator('button').count() === 0); }
{ const p = A.p; const tk = await p.evaluate(() => JSON.parse(localStorage.getItem('fx.portal.auth')).access_token);   /* an admin is not the subject */
  const id = (await (await A.c.request.get(SB + '/rest/v1/fx_uploads?select=id', { headers: { apikey: KEY, Authorization: 'Bearer ' + tk } })).json())[0].id;
  const out = await p.evaluate(async ([u, id, token]) => (await fetch(u, { method: 'POST', body: JSON.stringify({ action: 'remove', id, token }) })).json(), [SCRIPT, id, tk]);
  chk('someone who is not the subject cannot remove it, even an admin', out.ok === false && Object.keys(kept).length === 1, out); }
{ const p = P.p; const up = p.locator('[data-uploads]'); await up.locator('li button').first().click(); await p.waitForFunction(() => document.querySelectorAll('[data-uploads] li').length === 0, null, { timeout: 20000 });
  chk('the subject removes it: gone from the list and from the store', Object.keys(kept).length === 0 && calls.some(x => x.action === 'remove')); }
for (const x of [A, S, P]) chk('no page errors', x.errs.length === 0, x.errs);
await b.close(); srv.close(); console.log(bad ? '\n' + bad + ' FAILED' : '\nall passed'); process.exit(bad ? 1 : 0);
