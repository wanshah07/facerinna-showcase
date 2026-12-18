/* The old address of the test reports is retired.

   The reports are read inside the portal now, behind its sign-in. The files under
   facerinna-test-reports-claims/ are still synced into this repository from wanshah07/facerinna and are not
   edited here, so the address is retired when the site is published: tools/reports-moved.mjs replaces every
   page under the folder, in the published tree, with a small page that sends the visitor to the portal.

   This checks that page and that nothing else is left to publish, that the workflows do run the step, and that
   nothing on the site still sends anybody to the old address.

   It replaces vault-code.test.mjs, which drove the old page's "sign in with a code" gate in a browser: that
   gate is no longer published, so there is nothing left for it to protect here.

   --no-browser skips the two checks that need Chromium (the workflow has none installed). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from './paths.mjs';
import { FOLDER, MARK, check, movedPage } from './reports-moved.mjs';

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

console.log('\nthe workflows');
const pagesYml = read('.github/workflows/pages.yml'), verifyYml = read('.github/workflows/verify.yml');
const at = s => pagesYml.indexOf(s);
chk('the publish workflow retires the address after the build and before the upload, then checks it', at('node tools/reports-moved.mjs --in-place') > at('npm run build') && at('node tools/reports-moved.mjs --check') > at('node tools/reports-moved.mjs --in-place') && at('upload-pages-artifact') > at('node tools/reports-moved.mjs --check'));
chk('the verify workflow tries the same step on every pull request', /reports-moved\.mjs --to/.test(verifyYml) && /reports-moved\.mjs --check/.test(verifyYml) && /reports-moved\.test\.mjs/.test(verifyYml));

console.log('\nnothing still sends people to the old address');
const OLD = /facerinna-test-reports-claims/;
for (const f of ['app/home/page.html', 'privacy.html', 'terms.html', 'cookies.html', 'sw.js', 'events/index.html', 'admin.html', 'manifest.webmanifest', 'sitemap.xml', 'robots.txt'].filter(f => fs.existsSync(path.join(ROOT, f))))
  chk(f + ' has no link to it', !OLD.test(read(f)));
const src = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(tsx?|css|html)$/.test(e.name)) src.push(p); } })(path.join(ROOT, 'app/src'));
chk('the portal and the main page sources have no link to it', src.filter(f => OLD.test(fs.readFileSync(f, 'utf8'))).length === 0, src.filter(f => OLD.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(ROOT, f)));
chk('the main page and privacy page point at the reports in the portal instead', /href="portal\/#\/reports"/.test(read('app/home/page.html')) && /href="portal\/#\/reports"/.test(read('privacy.html')));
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
    await c.close();
  }
  await b.close();
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `\n${bad} failed` : '\nall passed');
process.exit(bad ? 1 : 0);
