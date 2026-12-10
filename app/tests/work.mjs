/* The staff workspace, in a real browser against the real database. Needs the same temporary logins as
   live.mjs (removed afterwards); it adds one project of its own and removes it, and leaves every real
   record alone. Run by hand:
     npm run build && FXPW='<the temporary password>' OUT=/tmp node tests/work.mjs */
import pkg from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const { chromium } = pkg;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), PORT = 8393, BASE = 'http://127.0.0.1:' + PORT + '/portal/', PW = process.env.FXPW, OUT = process.env.OUT;
let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => { let f = decodeURIComponent(new URL(req.url, BASE).pathname); if (f.endsWith('/')) f += 'index.html';
  const fp = path.join(ROOT, f); if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(fp)] || 'application/octet-stream' }); res.end(fs.readFileSync(fp)); }).listen(PORT, '127.0.0.1');
if (!PW) { console.log('FXPW is not set: nothing run.'); process.exit(0); }
const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1' } } : {});
async function ctx() { const c = await b.newContext({ viewport: { width: 1280, height: 860 } }); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept()); return { c, p, errs }; }
async function login(p, who) { await p.goto(BASE + '#/login'); await p.fill('#li-email', who + '@fx-test.invalid'); await p.fill('#li-pass', PW); await p.click('button:has-text("Log in")'); await p.waitForSelector('text=Log out', { timeout: 20000 }); await sleep(800); }
const text = p => p.evaluate(() => document.body.innerText);
const work = p => p.$$eval('aside nav[aria-label="Portal"] a[data-group="work"]', a => a.map(x => x.textContent));
const NAME = 'Test project ' + Date.now();

