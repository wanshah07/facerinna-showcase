/* Accessibility check with axe-core, through the Playwright already in the repository.

   Pages: the main page, the portal's sign-in and the privacy notice, each at phone width and desk width. Only serious and
   critical findings count. A finding is "new" when its page, width and rule are not in tools/a11y-baseline.json, or
   when it touches more elements than the baseline recorded: only new findings fail the run. Everything in the baseline
   is a known problem that should be fixed; fixing one means deleting its line (this script says which lines can go).

   Nothing leaves the machine: the site is served from the built tree on a local port, every other address is refused,
   and the portal's database calls are answered with empty lists. Needs the build first (cd app && npm run build).

     node tools/a11y-axe.mjs            check against the baseline (exit 1 on a new serious or critical finding)
     node tools/a11y-axe.mjs --update   write what is found now as the baseline (review the diff: this accepts problems)
     node tools/a11y-axe.mjs --list     print every finding with a few selectors, check nothing */
import pkg from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT } from './paths.mjs';
const { chromium } = pkg;
const PORT = Number(process.env.TEST_PORT) || 8362, BASE = 'http://127.0.0.1:' + PORT;
const BASELINE = ROOT + 'tools/a11y-baseline.json';
const MODE = process.argv.includes('--update') ? 'update' : process.argv.includes('--list') ? 'list' : 'check';
const PAGES = [['main page', '/'], ['portal sign-in', '/portal/'], ['privacy notice', '/privacy.html'], ['product page', '/products/niacinamide-brightening-serum-sunscreen-spf50-pa/'], ['product list', '/ms/']];
const WIDTHS = [['phone', { width: 375, height: 812 }, true], ['desk', { width: 1280, height: 800 }, false]];
const SETTLE_MS = Number(process.env.A11Y_SETTLE_MS) || 2500;

if (!fs.existsSync(ROOT + 'portal/index.html') || !fs.existsSync(ROOT + 'index.html')) { console.log('build first: cd app && npm run build'); process.exit(1); }
const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((req, res) => {
  let f = decodeURIComponent(new URL(req.url, BASE).pathname); if (f.endsWith('/')) f += 'index.html';
  const fp = path.join(ROOT, f);
  if (f === '/sw.js' || !fp.startsWith(ROOT) || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(fs.readFileSync(fp));
});
await new Promise(r => srv.listen(PORT, '127.0.0.1', r));

const b = await chromium.launch();
/** One page at one width: the serious and critical findings, one entry per rule. */
async function scan(url, vp, mobile) {
  /* the portal runs no script but its own (app/vite.config.ts), the checker's included: the browser is told to let it in, here only */
  const c = await b.newContext({ bypassCSP: true, viewport: vp, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce', locale: 'en-GB' });
  /* the order matters: the newest route is asked first. Anything but this machine is refused; the portal's database and
     sign-in calls get an empty answer, so the sign-in page draws without a project behind it. */
  await c.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await c.route(/^https:\/\/[a-z0-9]+\.supabase\.co\//, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }, body: r.request().method() === 'OPTIONS' ? '' : '[]' }));
  const p = await c.newPage();
  await p.goto(BASE + url, { waitUntil: 'load' });
  await p.waitForTimeout(SETTLE_MS);
  await p.addScriptTag({ path: axePath });
  const res = await p.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ['violations'] });
    return r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')
      .map(v => ({ rule: v.id, impact: v.impact, help: v.help, count: v.nodes.length, targets: v.nodes.slice(0, 3).map(n => n.target.join(' ')),
      why: [...v.nodes[0].any, ...v.nodes[0].all, ...v.nodes[0].none].map(x => x.message).filter(Boolean)[0] || '' }));
  });
  await c.close();
  return res;
}

const found = {};   // key -> { count, impact, help, targets }
for (const [name, url] of PAGES) for (const [wname, vp, mobile] of WIDTHS) {
  const rows = await scan(url, vp, mobile);
  for (const r of rows) found[`${name} | ${wname} | ${r.rule}`] = { count: r.count, impact: r.impact, help: r.help, targets: r.targets, why: r.why };
  console.log(`  scanned  ${name}, ${wname}: ${rows.length} serious or critical rule${rows.length === 1 ? '' : 's'}`);
}
await b.close(); srv.close();

const keys = Object.keys(found).sort();
if (MODE === 'list') {
  for (const k of keys) console.log(`\n${k}\n  ${found[k].impact}, ${found[k].count} element${found[k].count === 1 ? '' : 's'}: ${found[k].help}\n  e.g. ${found[k].targets.join('  |  ')}\n  why: ${found[k].why}`);
  process.exit(0);
}
if (MODE === 'update') {
  const known = Object.fromEntries(keys.map(k => [k, { impact: found[k].impact, count: found[k].count, help: found[k].help, why: found[k].why, examples: found[k].targets }]));
  fs.writeFileSync(BASELINE, JSON.stringify({
    _comment: 'Known serious or critical accessibility findings (axe-core), found when this check was added. Each one is a problem that should be fixed, not an approval: delete its entry when it is fixed. A rule that is not listed here, or that touches more elements than listed, fails tools/a11y-axe.mjs. Written by: node tools/a11y-axe.mjs --update',
    known }, null, 2) + '\n');
  console.log(`\nbaseline written: ${keys.length} known finding${keys.length === 1 ? '' : 's'} in tools/a11y-baseline.json`);
  process.exit(0);
}

const base = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, 'utf8')).known || {} : {};
const fresh = keys.filter(k => !base[k] || found[k].count > base[k].count);
const gone = Object.keys(base).filter(k => !found[k] || found[k].count < base[k].count);
const summary = [];
console.log(`\n${keys.length} serious or critical rule hit${keys.length === 1 ? '' : 's'} now; ${keys.length - fresh.length} already in the baseline.`);
for (const k of gone) {
  const line = !found[k] ? `fixed: ${k} (remove it from tools/a11y-baseline.json)` : `fewer than before: ${k}, ${found[k].count} now, ${base[k].count} in the baseline (lower it)`;
  console.log('  note   ' + line); summary.push('- ' + line);
}
for (const k of fresh) {
  const was = base[k] ? ` (the baseline allows ${base[k].count})` : '';
  const line = `NEW ${found[k].impact}: ${k}, ${found[k].count} element${found[k].count === 1 ? '' : 's'}${was}: ${found[k].help}. e.g. ${found[k].targets.join('  |  ')}`;
  console.log('  FAIL   ' + line); summary.push('- **' + line + '**');
  if (process.env.GITHUB_ACTIONS) console.log(`::error title=New accessibility finding::${k}: ${found[k].help}`);
}
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Accessibility (axe-core)\n\n${keys.length} serious or critical rule hits, ${keys.length - fresh.length} in the baseline, ${fresh.length} new.\n\n${summary.join('\n')}\n`);
console.log(fresh.length ? `\n${fresh.length} NEW finding${fresh.length === 1 ? '' : 's'}: fix them (or, knowingly, accept them with --update).` : '\nno new serious or critical finding');
process.exit(fresh.length ? 1 : 0);
