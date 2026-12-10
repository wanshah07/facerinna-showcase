/* The portal, end to end, in a real browser against the real database.

   It needs three confirmed logins made for the purpose (admin@, staff@ and patient@fx-test.invalid, one
   password, an fx_invites row making the first an admin) and it needs them removed afterwards, with the
   study, ticket and audit rows it creates (it leaves the real content and members alone, and removes its own
   photograph). It is therefore run by hand, never in CI:
     npm run build && FXPW='<the temporary password>' OUT=/tmp node tests/live.mjs
   No real person's data is involved and none must ever be added to this file. */
import pkg from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const { chromium } = pkg;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), PORT = 8391, BASE = 'http://127.0.0.1:' + PORT + '/portal/', PW = process.env.FXPW, OUT = process.env.OUT;
let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => { let f = decodeURIComponent(new URL(req.url, BASE).pathname); if (f.endsWith('/')) f += 'index.html';
  const fp = path.join(ROOT, f); if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(fp)] || 'application/octet-stream' }); res.end(fs.readFileSync(fp)); }).listen(PORT, '127.0.0.1');
if (!PW) { console.log('FXPW is not set: nothing run.'); process.exit(0); }
const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1' } } : {});
async function ctx(opt = {}) { const c = await b.newContext({ viewport: { width: 1280, height: 860 }, ...opt }); const p = await c.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  /* this run checks the portal's own storage; the Drive path has its own test (drive.mjs), so the saved script address is answered as "none" here */
  await p.route('**/rest/v1/fx_content*', r => /uploads\.drive_url/.test(decodeURIComponent(r.request().url())) && !/pdpa|portal/.test(decodeURIComponent(r.request().url())) ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ key: 'uploads.drive_url', value: '' }]) }) : r.continue());
  return { c, p, errs }; }
async function login(p, who) { await p.goto(BASE + '#/login'); await p.fill('#li-email', who + '@fx-test.invalid'); await p.fill('#li-pass', PW); await p.click('button:has-text("Log in")'); await p.waitForSelector('text=Log out', { timeout: 20000 }); await p.waitForSelector('text=/Welcome, Temp/', { timeout: 15000 }).catch(() => {}); await sleep(600); }
const text = p => p.evaluate(() => document.body.innerText);
/* a 40x40 grey square: a stand-in picture with nobody in it */
const PNG = await (async () => { const { c, p } = await ctx(); const d = await p.evaluate(() => { const k = document.createElement('canvas'); k.width = k.height = 40; const g = k.getContext('2d'); g.fillStyle = '#9aa'; g.fillRect(0, 0, 40, 40); return k.toDataURL('image/png').split(',')[1]; }); await c.close(); return Buffer.from(d, 'base64'); })();

console.log('nobody signed in');
{ const { c, p, errs } = await ctx();
  await p.goto(BASE); await sleep(2500);
  chk('the portal opens at /portal/ and says nothing about case studies to a visitor', /FACERINNA Portal/i.test(await text(p)) && !/case stud/i.test(await text(p)), (await text(p)).slice(0, 200));
  await p.goto(BASE + '#/case-studies'); await sleep(1500);
  chk('a visitor is not shown any case study: the page asks them to log in', /#\/login/.test(p.url()), p.url());
  const anon = await p.evaluate(async () => (await fetch('https://hjnqcunyjfnpnunkiacw.supabase.co/rest/v1/fx_studies?select=*', { headers: { apikey: 'sb_publishable_-54D0iRJs5X7LtEgDHM8sw_UARijlyf' } })).status);
  chk('and the database refuses the list of studies to someone signed out', anon === 401 || anon === 403, anon);
  await p.goto(BASE + '#/my'); await sleep(1000); chk('My tickets asks a visitor to log in', /#\/login\?next=%2Fmy/.test(p.url()), p.url());
  await p.goto(BASE + '#/admin/members'); await sleep(1000); chk('Admin asks a visitor to log in', /#\/login/.test(p.url()), p.url());
  let sent = null; await p.route('**/auth/v1/signup**', r => { sent = { url: r.request().url(), body: r.request().postDataJSON() }; r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: '00000000-0000-0000-0000-000000000001', email: 'x@fx-test.invalid', confirmation_sent_at: new Date().toISOString() }) }); });
  await p.goto(BASE + '#/signup'); await p.fill('#su-name', 'New Person'); await p.fill('#su-phone', '0123456789'); await p.fill('#su-email', 'x@fx-test.invalid'); await p.fill('#su-pass', 'longenough1');
  await p.check('input[value="staff"]'); await p.fill('#su-note', 'Sales'); await p.click('button:has-text("Sign up")'); await sleep(1200);
  chk('sign-up says to check the e-mail', /Check your e-mail/.test(await text(p)));
  chk('the sign-up is tagged as a FACERINNA one and asks for staff access', sent && sent.body.data.app === 'facerinna' && sent.body.data.wants_staff === true && sent.body.data.staff_note === 'Sales', sent && sent.body.data);
  chk('the confirmation e-mail comes back to this portal, nowhere else', sent && decodeURIComponent(sent.url).includes('redirect_to=' + BASE), sent && sent.url);
  chk('no page errors', errs.length === 0, errs); await c.close(); }