console.log('a public user');
const P = await ctx(); await login(P.p, 'patient');
{ const p = P.p; chk('has no Work section in the sidebar', (await work(p)).length === 0);
  for (const h of ['projects', 'events', 'training', 'activation', 'products']) { await p.goto(BASE + '#/work/' + h); await sleep(900); if (/#\/work/.test(p.url())) { chk('is turned away from ' + h, false, p.url()); } }
  chk('is turned away from every Work page', !/#\/work/.test(p.url()), p.url()); }

console.log('\nstaff');
const A = await ctx(); await login(A.p, 'admin'); const S = await ctx(); await login(S.p, 'staff');
{ const p = A.p; await p.goto(BASE + '#/admin/members'); await p.waitForSelector('[data-member="staff@fx-test.invalid"]', { timeout: 20000 }); const row = p.locator('[data-member="staff@fx-test.invalid"]'); await row.locator('select').first().selectOption('staff'); await row.locator('button:has-text("Save")').click(); await sleep(1500); }
{ const p = S.p; await p.reload(); await p.waitForSelector('text=Log out'); await sleep(1200);
  chk('staff with no admin area still get the five Work segments', (await work(p)).join() === 'Projects,Events,Training and slides,Brand activation,Products', await work(p));
  await p.goto(BASE + '#/work/projects'); await p.waitForSelector('[data-testid="flow"]', { timeout: 20000 });
  const open0 = Number(await p.locator('[data-tile="Open"] div').first().innerText());
  await p.click('button:has-text("Add project")'); await p.fill('#w-title', NAME); await p.fill('#w-cat', 'Testing'); await p.selectOption('#w-status', 'Planning'); await p.fill('#w-end', '2020-01-31'); await p.fill('#w-owner', 'Temp Staff'); await p.fill('#w-sum', 'Made by the browser test.');
  await p.click('text=+ Add a link'); await p.fill('input[aria-label="Link address"]', 'javascript:alert(1)'); await p.locator('[role="dialog"] button.btn').click(); await sleep(600);
  chk('a link that is not https is refused', /must start with https/.test(await text(p)));
  await p.fill('input[aria-label="Link label"]', 'Brief'); await p.fill('input[aria-label="Link address"]', 'https://example.com/brief'); await p.locator('[role="dialog"] button.btn').click();
  await p.waitForSelector(`tr[data-item="${NAME}"]`, { timeout: 20000 });
  chk('any staff member adds a project', /Planning/i.test(await p.locator(`tr[data-item="${NAME}"]`).innerText()));
  chk('it counts as open, and as overdue because its due date has passed', Number(await p.locator('[data-tile="Open"] div').first().innerText()) === open0 + 1 && /overdue/.test(await p.locator(`tr[data-item="${NAME}"]`).innerText()) && Number(await p.locator('[data-tile="Overdue"] div').first().innerText()) >= 1);
  await p.click('[data-step="Planning"]'); await sleep(400); chk('the flow step lists the projects at that step', await p.locator(`tr[data-item="${NAME}"]`).count() === 1 && await p.locator('tbody tr').count() === Number(await p.locator('[data-step="Planning"] span.rounded-full').innerText()));
  await p.click('[data-step="Review"]'); await sleep(400); chk('and another step does not', await p.locator(`tr[data-item="${NAME}"]`).count() === 0); await p.click('[data-step="Review"]');
  await p.click(`tr[data-item="${NAME}"]`); await p.waitForSelector('[data-testid="discussion"]');
  chk('the record shows its link, opening in a new tab without handing over the page', await p.locator('[data-testid="links"] a[href="https://example.com/brief"][target="_blank"][rel~="noopener"]').count() === 1);
  await p.fill('#w-post', 'First update from staff.'); await p.locator('input[aria-label="Attachment"]').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% test\n') }); await p.click('button:has-text("Post")');
  await p.waitForSelector('[data-post]', { timeout: 30000 }); await sleep(1200); const post = await p.locator('[data-post]').innerText();
  chk('a comment with an attachment is posted under the real name', /Temp Staff/.test(post) && /First update from staff\./.test(post) && /notes\.pdf/.test(post), post);
  const href = await p.locator('[data-post] a').getAttribute('href');
  chk('the attachment opens through a short-lived signed link, with no public address', /\/object\/sign\/fx-work\//.test(href || '') && (await p.evaluate(async u => (await fetch(u.replace('/object/sign/', '/object/public/').split('?')[0])).status, href)) >= 400, href && href.slice(0, 80));
  await p.screenshot({ path: OUT + '/work-project.png' }); }
{ const p = A.p; await p.goto(BASE + '#/work/projects'); await p.waitForSelector(`tr[data-item="${NAME}"]`, { timeout: 20000 }); await p.click(`tr[data-item="${NAME}"]`); await p.waitForSelector('[data-post]');
  await p.fill('#w-post', 'Reply from the admin.'); await p.click('button:has-text("Post")'); await p.waitForFunction(() => document.querySelectorAll('[data-post]').length === 2, null, { timeout: 20000 });
  chk('someone else sees the discussion and replies', /Temp Admin/.test(await p.locator('[data-post]').nth(1).innerText()));
  await p.click('[role="dialog"] button:has-text("Edit")'); await p.selectOption('#w-status', 'Done'); await p.locator('[role="dialog"] button.btn').click(); await sleep(1500);
  chk('anyone on staff can move it along: now Done and no longer overdue', /Done/i.test(await p.locator(`tr[data-item="${NAME}"]`).innerText()) && !/overdue/.test(await p.locator(`tr[data-item="${NAME}"]`).innerText())); }
{ const p = S.p; for (const [h, t] of [['events', 'Events'], ['training', 'Training and slides'], ['activation', 'Brand activation'], ['products', 'Products']]) { await p.goto(BASE + '#/work/' + h); await p.waitForSelector('tbody tr', { timeout: 20000 }); await sleep(400);
    chk(t + ': lists the entries loaded from Drive and the sheet', await p.locator('tbody tr').count() >= 6 && (await text(p)).includes(t)); await p.screenshot({ path: OUT + '/work-' + h + '.png' }); }
  await p.setViewportSize({ width: 360, height: 740 }); for (const h of ['projects', 'events', 'activation']) { await p.goto(BASE + '#/work/' + h); await sleep(1500); const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); chk('phone 360px, ' + h + ': no sideways scroll', w <= 1, w); }
  await p.setViewportSize({ width: 1280, height: 860 });
  await p.goto(BASE + '#/work/events'); await p.waitForSelector('tbody tr'); await p.locator('tbody tr').first().click(); await p.waitForSelector('[data-testid="discussion"]');
  chk('staff cannot remove a record they did not add (no Remove button)', await p.locator('[role="dialog"] button:has-text("Remove")').count() === 0 && await p.locator('[role="dialog"] button:has-text("Edit")').count() === 1);
  await p.keyboard.press('Escape'); await p.goto(BASE + '#/work/projects'); await p.waitForSelector(`tr[data-item="${NAME}"]`); await p.click(`tr[data-item="${NAME}"]`); await p.waitForSelector('[data-post]');
  await p.click('[role="dialog"] button:has-text("Remove")'); await p.waitForFunction(n => !document.querySelector(`tr[data-item="${n}"]`), NAME, { timeout: 20000 });
  chk('whoever added a project can remove it, with its discussion', await p.locator(`tr[data-item="${NAME}"]`).count() === 0); }
for (const x of [A, S, P]) chk('no page errors', x.errs.length === 0, x.errs);
await b.close(); srv.close(); console.log(bad ? '\n' + bad + ' FAILED' : '\nall passed'); process.exit(bad ? 1 : 0);
