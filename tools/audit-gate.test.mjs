/* How tools/audit-gate.mjs decides, on made-up `npm audit --json` answers (no network, no npm).
     node tools/audit-gate.test.mjs */
import { advisories, judge } from './audit-gate.mjs';
let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };

const adv = (id, severity, name = 'pkg-a') => ({ source: Number(id.replace(/\D/g, '').slice(0, 6) || 1), name, severity, title: 'Test advisory ' + id, url: 'https://github.com/advisories/' + id, range: '<9' });
const audit = (...vias) => ({ vulnerabilities: { 'pkg-a': { name: 'pkg-a', via: vias }, 'pkg-b': { name: 'pkg-b', via: ['pkg-a'] } } });

console.log('reading the answer');
{
  const a = advisories(audit(adv('GHSA-aaaa-1111-aaaa', 'high'), adv('GHSA-bbbb-2222-bbbb', 'low')));
  chk('advisories are listed once each; a package that only depends on a vulnerable one is not an advisory', a.length === 2 && a[0].id === 'ghsa-aaaa-1111-aaaa', a);
  chk('an empty or odd answer is no advisory', advisories({}).length === 0 && advisories(null).length === 0 && advisories({ vulnerabilities: { x: { via: [null, 'y'] } } }).length === 0);
}

console.log('\nwhat fails');
{
  const A = audit(adv('GHSA-aaaa-1111-aaaa', 'high'), adv('GHSA-bbbb-2222-bbbb', 'critical', 'pkg-c'), adv('GHSA-cccc-3333-cccc', 'moderate'), adv('GHSA-dddd-4444-dddd', 'low'));
  let r = judge(A, [], 'app', '2026-12-20');
  chk('high and critical fail when nothing is accepted', r.fails.length === 2 && r.fails.every(f => f.why === 'not accepted'), r.fails);
  chk('moderate and low are reported and never fail', r.rest.length === 2);
  const acc = [{ dir: 'app', advisory: 'GHSA-AAAA-1111-AAAA', review_by: '2027-03-31', reason: 'test' }];
  r = judge(A, acc, 'app', '2026-12-20');
  chk('an accepted advisory (any letter case) passes, the other still fails', r.fails.length === 1 && r.fails[0].id === 'ghsa-bbbb-2222-bbbb' && r.accepted.length === 1 && r.accepted[0].review_by === '2027-03-31', r);
  chk('an acceptance is for one folder: the same advisory in another folder still fails', judge(A, acc, '.', '2026-12-20').fails.length === 2);
  r = judge(A, acc, 'app', '2027-04-01');
  chk('an acceptance past its date counts no more, and says why', r.fails.length === 2 && r.fails.some(f => /has passed/.test(f.why)), r.fails);
  chk('an acceptance with no date never counts', judge(A, [{ dir: 'app', advisory: 'GHSA-aaaa-1111-aaaa' }], 'app', '2026-12-20').fails.length === 2);
  r = judge(audit(adv('GHSA-cccc-3333-cccc', 'moderate')), acc, 'app', '2026-12-20');
  chk('an acceptance whose advisory is gone is named as stale, nothing fails', r.fails.length === 0 && r.stale.join() === 'ghsa-aaaa-1111-aaaa', r);
  chk('nothing found, nothing fails', judge({ vulnerabilities: {} }, acc, 'app').fails.length === 0);
}

console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
