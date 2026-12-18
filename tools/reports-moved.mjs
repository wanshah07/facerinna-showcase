#!/usr/bin/env node
/* The test reports and claims are read inside the portal now (/portal/#/reports), behind its sign-in. Their old
 * address, /facerinna-test-reports-claims/, must not serve the old page any more.
 *
 * The files in that folder are synced into this repository from another one and are never edited here. So the
 * folder is retired at PUBLISH time instead: the Pages workflow runs this after the build, and every .html under
 * the folder is replaced, in the tree about to be published, by a small page that says where the reports went
 * and sends the visitor to the portal. Anything else in the folder is taken out of the published tree.
 *
 *   node tools/reports-moved.mjs --in-place        the checkout itself (the workflow; refuses outside CI)
 *   node tools/reports-moved.mjs --to <dir>        a copy under <dir>, the checkout untouched (the test)
 *   node tools/reports-moved.mjs --check [<root>]  exit 1 unless every .html under the folder is the small page
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FOLDER = 'facerinna-test-reports-claims';
export const MARK = 'fx-reports-moved';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The small page. `up` is the way from the file back to the site root ("../" for a file directly in the folder). */
export function movedPage(up) {
  const to = up + 'portal/#/reports';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="${MARK}" content="1">
<meta http-equiv="refresh" content="4;url=${to}">
<title>The test reports have moved | FACERINNA Malaysia</title>
<style>
  html{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f4f7fb;color:#14233a}
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box}
  main{max-width:34rem;background:#fff;border:1px solid #dbe3ee;border-radius:18px;padding:28px 24px;box-shadow:0 10px 30px rgba(20,35,58,.08)}
  h1{font-size:1.35rem;line-height:1.25;margin:0 0 .6rem}
  p{line-height:1.55;margin:.5rem 0}
  .ms{color:#44546b;border-top:1px solid #dbe3ee;margin-top:1rem;padding-top:1rem}
  a.go{display:inline-block;margin-top:1rem;background:#1c5fa8;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px}
  a.go:focus-visible{outline:3px solid #14233a;outline-offset:2px}
</style>
</head>
<body>
<main>
  <h1>The test reports and claims are now inside the FACERINNA portal</h1>
  <p>This page is no longer in use. Please sign in to the portal to read the reports. A FACERINNA admin decides who may open them.</p>
  <div class="ms" lang="ms">
    <p><b>Laporan ujian dan tuntutan kini berada di dalam portal FACERINNA.</b></p>
    <p>Halaman ini tidak lagi digunakan. Sila log masuk ke portal untuk membaca laporan. Admin FACERINNA menentukan siapa yang boleh membukanya.</p>
  </div>
  <a class="go" href="${to}">Open the portal / Buka portal</a>
</main>
</body>
</html>
`;
}

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}
const upFrom = (folder, file) => '../'.repeat(path.relative(folder, path.dirname(file)).split(path.sep).filter(Boolean).length + 1);

/** Retire the folder at `folder` where it stands. Returns what was replaced and what was removed. */
export function retire(folder) {
  const replaced = [], removed = [];
  for (const f of walk(folder)) {
    if (/\.html?$/i.test(f)) { fs.writeFileSync(f, movedPage(upFrom(folder, f))); replaced.push(path.relative(folder, f)); }
    else { fs.rmSync(f); removed.push(path.relative(folder, f)); }
  }
  if (!replaced.includes('index.html')) { fs.writeFileSync(path.join(folder, 'index.html'), movedPage('../')); replaced.push('index.html'); }
  return { replaced, removed };
}

/** Every .html under the folder is the small page, and nothing else is there. Returns the list of what is wrong. */
export function check(folder) {
  const wrong = [];
  if (!fs.existsSync(path.join(folder, 'index.html'))) wrong.push('index.html is missing');
  for (const f of fs.existsSync(folder) ? walk(folder) : []) {
    const rel = path.relative(folder, f);
    if (!/\.html?$/i.test(f)) { wrong.push(rel + ' should not be published'); continue; }
    if (fs.readFileSync(f, 'utf8') !== movedPage(upFrom(folder, f))) wrong.push(rel + ' is not the "moved" page');
  }
  return wrong;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  if (a[0] === '--in-place') {
    if (!process.env.CI && !process.env.GITHUB_ACTIONS) { console.error('refused: --in-place rewrites synced files and is only for the publish workflow. Use --to <dir> to try it.'); process.exit(2); }
    const r = retire(path.join(ROOT, FOLDER));
    console.log(`retired ${FOLDER}: ${r.replaced.length} page(s) replaced, ${r.removed.length} other file(s) removed`);
  } else if (a[0] === '--to' && a[1]) {
    const dest = path.join(path.resolve(a[1]), FOLDER);
    if (path.resolve(dest) === path.join(ROOT, FOLDER)) { console.error('refused: that is the checkout itself'); process.exit(2); }
    fs.rmSync(dest, { recursive: true, force: true }); fs.cpSync(path.join(ROOT, FOLDER), dest, { recursive: true });
    const r = retire(dest);
    console.log(`wrote ${dest}: ${r.replaced.length} page(s) replaced, ${r.removed.length} other file(s) removed`);
  } else if (a[0] === '--check') {
    const wrong = check(path.join(path.resolve(a[1] || ROOT), FOLDER));
    if (wrong.length) { console.error('the old reports address is still live:\n  ' + wrong.join('\n  ')); process.exit(1); }
    console.log('the old reports address only says where the reports went');
  } else { console.error('usage: reports-moved.mjs --in-place | --to <dir> | --check [<root>]'); process.exit(2); }
}
