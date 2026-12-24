/* The old address of the test reports is retired.

   The reports are read inside the portal now, behind its sign-in. The files under
   facerinna-test-reports-claims/ are still synced into this repository from wanshah07/facerinna and are not
   edited here, so the address is retired when the site is published: tools/reports-moved.mjs replaces every
   page under the folder, in the published tree, with a small page that sends the visitor to the portal.

   This checks that page and that nothing else is left to publish, that the workflows do run the step, and that
   nothing on the site still sends anybody to the old address.

   It replaces vault-code.test.mjs, which drove the old page's "sign in with a code" gate in a browser: that
   gate is no longer published, so there is nothing left for it to protect here.

   The two benchmark addresses are checked here too. Those pages are for FACERINNA staff and admins only and are
   shown inside the portal from its database; in this repository each folder holds nothing but a small notice.

   --no-browser skips the two checks that need Chromium (the workflow has none installed). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from './paths.mjs';
import { FOLDER, MARK, STAFF_FOLDERS, STAFF_MARK, check, movedPage, retire, staffPage } from './reports-moved.mjs';

let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SCRIPT = path.join(ROOT, 'tools/reports-moved.mjs');
const run = (args, env) => { try { return { code: 0, out: execFileSync('node', [SCRIPT, ...args], { env: env || process.env, encoding: 'utf8', stdio: 'pipe' }) }; } catch (e) { return { code: e.status, out: String(e.stderr || '') + String(e.stdout || '') }; } };

console.log('\nwhat is published at the old address');
const before = Object.fromEntries(fs.readdirSync(path.join(ROOT, FOLDER)).map(f => [f, fs.statSync(path.join(ROOT, FOLDER, f)).size]));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fx-moved-'));
const made = run(['--to', tmp]);
const out = path.join(tmp, FOLDER);
const pages = fs.readdirSync(out);
chk('the step runs', made.code === 0, made.out);
chk('every page that was there is still an address that answers', Object.keys(before).filter(f => /\.html$/.test(f)).every(f => pages.includes(f)) && pages.includes('index.html'), pages);
chk('each is the small "moved" page and nothing else is left to publish', check(out).length === 0 && pages.every(f => fs.statSync(path.join(out, f)).size < 4000), check(out));
const page = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
chk('it sends the visitor to the reports in the portal', /<meta http-equiv="refresh" content="\d+;url=\.\.\/portal\/#\/reports">/.test(page) && /<a class="go" href="\.\.\/portal\/#\/reports">/.test(page));
chk('it says so in English and in Bahasa Malaysia', /now inside the FACERINNA portal/.test(page) && /kini berada di dalam portal FACERINNA/.test(page));
chk('it asks search engines not to keep it', /<meta name="robots" content="noindex, nofollow">/.test(page) && page.includes(MARK));
chk('it carries nothing of the old page: no script, no script address, no workbook, no row', !/<script/i.test(page) && !/script\.google\.com|docs\.google\.com|drive\.google\.com|macros\/s\//.test(page) && !/vault|token|reportNo|claims[A-Z]/.test(page.replace(MARK, '')));
chk('no em dash in what the visitor reads', !/\u2014/.test(page));
chk('a page deeper in the folder would find its way back too', /url=\.\.\/\.\.\/portal\/#\/reports/.test(movedPage('../../')));
const after = Object.fromEntries(fs.readdirSync(path.join(ROOT, FOLDER)).map(f => [f, fs.statSync(path.join(ROOT, FOLDER, f)).size]));
chk('the synced files in the repository are left exactly as they were', JSON.stringify(before) === JSON.stringify(after) && check(path.join(ROOT, FOLDER)).length > 0);
const env = { ...process.env }; delete env.CI; delete env.GITHUB_ACTIONS;
chk('outside the workflow it refuses to rewrite the checkout', run(['--in-place'], env).code === 2 && JSON.stringify(before) === JSON.stringify(Object.fromEntries(fs.readdirSync(path.join(ROOT, FOLDER)).map(f => [f, fs.statSync(path.join(ROOT, FOLDER, f)).size]))));
chk('--check fails on the old page and passes on the retired one', run(['--check']).code === 1 && run(['--check', tmp]).code === 0);

console.log('\nthe two addresses that are for staff only now');
for (const f of STAFF_FOLDERS) {
  const dir = path.join(ROOT, f), files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  chk(f + ': the repository holds only the notice, exactly as the tool writes it', JSON.stringify(files) === '["index.html"]' && read(f + '/index.html') === staffPage('../') && check(dir, staffPage).length === 0, files);
  chk(f + ': and that is what is published', fs.existsSync(path.join(tmp, f, 'index.html')) && fs.readFileSync(path.join(tmp, f, 'index.html'), 'utf8') === staffPage('../') && fs.readdirSync(path.join(tmp, f)).length === 1);
}
const notice = staffPage('../');
chk('the notice says the page moved into the portal and is for FACERINNA staff, in English and in Bahasa Malaysia', /This page has moved into the FACERINNA portal/.test(notice) && /It is for FACERINNA staff\./.test(notice) && /telah dipindahkan ke dalam portal FACERINNA/.test(notice) && /Ia untuk staf FACERINNA\./.test(notice));
chk('it links to the reports in the portal and sends nobody there by itself', /<a class="go" href="\.\.\/portal\/#\/reports">/.test(notice) && !/http-equiv="refresh"/.test(notice));
chk('it asks search engines not to keep it', /<meta name="robots" content="noindex, nofollow">/.test(notice) && notice.includes(STAFF_MARK));
chk('it is small and carries no script and nothing of the page that was there', notice.length < 4000 && !/<script/i.test(notice) && !/benchmark|brand|competitor/i.test(notice) && !/\u2014/.test(notice));
{ /* should the other repository copy a page back into the folder, the published tree still holds only the notice */
  const back = fs.mkdtempSync(path.join(os.tmpdir(), 'fx-back-')), dir = path.join(back, STAFF_FOLDERS[0]);
  fs.mkdirSync(path.join(dir, 'deep'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>stub</title><script>var STUB_PAGE = 1;</script>');
  fs.writeFileSync(path.join(dir, 'deep', 'again.html'), '<p>stub</p>'); fs.writeFileSync(path.join(dir, 'data.json'), '{}');
  const live = check(dir, staffPage);
  const r = retire(dir, staffPage);
  chk('a page copied back into a staff-only folder is caught by the check, and the publish step turns it back into the notice', live.length === 3 && check(dir, staffPage).length === 0 && r.removed.length === 1 && !/STUB_PAGE/.test(fs.readFileSync(path.join(dir, 'index.html'), 'utf8')) && /href="\.\.\/\.\.\/portal\/#\/reports"/.test(fs.readFileSync(path.join(dir, 'deep', 'again.html'), 'utf8')), { live, r });
  fs.rmSync(back, { recursive: true, force: true });
}
{
  const GONE = /facerinna-efficacy-benchmark|facerinna-benchmark-anon/;
  const here = ['app/home/page.html', 'privacy.html', 'terms.html', 'cookies.html', 'sw.js', 'events/index.html', 'admin.html', 'manifest.webmanifest', 'sitemap.xml', 'robots.txt'].filter(f => fs.existsSync(path.join(ROOT, f)) && GONE.test(read(f)));
  chk('the offline list and the site\'s own pages do not name either address', here.length === 0, here);
  const srcs = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(tsx?|css|html)$/.test(e.name) && GONE.test(fs.readFileSync(p, 'utf8'))) srcs.push(path.relative(ROOT, p)); } })(path.join(ROOT, 'app/src'));
  chk('the portal and the main page sources do not link to either address', srcs.length === 0, srcs);
  if (fs.existsSync(path.join(ROOT, 'portal/assets'))) chk('the built portal does not link to either address', !fs.readdirSync(path.join(ROOT, 'portal/assets')).some(f => /\.(js|css)$/.test(f) && GONE.test(read('portal/assets/' + f))));
}

