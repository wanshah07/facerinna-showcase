/* Dependency audit that fails only where it should.

   For the root and for app/ it asks npm what is known against the dependencies the SITE ships (the production ones;
   the test tools and the build tools are listed in a separate report line and never fail anything), and fails when
   a high or critical advisory is found that is not accepted in tools/audit-accepted.json. An acceptance names the
   advisory, says why it is safe enough to live with today, and has a date to look at it again; past that date it stops
   counting and the check fails until someone decides again. Moderate and low findings are reported, never failed.

     node tools/audit-gate.mjs            both folders, as the workflow runs it
     node tools/audit-gate.mjs app        one folder
   npm reads package-lock.json, so no install is needed first; it does need to reach the npm registry. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './paths.mjs';

const HIGH = new Set(['high', 'critical']);
const ghsa = url => (/\/(GHSA-[a-z0-9-]+)$/i.exec(String(url || '')) || [])[1]?.toLowerCase() || '';

/** Every advisory (not the packages that merely depend on a vulnerable one) in an `npm audit --json` answer. */
export function advisories(audit) {
  const out = new Map();
  for (const v of Object.values(audit?.vulnerabilities || {})) for (const via of v.via || []) {
    if (!via || typeof via !== 'object') continue;
    const id = ghsa(via.url) || String(via.source || via.title || '');
    if (id && !out.has(id)) out.set(id, { id, package: via.name || v.name, severity: via.severity, title: via.title || '', url: via.url || '' });
  }
  return [...out.values()];
}

/** What a production audit means: `fails` (high or critical, not accepted, or accepted but past its date), `accepted`, `rest` (lower severities). */
export function judge(audit, accepted, dir, today = new Date().toISOString().slice(0, 10)) {
  const mine = new Map((accepted || []).filter(a => (a.dir || '.') === dir).map(a => [String(a.advisory).toLowerCase(), a]));
  const all = advisories(audit), seen = new Set();
  const fails = [], ok = [], rest = [];
  for (const a of all) {
    if (!HIGH.has(a.severity)) { rest.push(a); continue; }
    const acc = mine.get(a.id); if (acc) seen.add(a.id);
    if (!acc) fails.push({ ...a, why: 'not accepted' });
    else if (!acc.review_by || acc.review_by < today) fails.push({ ...a, why: `accepted until ${acc.review_by || 'no date'}, which has passed: decide again` });
    else ok.push({ ...a, reason: acc.reason, review_by: acc.review_by });
  }
  const stale = [...mine.keys()].filter(k => !seen.has(k));
  return { fails, accepted: ok, rest, stale };
}

function runAudit(dir, prodOnly) {
  const args = ['audit', '--json', ...(prodOnly ? ['--omit=dev'] : [])];
  let text;
  try { text = execFileSync('npm', args, { cwd: path.join(ROOT, dir), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 }); }
  catch (e) { text = e.stdout || ''; }   // npm exits 1 when it finds anything: the answer is still on stdout
  let j; try { j = JSON.parse(text); } catch { throw new Error(`npm audit gave no JSON for ${dir}`); }
  if (j.error) throw new Error(`npm audit could not run for ${dir}: ${j.error.summary || j.error.code || 'unknown'}`);
  return j;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const dirs = process.argv.slice(2).length ? process.argv.slice(2) : ['.', 'app'];
  const file = JSON.parse(fs.readFileSync(ROOT + 'tools/audit-accepted.json', 'utf8'));
  const out = []; let bad = 0;
  for (const dir of dirs) {
    let prod, full;
    try { prod = runAudit(dir, true); full = runAudit(dir, false); }
    catch (e) { console.log(`::error title=Dependency audit could not run::${e.message}`); console.log(`  ERROR  ${dir}: ${e.message}`); out.push(`- **${dir}: ${e.message}**`); bad++; continue; }
    const r = judge(prod, file.accepted, dir);
    const devOnly = advisories(full).filter(a => !advisories(prod).some(p => p.id === a.id));
    const name = dir === '.' ? 'root' : dir;
    console.log(`\n${name}: ${advisories(prod).length} advisor${advisories(prod).length === 1 ? 'y' : 'ies'} in production dependencies (${r.fails.length} to fix, ${r.accepted.length} accepted, ${r.rest.length} moderate or low); ${devOnly.length} more in development tools only`);
    for (const a of r.accepted) { console.log(`  accepted  ${a.severity} ${a.package}: ${a.title} [${a.id}] until ${a.review_by}`); out.push(`- ${name}: accepted ${a.severity} ${a.package} (${a.id}) until ${a.review_by}: ${a.reason}`); }
    for (const a of r.rest) console.log(`  report    ${a.severity} ${a.package}: ${a.title}`);
    for (const a of devOnly) console.log(`  dev only  ${a.severity} ${a.package}: ${a.title}`);
    for (const k of r.stale) { console.log(`  note      ${k} is accepted in tools/audit-accepted.json but no longer found: remove it`); out.push(`- ${name}: ${k} no longer found, remove it from tools/audit-accepted.json`); }
    for (const a of r.fails) { bad++; console.log(`  FAIL      ${a.severity} ${a.package}: ${a.title} [${a.id}] (${a.why}) ${a.url}`); console.log(`::error title=Vulnerable dependency (${name})::${a.severity} ${a.package}: ${a.title} (${a.id}), ${a.why}`); out.push(`- **${name}: ${a.severity} ${a.package}: ${a.title} (${a.id}), ${a.why}**`); }
  }
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Dependency audit\n\n${out.length ? out.join('\n') : 'Nothing found in production dependencies.'}\n`);
  console.log(bad ? `\n${bad} problem${bad === 1 ? '' : 's'}` : '\nno high or critical advisory that is not accepted');
  process.exit(bad ? 1 : 0);
}
