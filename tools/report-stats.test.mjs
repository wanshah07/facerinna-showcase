// The statistics and the sentences of a study report (app/src/lib/stats.ts, reportFigures.ts) against values worked out with
// SciPy 1.17 (ttest_rel, an exact enumeration of the signed-rank test, binomtest). Made-up figures only.
//   node tools/report-stats.test.mjs      needs app/node_modules (esbuild)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const app = path.join(path.dirname(fileURLToPath(import.meta.url)), '../app'); const { build } = createRequire(path.join(app, 'package.json'))('esbuild');
const out = await build({ stdin: { contents: "export * from './src/lib/stats'; export * from './src/lib/reportFigures'; export { INSTRUMENTS, formAt } from './src/lib/instruments'; export { REPORT_SETS } from './src/lib/reportForms';", resolveDir: app }, bundle: true, format: 'esm', platform: 'node', write: false, define: { 'import.meta.env': '{}' } });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fx-stats-')), file = path.join(dir, 'm.mjs'); fs.writeFileSync(file, out.outputFiles[0].text); const m = await import(pathToFileURL(file).href); fs.rmSync(dir, { recursive: true, force: true });
let bad = 0; const chk = (n, ok, got) => { if (!ok) bad++; console.log(ok ? '  PASS ' : '  FAIL ', n, ok ? '' : JSON.stringify(got)); }; const near = (a, b) => typeof a === 'number' && Math.abs(a - b) <= Math.max(1e-9, b * 1e-6);
chk('paired t-test, 8 pairs', near(m.pairedT([24.4, 31.3, 37.8, 39.2, 37.1, 30.3, 32.0, 28.5], [20.2, 30.4, 42.6, 41.2, 36.8, 27.1, 32.6, 27.2]), 0.7659466776574181), m.pairedT([24.4, 31.3, 37.8, 39.2, 37.1, 30.3, 32.0, 28.5], [20.2, 30.4, 42.6, 41.2, 36.8, 27.1, 32.6, 27.2]));
chk('paired t-test, 14 pairs', near(m.pairedT([30.2, 32.9, 16.4, 29.5, 21.3, 24.4, 22.6, 36.6, 34.0, 33.0, 25.6, 21.4, 27.7, 31.2], [32.9, 38.6, 18.0, 39.6, 26.9, 35.3, 26.6, 38.7, 33.6, 39.2, 32.8, 25.0, 32.3, 33.1]), 0.00010554377063345064), m.pairedT([30.2, 32.9, 16.4, 29.5, 21.3, 24.4, 22.6, 36.6, 34.0, 33.0, 25.6, 21.4, 27.7, 31.2], [32.9, 38.6, 18.0, 39.6, 26.9, 35.3, 26.6, 38.7, 33.6, 39.2, 32.8, 25.0, 32.3, 33.1]));
chk('paired t-test, 30 pairs', near(m.pairedT([27.5, 28.3, 18.8, 24.0, 30.2, 30.7, 36.5, 33.7, 32.5, 30.3, 16.5, 30.3, 24.7, 32.9, 28.3, 28.0, 26.8, 28.2, 18.3, 20.4, 37.2, 32.5, 27.3, 27.9, 27.8, 49.4, 33.1, 30.0, 25.9, 15.8], [28.5, 34.3, 23.0, 25.5, 28.2, 26.5, 37.3, 32.5, 28.4, 37.3, 13.2, 28.6, 15.6, 40.1, 28.1, 28.2, 28.4, 25.3, 16.3, 22.0, 34.4, 34.2, 32.6, 31.4, 33.9, 54.1, 40.5, 31.6, 28.1, 11.9]), 0.247958119785568), m.pairedT([27.5, 28.3, 18.8, 24.0, 30.2, 30.7, 36.5, 33.7, 32.5, 30.3, 16.5, 30.3, 24.7, 32.9, 28.3, 28.0, 26.8, 28.2, 18.3, 20.4, 37.2, 32.5, 27.3, 27.9, 27.8, 49.4, 33.1, 30.0, 25.9, 15.8], [28.5, 34.3, 23.0, 25.5, 28.2, 26.5, 37.3, 32.5, 28.4, 37.3, 13.2, 28.6, 15.6, 40.1, 28.1, 28.2, 28.4, 25.3, 16.3, 22.0, 34.4, 34.2, 32.6, 31.4, 33.9, 54.1, 40.5, 31.6, 28.1, 11.9]));
chk('signed-rank test with ties, 7 pairs', near(m.signedRank([2, 1, 4, 2, 1, 4, 3], [3, 0, 3, 1, 0, 3, 3]), 0.21875), m.signedRank([2, 1, 4, 2, 1, 4, 3], [3, 0, 3, 1, 0, 3, 3]));
chk('signed-rank test with ties, 10 pairs', near(m.signedRank([1, 2, 3, 2, 1, 2, 1, 1, 1, 4], [0, 0, 2, 3, 1, 1, 0, 0, 0, 5]), 0.1484375), m.signedRank([1, 2, 3, 2, 1, 2, 1, 1, 1, 4], [0, 0, 2, 3, 1, 1, 0, 0, 0, 5]));
chk('signed-rank test with ties, 12 pairs', near(m.signedRank([3, 2, 1, 3, 1, 1, 4, 4, 2, 4, 2, 3], [4, 3, 0, 2, 1, 1, 3, 5, 1, 3, 2, 2]), 0.5078125), m.signedRank([3, 2, 1, 3, 1, 1, 4, 4, 2, 4, 2, 3], [4, 3, 0, 2, 1, 1, 3, 5, 1, 3, 2, 2]));
chk('10 of 10 against 60%', near(m.atLeast(10, 10, 0.6), 0.0060466176), m.atLeast(10, 10, 0.6));
chk('9 of 10 against 60%', near(m.atLeast(9, 10, 0.6), 0.04635740159999998), m.atLeast(9, 10, 0.6));
chk('20 of 30 against 60%', near(m.atLeast(20, 30, 0.6), 0.2914718612234968), m.atLeast(20, 30, 0.6));
const F = k => m.INSTRUMENTS.find(i => i.key === k);
const study = (forms, marks, n = 8) => ({ tests: false, study: { instruments: forms, visits: [0, 14], products: 'Test Cream' }, subjects: Array.from({ length: n }, (_, i) => ({ no: i + 1, day0: '2026-01-01' })), marks, reactions: [], batches: [], photos: [], counts: {} });
const two = (form, a, b) => a.flatMap((x, i) => [[0, x], [14, b[i]]].map(([visit, total]) => ({ no: i + 1, visit, form, rater: F(form).rater, scores: {}, total })));
const say = (form, a, b) => { const d = study([form], two(form, a, b), a.length), c = m.figures(d, { left: [] }, [...m.INSTRUMENTS]).compared[0]; return m.sentence(c, c.series[0], m.lastPair(c.series[0])); };
const lo = [10, 11, 12, 13, 14, 15, 16, 17], hi = lo.map((x, i) => x + 5 + i % 3);
chk('higher hydration is an improvement', /mean rose .*The improvement was statistically significant/.test(say('m_hydration', lo, hi)), say('m_hydration', lo, hi));
chk('the same rise in water loss is a change for the worse', /for the worse/.test(say('m_tewl', lo, hi)), say('m_tewl', lo, hi));
chk('no difference is not dressed up', /not statistically significant .*no change can be claimed/.test(say('m_tewl', lo, lo.map((x, i) => x + (i % 2 ? 1 : -1.1)))), say('m_tewl', lo, lo.map((x, i) => x + (i % 2 ? 1 : -1.1))));
chk('a small group is not tested', /fewer than 6 volunteers/.test(say('m_hydration', lo.slice(0, 5), hi.slice(0, 5))), say('m_hydration', lo.slice(0, 5), hi.slice(0, 5)));
chk('only people seen twice are compared', m.figures(study(['m_hydration'], two('m_hydration', lo, hi).filter(x => !(x.no === 1 && x.visit === 14))), { left: [] }, [...m.INSTRUMENTS]).compared[0].series[0].points[1].pairs === 7);
const sb = F('m_sebum'); chk('the mean of the readings is the figure, and the area without the product is not mixed in', sb.total({ r1: 50, r2: 53, c1: 90 }) === 51.5 && F('m_volume').total({ r1: 0.5, r3: 0.6 }) === 0.55 && sb.total({ c1: 90 }) === null, sb.total({ r1: 50, r2: 53, c1: 90 }));
chk('a ready set names only forms that exist', m.REPORT_SETS.every(s => s.forms.every(F))); chk('a form asked after the first visit is still asked when there is only one', m.formAt(F('usage'), 0, [0]) && !m.formAt(F('usage'), 0, [0, 14]) && !m.formAt(F('screening'), 14, [0, 14]));
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0);