console.log('\nthe workflows');
const pagesYml = read('.github/workflows/pages.yml'), verifyYml = read('.github/workflows/verify.yml');
const at = s => pagesYml.indexOf(s);
chk('the publish workflow retires the address after the build and before the upload, then checks it', at('node tools/reports-moved.mjs --in-place') > at('npm run build') && at('node tools/reports-moved.mjs --check') > at('node tools/reports-moved.mjs --in-place') && at('upload-pages-artifact') > at('node tools/reports-moved.mjs --check'));
chk('the publish workflow waits for the upload to be listed before it publishes, and tries once more if that fails', at('Wait until GitHub lists the upload') > at('uses: actions/upload-pages-artifact') && at('id: deployment') > at('Wait until GitHub lists the upload') && at('id: again') > at('id: deployment') && /actions: read/.test(pagesYml) && pagesYml.split('continue-on-error').length === 2);
chk('the verify workflow tries the same step on every pull request', /reports-moved\.mjs --to/.test(verifyYml) && /reports-moved\.mjs --check/.test(verifyYml) && /reports-moved\.test\.mjs/.test(verifyYml));

console.log('\nnothing still sends people to the old address');
const OLD = /facerinna-test-reports-claims/;
for (const f of ['app/home/page.html', 'privacy.html', 'terms.html', 'cookies.html', 'sw.js', 'events/index.html', 'admin.html', 'manifest.webmanifest', 'sitemap.xml', 'robots.txt'].filter(f => fs.existsSync(path.join(ROOT, f))))
  chk(f + ' has no link to it', !OLD.test(read(f)));