console.log('\nthe invited admin');
let WHO = ''; const A = await ctx(); await login(A.p, 'admin');
{ const p = A.p;
  chk('first log-in makes the profile from the sign-up details: greeted by name', /Welcome, Temp Admin/.test(await text(p)), (await text(p)).slice(0, 200));
  await p.goto(BASE + '#/admin'); await p.waitForSelector('[data-testid="booth-link"]', { timeout: 20000 }); await sleep(300);
  const tabs = await p.$$eval('aside nav[aria-label="Portal"] a[data-group="admin"]', a => a.map(x => x.textContent));
  chk('the sidebar gives an admin every section', tabs.join() === 'Overview,Case studies,Members,Content,Booth controls,Activity', tabs);
  await p.click('[data-testid="booth-link"]'); await p.waitForSelector('iframe[title="Booth controls"]');
  const fr = p.frameLocator('iframe[title="Booth controls"]'); await fr.locator('body').waitFor(); await sleep(1500);
  chk('Booth controls opens the booth admin inside the portal', /#\/admin\/booth/.test(p.url()) && /sign in|e-mail|admin/i.test(await fr.locator('body').innerText()), (await fr.locator('body').innerText()).slice(0, 120));
  await p.screenshot({ path: OUT + '/booth.png' });
  await p.goto(BASE + '#/admin/case-studies'); await sleep(1200);
  await p.click('button:has-text("New study")'); await p.fill('#st-code', 'zzt'); await p.fill('#st-title', 'Test study, not a real one'); await p.fill('#st-sum', 'Four weeks, one product.'); await p.fill('#st-det', 'Use the product twice a day.\nSend photographs each week.');
  await p.click('button:has-text("Add as a draft")'); await sleep(1500);
  chk('a new study starts as a draft', await p.locator('[data-study="ZZT"]').innerText().then(t => /draft/i.test(t)));
  /* the content is the real one now: it is read and saved back unchanged, never overwritten (the rule that a
     study cannot open with nobody named is checked in supabase/tests/access.sql, which rolls back) */
  await p.goto(BASE + '#/admin/content'); await p.waitForSelector('#ct-name'); await sleep(800); WHO = await p.inputValue('#ct-name');
  chk('the content page shows who is responsible', WHO.length > 0);
  if (process.env.FXSAVE) { await p.click('button:has-text("Save content")'); await sleep(1500); chk('content saves', /Saved\./.test(await text(p)) && await p.inputValue('#ct-name') === WHO); }   /* off by default: it writes to the real content and its log */
  await p.goto(BASE + '#/admin/case-studies'); await p.waitForSelector('[data-study="ZZT"]'); await p.click('[data-study="ZZT"] button:has-text("Open to invited patients")'); await sleep(1500);
  chk('the study opens, to invited patients only', await p.locator('[data-study="ZZT"]').innerText().then(t => /open to invited patients/i.test(t)));
  await p.click('[data-invited="ZZT"] button'); await p.fill('#inv-ZZT', 'patient@fx-test.invalid'); await p.click('[data-invited="ZZT"] form button'); await p.waitForSelector('[data-invited="ZZT"] li', { timeout: 20000 });
  chk('the admin invites a patient by e-mail', /patient@fx-test\.invalid/.test(await p.locator('[data-invited="ZZT"]').innerText())); }

console.log('\nsomeone who asked for staff access');
const S = await ctx(); await login(S.p, 'staff');
{ const p = S.p; const t = await text(p);
  chk('they are a public user until an admin says otherwise, and are told so', /Staff access is given by an admin/.test(t) && !/\nAdmin\n/.test(t), t.slice(0, 300));
  chk('their sidebar has no admin section at all', await p.locator('aside nav[aria-label="Portal"] a[data-group="admin"]').count() === 0 && await p.locator('aside nav[aria-label="Portal"] a').count() === 2);
  chk('not invited: no case study in their sidebar, and none on the page if they type its address', !/case study|My tickets/i.test(await p.locator('aside nav[aria-label="Portal"]').innerText()) && await (async () => { await p.goto(BASE + '#/case-studies'); await sleep(1500); return /You have no case study/.test(await text(p)) && !/Test study/.test(await text(p)); })());
  await p.goto(BASE + '#/admin/case-studies'); await sleep(1200); chk('the admin area is closed to them', !/#\/admin/.test(p.url()), p.url());
  await p.goto(BASE + '#/admin/booth'); await sleep(1200); chk('so are the booth controls', !/#\/admin/.test(p.url()), p.url()); }
{ const p = A.p; await p.goto(BASE + '#/admin/members'); await p.waitForSelector('[data-member="staff@fx-test.invalid"]');
  const row = p.locator('[data-member="staff@fx-test.invalid"]');
  chk('the admin sees the request and what they said', /asks for staff access/i.test(await row.innerText()) && /Medical affairs/.test(await row.innerText()));
  await row.locator('select').first().selectOption('staff'); await row.locator('label:has-text("Case studies")').click(); await row.locator('button:has-text("Save")').click(); await sleep(1500);
  chk('the admin makes them staff with the Case studies area', /staff/i.test(await p.locator('[data-member="staff@fx-test.invalid"]').innerText()) && !/asks for staff/i.test(await p.locator('[data-member="staff@fx-test.invalid"]').innerText())); }

console.log('\na patient joins');
const P = await ctx(); await login(P.p, 'patient'); let ticket = '';
{ const p = P.p; await p.goto(BASE + '#/case-studies'); await p.waitForSelector('text=Test study, not a real one'); await p.click('a:has-text("Join this case study")'); await p.waitForSelector('#j-year');
  chk('name and phone come from the account', await p.inputValue('#j-name') === 'Temp Patient' && await p.inputValue('#j-phone') === '0100000003');
  const notice = await p.locator('[data-testid="notice"]').innerText();
  chk('the notice names who is responsible, with no blanks left', notice.includes(WHO) && !/\{name\}|\{address\}|\{contact\}/.test(notice));
  await p.fill('#j-year', '1992'); await p.selectOption('#j-gender', 'female'); await p.selectOption('#j-state', 'Selangor'); await p.selectOption('#j-skin', 'dry'); await p.selectOption('#j-preg', 'no');
  await p.click('label:has-text("Dryness")'); await p.click('label:has-text("Eczema")'); await p.fill('#j-note', 'Flares in air conditioning'); await p.fill('#j-all', '=cmd|calc');
  await p.fill('#j-sign', 'Someone Else');
  chk('a signature that is not the name is refused on the page', /must match your full name/.test(await text(p)));
  await p.fill('#j-sign', 'temp patient'); await p.click('button:has-text("Agree and join")'); await sleep(800);
  chk('the form will not send without the three required ticks', !(await p.locator('[data-testid="ticket"]').count()));
  for (const s of ['I have read and understood', 'explicit consent', 'photographs of the skin area being taken']) await p.locator('label', { hasText: s }).locator('input').check();
  await p.click('button:has-text("Agree and join")'); await p.waitForSelector('[data-testid="ticket"]', { timeout: 20000 });
  ticket = await p.locator('[data-testid="ticket"]').innerText();
  chk('the patient gets a ticket in the series', /^ZZT-\d\d-0001$/.test(ticket), ticket);
  await p.screenshot({ path: OUT + '/ticket.png' });
  await p.goto(BASE + '#/my'); await p.waitForSelector('text=' + ticket); chk('My tickets shows it as Received', /Received/i.test(await text(p)));
  { const up = p.locator('[data-uploads]'); await up.locator('select').selectOption('before'); await up.locator('input[type="file"]').setInputFiles({ name: 'cheek.png', mimeType: 'image/png', buffer: PNG });
    await up.locator('input[maxlength="300"]').fill('Left cheek, day 0'); await up.locator('button[type="submit"], form button').last().click();
    await up.locator('[data-upload="before"] img').waitFor({ timeout: 30000 }); await sleep(1500);
    const ok = await up.locator('[data-upload="before"] img').evaluate(i => i.complete && i.naturalWidth > 0);
    chk('the patient adds a Before photograph and sees it', ok && /Left cheek, day 0/.test(await up.innerText()));
    const src = await up.locator('[data-upload="before"] img').getAttribute('src');
    chk('the photograph is served by a short-lived signed link, not a public address', /\/object\/sign\/fx-case\//.test(src) && /token=/.test(src), src && src.slice(0, 90));
    const pub = await p.evaluate(async u => (await fetch(u.replace('/object/sign/', '/object/public/').split('?')[0])).status, src);
    chk('the same file has no public address', pub >= 400, pub);
    await up.locator('select').selectOption('result'); await up.locator('textarea').fill('Less tightness after one week.'); await up.locator('form button').last().click();
    await up.locator('[data-upload="result"]').waitFor({ timeout: 20000 });
    chk('a written result with no file is kept too', /Less tightness after one week\./.test(await up.innerText()));
    await p.screenshot({ path: OUT + '/my-uploads.png', fullPage: true }); }
  await p.click('button:has-text("BM")'); await sleep(400); chk('the same page in Bahasa Malaysia', /Tiket saya/.test(await text(p)) && /Diterima/i.test(await text(p))); await p.click('button:has-text("EN")');
  await p.goto(BASE + '#/case-studies'); await sleep(1500); chk('the study now shows the ticket in place of Join', new RegExp('You have joined: ?' + ticket).test((await text(p)).replace(/\n/g, ' ')), (await text(p)).slice(0, 400)); }

console.log('\nstaff with the Case studies area');
{ const p = S.p; await p.goto(BASE + '#/admin'); await p.reload(); await p.waitForSelector('[data-testid="booth-link"]', { timeout: 20000 }); await sleep(300);
  const tabs = await p.$$eval('aside nav[aria-label="Portal"] a[data-group="admin"]', a => a.map(x => x.textContent));
  chk('their sidebar has Overview, Case studies and Booth controls only', tabs.join() === 'Overview,Case studies,Booth controls', tabs);
  await p.goto(BASE + '#/admin/activity'); await sleep(1200); chk('Activity stays closed to them', !/activity/.test(p.url()), p.url());
  await p.goto(BASE + '#/admin/members'); await sleep(1200); chk('Members stays closed to them', !/members/.test(p.url()), p.url());
  await p.goto(BASE + '#/admin/case-studies'); await p.waitForSelector('text=' + ticket); await p.screenshot({ path: OUT + '/staff-list.png' });
  await p.click('tr:has-text("' + ticket + '")'); await p.waitForSelector('#pt-status');
  const d = await p.locator('[role="dialog"]').innerText();
  chk('the patient record shows what they declared and signed', /Temp Patient/.test(d) && /dryness, eczema/.test(d) && /Signed\s+temp patient/.test(d) && /show without name: no/.test(d), d.slice(0, 500));
  { const up = p.locator('[role="dialog"] [data-uploads]'); await up.locator('[data-upload="before"] img').waitFor({ timeout: 30000 }); await sleep(1200);
    chk('staff see the photograph and the result on the ticket', await up.locator('[data-upload="before"] img').evaluate(i => i.complete && i.naturalWidth > 0) && /Less tightness/.test(await up.innerText()));
    chk('staff can look but not add or remove', await up.locator('form').count() === 0 && await up.locator('button').count() === 0); }
  await p.screenshot({ path: OUT + '/patient.png' });
  await p.selectOption('#pt-status', 'accepted'); await p.fill('#pt-note', 'Call on Monday'); await p.locator('[role="dialog"] button:has-text("Save")').click(); await sleep(1500);
  chk('staff moves the ticket to accepted', /accepted/i.test(await p.locator('tr:has-text("' + ticket + '")').innerText()));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("CSV")')]); const csv = fs.readFileSync(await dl.path(), 'utf8');
  chk('the CSV has the row, and a cell that looks like a formula is written as text', csv.includes(ticket) && csv.includes('"\'=cmd|calc"'), csv.slice(0, 300)); }

console.log('\nthe patient again');
{ const p = P.p; await p.goto(BASE + '#/my'); await p.reload(); await p.waitForSelector('text=' + ticket); await sleep(800);
  const t = await text(p); chk('they see Accepted, and never the staff note', /Accepted/i.test(t) && !/Call on Monday/.test(t));
  await p.click('button:has-text("Withdraw my consent")'); await sleep(2000); chk('they can withdraw', /Withdrawn/i.test(await text(p)));
  chk('after withdrawing, nothing more can be added', await p.locator('[data-uploads] form').count() === 0);
  while (await p.locator('[data-uploads] li button').count()) { const n = await p.locator('[data-uploads] li').count(); await p.locator('[data-uploads] li button').first().click(); await p.waitForFunction(k => document.querySelectorAll('[data-uploads] li').length < k, n, { timeout: 20000 }); }
  chk('but they can still remove what they added', await p.locator('[data-uploads] li').count() === 0);
  await p.setViewportSize({ width: 360, height: 740 }); await p.goto(BASE + '#/case-studies'); await sleep(1200);
  await p.click('button[aria-label="Menu"]'); await sleep(400); chk('on a phone the sidebar opens as a drawer', await p.locator('.fixed aside nav a').count() === 4); await p.click('button[aria-label="Close menu"]');
  for (const h of ['#/', '#/my', '#/account']) { await p.goto(BASE + h); await sleep(700); const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); chk('phone 360px, ' + h + ': no sideways scroll', w <= 1, w); }
  await p.screenshot({ path: OUT + '/phone-account.png' }); }
{ const p = A.p; await p.setViewportSize({ width: 360, height: 740 });
  for (const h of ['#/admin/overview', '#/admin/case-studies', '#/admin/members', '#/admin/content', '#/admin/booth', '#/admin/activity']) { await p.goto(BASE + h); await sleep(1500); const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); chk('phone 360px, ' + h + ': no sideways scroll', w <= 1, w); }
  await p.setViewportSize({ width: 1280, height: 860 }); await p.goto(BASE + '#/admin/members'); await sleep(1500); await p.screenshot({ path: OUT + '/members.png', fullPage: true });
  await p.click('text=Log out'); await sleep(1200); chk('log out returns to the signed-out portal', await p.locator('a:has-text("Log in")').count() > 0); }
console.log('\nthe activity log, and an expired link');
{ const p = A.p; await login(p, 'admin'); await p.goto(BASE + '#/admin/activity'); await p.waitForSelector('table'); const t = await text(p);
  chk('the admin sees who did what: the access change, the join, the status moves', /Changed a member's access/.test(t) && /A patient joined/.test(t) && /Ticket status/.test(t) && /Temp Staff/.test(t), t.slice(0, 400));
  await p.screenshot({ path: OUT + '/activity.png' }); await p.goto(BASE + '#/admin/overview'); await p.waitForSelector('text=Tickets issued', { timeout: 20000 }).catch(() => {}); await sleep(300); await p.screenshot({ path: OUT + '/overview.png', fullPage: true });
  chk('the overview counts people and tickets', /Tickets issued/.test(await text(p)) && /FACERINNA staff/.test(await text(p))); }
{ const { c, p, errs } = await ctx(); await p.goto(BASE + '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'); await sleep(2500);
  chk('an expired e-mail link says so and offers a way on, instead of waiting for ever', /expired or was already used/.test(await text(p)) && await p.locator('a:has-text("Log in")').count() > 0, (await text(p)).slice(0, 200));
  chk('no page errors', errs.length === 0, errs); await c.close(); }
for (const x of [A, S, P]) chk('no page errors', x.errs.length === 0, x.errs);
await b.close(); srv.close(); console.log(bad ? '\n' + bad + ' FAILED' : '\nall passed'); process.exit(bad ? 1 : 0);