const src = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(tsx?|css|html)$/.test(e.name)) src.push(p); } })(path.join(ROOT, 'app/src'));
chk('the portal and the main page sources have no link to it', src.filter(f => OLD.test(fs.readFileSync(f, 'utf8'))).length === 0, src.filter(f => OLD.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(ROOT, f)));
chk('the privacy page points at the reports in the portal instead', /href="portal\/#\/reports"/.test(read('privacy.html')));
/* the main page no longer sends its visitors to the reports: who may read them finds them in the portal's own menu */
const foot = read('app/home/page.html').split('class="footer-grid"')[1]?.split('id="subscribe"')[0] ?? ''; chk('the main page\'s footer has no Evidence column and no way to the reports; the events are under Explore', !/Evidence<\/h4>|#\/reports/.test(foot) && /<h4>Explore<\/h4>[\s\S]*href="events\/"[\s\S]*<h4>Reach us/.test(foot));
const gs = read('tools/vault-access.gs');
chk('the reports script mails people to the portal, not the old page', /var PORTAL_REPORTS_URL = 'https:\/\/my\.facerinna\.com\/portal\/#\/reports';/.test(gs) && !/https:\/\/my\.facerinna\.com\/facerinna-test-reports-claims/.test(gs));
if (fs.existsSync(path.join(ROOT, 'index.html'))) chk('the built main page has no link to it', !OLD.test(read('index.html')));
if (fs.existsSync(path.join(ROOT, 'portal/assets'))) chk('the built portal has no link to it', !fs.readdirSync(path.join(ROOT, 'portal/assets')).some(f => /\.(js|css)$/.test(f) && OLD.test(read('portal/assets/' + f))));

if (!process.argv.includes('--no-browser')) {
  console.log('\nin a browser');
  const { chromium } = (await import('playwright')).default;
  const b = await chromium.launch();
  for (const [name, w, h] of [['phone', 390, 844], ['desk', 1440, 900]]) {
    const c = await b.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message)); const asked = [];
    await p.route('**/*', r => { const u = r.request().url(); if (u.startsWith('file://')) return r.continue(); asked.push(u); return r.abort(); });
    await p.goto('file://' + path.join(out, 'embed.html'), { waitUntil: 'load' });
    const m = await p.evaluate(() => ({ h1: document.querySelector('h1').textContent, over: document.documentElement.scrollWidth - innerWidth, go: document.querySelector('a.go').getBoundingClientRect().height, href: document.querySelector('a.go').href }));
    chk(`${name}: the page reads, fits, and its button goes to the portal`, /inside the FACERINNA portal/.test(m.h1) && m.over <= 0 && m.go >= 44 && /\/portal\/#\/reports$/.test(m.href) && errs.length === 0, m);
    chk(`${name}: it asks nothing of any server`, asked.length === 0, asked);
    for (const f of STAFF_FOLDERS) {
      await p.goto('file://' + path.join(ROOT, f, 'index.html'), { waitUntil: 'load' });
      const s = await p.evaluate(() => ({ h1: document.querySelector('h1').textContent, body: document.body.innerText, over: document.documentElement.scrollWidth - innerWidth, go: document.querySelector('a.go').getBoundingClientRect().height, href: document.querySelector('a.go').href, scripts: document.scripts.length, frames: document.querySelectorAll('iframe').length }));
      chk(`${name}: /${f}/ shows the notice, fits, and its button goes to the portal`, /moved into the FACERINNA portal/.test(s.h1) && /for FACERINNA staff/.test(s.body) && s.over <= 0 && s.go >= 44 && /\/portal\/#\/reports$/.test(s.href) && s.scripts === 0 && s.frames === 0 && errs.length === 0 && asked.length === 0, s);
    }
    await c.close();
  }
  await b.close();
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `\n${bad} failed` : '\nall passed');
process.exit(bad ? 1 : 0);
