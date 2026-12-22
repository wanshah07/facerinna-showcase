import type { Instrument } from './instruments';
import { EXCLUDE_EN } from './reportForms';
import { day, figures, gaps, lastPair, limitsOf, sentence, signed, vno, wayOf, type Body, type Compared, type ReportData, type Series } from './reportFigures';
import { mean, pText, sd, stars } from './stats';

/* Draws a study report into a document: the preview on the page and the tab it is printed from are the same drawing. The
   template follows the laboratory reports FACERINNA receives: cover, subjects, method, a table, a chart and a sentence for
   each measurement, the self-assessment, photographs side by side, reactions, conclusion, signatures and the raw data. It is
   an English document whatever the portal is read in. Everything is written as text, never as markup. A person is a volunteer
   number throughout; the page and this file never get a name. */
export interface Signer { name: string; qualifications?: string; specialty?: string; mmc_no?: string }
export interface ReportOf {
  data: ReportData; body: Body; forms: Instrument[]; number: string; version: number; final: boolean; finalAt: string | null; signer: Signer | null;
  company: { name: string; address: string }; /** the chosen photographs, with their bars already drawn in */ pics: Map<string, string>;
  /** for use outside the study: only photographs whose participant allows it now */ outside: boolean; may: Set<string>;
}
const NS = 'http://www.w3.org/2000/svg', BLUE = '#276AA5', ORANGE = '#D9822B', INK = '#0B2A55', SOFT = '#5A7391', LINE = '#D6E2EE';
const CSS = `*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font:12.5px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:${INK};margin:0 auto;padding:28px;max-width:200mm;background:#fff}
h1{font-size:27px;line-height:1.2;margin:0 0 6px}h2{font-size:17px;color:${BLUE};margin:26px 0 8px;padding-bottom:4px;border-bottom:2px solid ${BLUE};break-after:avoid}h3{font-size:13.5px;margin:16px 0 6px;break-after:avoid}p{margin:4px 0 8px}ul,ol{margin:4px 0 8px;padding-left:20px}li{margin:2px 0}.m{color:${SOFT}}.s{font-size:11px}
table{border-collapse:collapse;width:100%;margin:6px 0 10px;font:inherit;color:inherit;font-variant-numeric:tabular-nums}table.s{font-size:11px}.k{break-inside:avoid}caption{text-align:left;font-weight:600;padding:0 0 4px}th,td{border:1px solid ${LINE};padding:4px 7px;text-align:left;vertical-align:top}thead{display:table-header-group}thead th{background:#EAF2F9}tbody th{background:#F6F9FC;font-weight:600}tr{break-inside:avoid}.n td,.n thead th:not(:first-child){text-align:right}.n td{white-space:nowrap}
.brand{display:flex;justify-content:space-between;gap:24px;align-items:flex-start;border-bottom:3px solid ${BLUE};padding-bottom:14px}.brand b{display:block;font-size:15px;line-height:1.3}.brand div:last-child{text-align:right}.mark{font-size:20px;font-weight:800;letter-spacing:.14em;color:${BLUE}}
.cover{min-height:225mm;display:flex;flex-direction:column}.cover .mid{margin:auto 0}.tag{display:inline-block;border:1.5px solid currentColor;border-radius:6px;padding:2px 10px;font-weight:700;letter-spacing:.08em;margin:0 6px 14px 0}.dr{color:#9A5B00}.fi{color:#0F6B4F}.te{color:#A11F3B}
figure{margin:8px 0 14px;break-inside:avoid}figcaption{font-size:11.5px;margin-top:4px}figure svg{width:100%;max-width:112mm;height:auto;display:block;margin:0 auto}.pair{display:grid;grid-template-columns:1fr 1fr;gap:10px}.pair>div{text-align:center}.pair img{width:100%;height:88mm;object-fit:contain;background:#F4F8FC;border-radius:6px;display:block}.none{height:88mm;display:grid;place-items:center;background:#F4F8FC;border-radius:6px;padding:16px;color:${SOFT}}
.todo{background:#FFF4DC;border-radius:4px;padding:0 5px;color:#7A4A00}.box{border:1.5px solid #E5B95C;background:#FFFAEF;border-radius:8px;padding:10px 14px;margin:14px 0;break-inside:avoid}.sign{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin-top:18px;break-inside:avoid}.sign .l{border-bottom:1px solid ${INK};height:20mm;margin-bottom:5px}
.wm{position:fixed;inset:0;display:grid;place-items:center;pointer-events:none;z-index:5}.wm span{font-size:120px;font-weight:800;letter-spacing:.1em;transform:rotate(-32deg);color:rgba(154,91,0,.1);white-space:nowrap}button{font:inherit;font-weight:600;padding:10px 18px;border-radius:999px;border:0;background:${BLUE};color:#fff;cursor:pointer}.bar{position:sticky;top:0;z-index:9;background:#fff;padding:10px 0;display:flex;gap:10px;align-items:center;border-bottom:1px solid ${LINE};margin-bottom:16px}
@media print{body{padding:0;max-width:none}.bar{display:none}.pb{break-before:page}}@media (max-width:560px){body{padding:14px;overflow-wrap:anywhere}.cover{min-height:0}.cover .mid{margin:28px 0}.brand,.sign{display:block}.brand div:last-child{text-align:left;margin-top:10px}.pair img,.none{height:46mm}.wide{overflow-x:auto}}`;
export const dateEn = (s: string | null | undefined) => (s ? new Date(s.length === 10 ? s + 'T00:00:00' : s).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const WHAT: Record<string, string> = { stinging: 'stinging or burning', redness: 'redness', itching: 'itching', swelling_rash: 'swelling or rash', swelling: 'swelling', rash: 'rash', dryness: 'dryness', pimples: 'pimples', blisters: 'blisters', face_swelling: 'swelling of the face', breathing: 'trouble breathing', grade_2: 'clear redness (grade 2)', grade_3: 'strong redness (grade 3)', grade_4: 'severe redness (grade 4)', change_5: 'skin a little worse', change_6: 'skin much worse', change_7: 'skin very much worse' };
const OUT: Record<string, string> = { recovered: 'recovered', recovering: 'getting better', not_recovered: 'not better', lasting: 'better, with a lasting mark', not_reaction: 'not a reaction', unknown: 'not known' };
const ACT: Record<string, string> = { advice: 'advice', paused: 'product paused', stopped: 'product stopped', clinic: 'seen at the clinic', doctor: 'referred to a doctor', hospital: 'hospital', none: 'nothing needed' };
export const RELATED: readonly [n: number, en: string, ms: string, how: string][] = [
  [0, 'Not related', 'Tidak berkaitan', 'The product was not used, the time does not fit, or there is another clear cause.'],
  [1, 'Unlikely', 'Mungkin tidak berkaitan', 'The time does not fit well, and it is not a known reaction to a cosmetic.'],
  [2, 'Possible', 'Mungkin berkaitan', 'The time fits, but something else may have caused it.'],
  [3, 'Probable', 'Berkemungkinan besar berkaitan', 'The time fits, it eased after stopping, and other causes are largely ruled out.']];

/* the participant reads "your own"; the reader of a report does not */
const name = (f: Instrument) => f.title[0].replace('Your own assessment', 'Self-assessment');
export function drawReport(d: Document, r: ReportOf): void {
  const { data, body } = r; const fig = figures(data, body, r.forms); d.title = `${r.number} v${r.version}${r.final ? '' : ' draft'}`; d.documentElement.lang = 'en';
  d.head.replaceChildren(); d.body.replaceChildren(); let table = 0, picture = 0, into: HTMLElement = d.body;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string | null, parent: HTMLElement = into, cls = '') => { const n = d.createElement(tag); if (text !== undefined && text !== null) n.textContent = text; if (cls) n.className = cls; parent.appendChild(n); return n; };
  const label = `${r.number} v${r.version} · ${data.tests ? 'TEST · ' : ''}${r.final ? 'Final' : 'DRAFT'}`.replace(/[^\w .·-]/g, '');
  el('meta', undefined, d.head).setAttribute('charset', 'utf-8'); const vp = el('meta', undefined, d.head); vp.name = 'viewport'; vp.content = 'width=device-width, initial-scale=1';
  el('title', d.title || label, d.head); el('style', `${CSS}@page{size:A4;margin:17mm 15mm 16mm;@top-right{content:"${label}";font:9px sans-serif;color:${SOFT}}@bottom-right{content:counter(page) " / " counter(pages);font:9px sans-serif;color:${SOFT}}@bottom-left{content:"Confidential";font:9px sans-serif;color:${SOFT}}}@page:first{@top-right{content:""}}`, d.head);
  /* what is missing shows in a draft, and is a dash in a final */
  const or = (v: string | null | undefined, what: string, parent: HTMLElement, tag: 'p' | 'span' = 'p') => { const t = (v ?? '').trim(); if (t) return t.split(/\n{2,}/).forEach((x, i) => { el(tag, (tag === 'span' && i ? ' ' : '') + x, parent).style.whiteSpace = 'pre-line'; }); if (r.final) el(tag, '-', parent); else el('span', `To be completed: ${what}`, tag === 'p' ? el('p', undefined, parent) : parent, 'todo'); };
  const lines = (v: string, parent: HTMLElement) => { const ul = el('ul', undefined, parent); v.split('\n').map(x => x.replace(/^[\s•*-]+/, '').trim()).filter(Boolean).forEach(x => el('li', x, ul)); };
  const rows = (cap: string, list: [string, string | null | undefined, string?][], parent = d.body) => { const t = el('table', undefined, el('div', undefined, parent, 'wide')); if (cap) el('caption', `Table ${++table}. ${cap}`, t); const b = el('tbody', undefined, t); for (const [k, v, what] of list) { const tr = el('tr', undefined, b); t.className = 'k'; const h = el('th', k, tr); h.scope = 'row'; h.style.width = '34%'; or(v, what ?? k.toLowerCase(), el('td', undefined, tr), 'span'); } };
  const grid = (cap: string, head: string[], list: (string | number)[][], cls = '', foot: (string | number)[][] = []) => { const t = el('table', undefined, el('div', undefined, into, 'wide'), `${cls}${list.length <= 16 ? ' k' : ''}`.trim()); el('caption', `Table ${++table}. ${cap}`, t); const h = el('tr', undefined, el('thead', undefined, t)); head.forEach(x => { el('th', x, h).scope = 'col'; });
    const b = el('tbody', undefined, t); [...list, ...foot].forEach((row, i) => { const tr = el('tr', undefined, b); row.forEach((x, j) => { if (j === 0) el('th', String(x), tr).scope = 'row'; else { const td = el('td', String(x), tr); if (i >= list.length) td.style.fontWeight = '600'; } }); }); };
  const h2 = (() => { let n = 0; return (t: string, cls = '') => el('h2', `${++n}. ${t}`, d.body, cls); })();

  if (!r.final || data.tests) el('span', data.tests ? 'TEST' : 'DRAFT', el('div', undefined, d.body, 'wm')).parentElement!.setAttribute('aria-hidden', 'true');
  /* ── cover ── */
  const cover = el('section', undefined, d.body, 'cover'); const br = el('div', undefined, cover, 'brand'); const a = el('div', undefined, br), c = el('div', undefined, br);
  el('div', 'FACERINNA', a, 'mark'); el('b', r.company.name, a); el('span', r.company.address, a, 'm s'); el('span', 'Study clinic', c, 'm s'); el('b', data.clinic.name, c); el('span', [data.clinic.address, data.clinic.state].filter(Boolean).join(', '), c, 'm s'); if (data.clinic.phone) { el('br', undefined, c); el('span', data.clinic.phone, c, 'm s'); }
  const mid = el('div', undefined, cover, 'mid'); el('span', r.final ? 'FINAL REPORT' : 'DRAFT REPORT', mid, `tag ${r.final ? 'fi' : 'dr'}`); if (data.tests) el('span', 'TEST DATA, NOT A STUDY RESULT', mid, 'tag te');
  el('h1', body.title.trim() || data.study.title, mid); if (body.title.trim() && body.title.trim() !== data.study.title) el('p', data.study.title, mid, 'm');
  const dates = data.marks.map(m => m.on).concat(data.subjects.map(s => s.day0)).sort(); const batch = [...data.batches.map(b => `${b.batch}${b.expires_on ? ` (expires ${dateEn(b.expires_on)})` : ''}`), body.batch.trim()].filter(Boolean).join('; ');
  rows('', [['Report number', `${r.number}, version ${r.version}`], ['Study', data.study.code], ['Sponsor', r.company.name], ['Study clinic', data.clinic.name], ['Product', data.study.products, 'the product of the study'], ['Batch', batch, 'the batch of the product'],
    ['Study period', dates.length ? `${dateEn(dates[0])} to ${dateEn(dates[dates.length - 1])}` : ''], ['Doctor', [r.signer?.name, r.signer?.qualifications].filter(Boolean).join(', '), 'the doctor who will sign'], [r.final ? 'Signed on' : 'Draft of', dateEn(r.finalAt ?? new Date().toISOString())]], mid);
  if (!r.final) { const g = gaps(data, body, fig, r.forms); if (g.length) { const b = el('div', undefined, mid, 'box'); el('b', 'Still to complete', b); const ul = el('ul', undefined, b); g.forEach(x => el('li', `${x.text}${x.must ? ' (needed before signing)' : ''}`, ul)); } }

  /* ── what, who and how ── */
  h2('Objective', 'pb'); or(body.objective, 'the objective', d.body);
  h2('Product'); rows('The product tested', [['Name', data.study.products, 'the product of the study'], ['Batch', batch, 'the batch'], ['Appearance', body.appearance], ['Size', body.size]]);
  h2('Volunteers'); const S = data.subjects, ages = S.map(s => s.age).filter((x): x is number => typeof x === 'number'); const g = (x: string) => S.filter(s => s.gender === x).length; const other = S.length - g('female') - g('male');
  rows('Who took part', [['Joined at this clinic', String(data.counts.joined)], ['Included in this report', String(S.length)], ['Withdrew', String(data.counts.withdrawn)], ...(data.counts.waiting ? [['Not yet accepted', String(data.counts.waiting)] as [string, string]] : []),
    ['Women / men', `${g('female')} / ${g('male')}${other ? `, ${other} not stated` : ''}`], ['Age', ages.length ? `${Math.min(...ages)} to ${Math.max(...ages)} years, mean ${mean(ages).toFixed(1)}${ages.length > 1 ? ` ± ${sd(ages)!.toFixed(1)}` : ''}` : '-']]);
  el('p', 'A volunteer number follows the order of joining. A missing number is a person who did not take part or who withdrew; their figures are not in this report.', d.body, 'm s');
  el('h3', 'Could take part'); if (body.inclusion.trim()) lines(body.inclusion, d.body); else or('', 'who could take part', d.body); el('h3', 'Could not take part'); if (body.exclusion.trim()) lines(body.exclusion, d.body); else or('', 'who could not take part', d.body);
  const at = (form: string, visit?: number) => data.marks.filter(m => m.form === form && (visit === undefined || m.visit === visit) && S.some(s => s.no === m.no)); const formOf = (k: string) => r.forms.find(f => f.key === k)!;
  const scr = at('screening'); if (scr.length) { const ok = scr.filter(m => formOf('screening').says!(m.scores)[0] === 'green').length; el('p', `Screening was recorded for ${scr.length} of ${S.length} volunteers; ${ok} met every criterion on the checklist.`); }
  h2('Ethics and consent'); or(body.ethics, 'the ethics approval, or why none was needed', d.body); el('p', 'Every volunteer read the personal data notice of the study and agreed to take part before the first visit. Taking part was voluntary, and a volunteer could stop at any time.');
  h2('Study design and method'); const others = body.others.trim();
  rows('Study conditions', [['Design', data.study.methodology, 'the design (Case studies, Edit)'], ['Test area', body.area], ['Use of the product', body.use, 'how the product was used'], ['Other products allowed', others || 'None stated'], ['Visits', fig.visits.map(day).join(', ') + `. ${day(fig.visits[0])} is before the first use.`], ['Duration', data.study.duration || `${fig.visits[fig.visits.length - 1]} days`]]);
  const vc = at('visit_check'); if (vc.length) { const span = (k: string, u: string, dp: number) => { const v = vc.map(m => m.scores[k]).filter(x => typeof x === 'number'); return v.length ? `${mean(v).toFixed(dp)}${u} (${Math.min(...v)} to ${Math.max(...v)}, ${v.length} visits)` : 'not recorded'; }; const yes = (k: string) => `${vc.filter(m => m.scores[k] === 1).length} of ${vc.length} visits`;
    rows('Conditions at the visits', [['Room temperature', span('temp', ' °C', 1)], ['Relative humidity', span('humid', '%', 0)], ['Rest before the readings', span('rest', ' min', 0)], ['Face cleansed, no make-up', yes('clean')], ['No product that day before the visit', yes('none_today')], ['Same light, distance and angle', yes('same_photo')]]); }
  const used = [...fig.compared.map(x => x.f), ...fig.agreed.map(x => x.f), ...fig.counted.map(x => x.f)]; if (used.length) { const t = el('table', undefined, el('div', undefined, d.body, 'wide')); el('caption', `Table ${++table}. What was measured, and with what`, t); const h = el('tr', undefined, el('thead', undefined, t)); ['Measurement', 'By', 'What it is'].forEach(x => { el('th', x, h).scope = 'col'; }); const b = el('tbody', undefined, t);
    for (const f of used) { const tr = el('tr', undefined, b); el('th', name(f), tr).scope = 'row'; const by = el('td', undefined, tr); if (f.device) or(body.devices[f.key], 'the instrument used', by, 'span'); else el('span', f.rater === 'patient' ? 'the volunteer' : 'the assessor', by); el('td', f.own ? 'A scale defined by the study team, not a validated instrument.' : f.source, tr, 's'); } }
  el('p', 'Figures are the mean ± standard deviation. A visit is compared with the first one in the volunteers seen at both: readings by the paired t-test, graded scales and counts by the exact Wilcoxon signed-rank test, two-sided. The change in per cent is that of the two means. In the self-assessment a volunteer agrees when they gave 4 or 5 of 5, and the share who agreed is tested against 60% by the exact binomial test, one-sided. A p value under 0.05 is called significant.', d.body, 's');

  /* ── results ── */
  h2('Results'); if (!used.length) el('span', r.final ? '-' : 'No form with a score has been filled in yet.', el('p'), 'todo');
  let part = 0;
  /* a measurement stays together on its page: heading, table, chart and sentence */
  for (const x of fig.compared) { into = el('section', undefined, d.body, x.series.length > 1 ? '' : 'k'); el('h3', `${x.f.title[0]}`).dataset.part = String(++part);
    for (const s of x.series) grid(`${x.series.length > 1 ? `${x.f.title[0]}, ${s.name.toLowerCase()}` : x.f.title[0]}${x.f.unit ? ` (${x.f.unit})` : ''}`, ['', ...s.points.map(p => day(p.visit))], [['Volunteers', ...s.points.map(p => p.n)], ['Mean ± SD', ...s.points.map(p => `${p.mean.toFixed(x.dp)}${p.sd === null ? '' : ` ± ${p.sd.toFixed(x.dp)}`}`)], [`Change from ${day(fig.visits[0])}`, ...s.points.map(p => (p.pairs === undefined ? '-' : p.pct === null || p.pct === undefined ? signed(p.diff!, x.dp) : `${signed(p.pct)}%`))], ['p', ...s.points.map(p => (p.pairs === undefined ? '-' : p.p === null || p.p === undefined ? 'not tested' : pText(p.p)))]], 'n');
    const f = el('figure'); f.appendChild(columns(d, x, fig.visits)); el('figcaption', `Figure ${++picture}. ${x.f.title[0]}: mean at each visit; the line on a column is one standard deviation.${x.f.better ? ` ${x.f.better === 'lower' ? 'Lower' : 'Higher'} is better.` : ''}${x.series.some(s => s.points.some(p => typeof p.p === 'number')) ? ' Against the first visit: * p < 0.05, ** p < 0.01, *** p < 0.001, **** p < 0.0001, ns not significant.' : ''}`, f, 'm');
    for (const s of x.series) { const p = lastPair(s); if (p) el('p', `${x.series.length > 1 ? `${s.name}: ` : ''}${sentence(x, s, p)}`); else el('p', 'No volunteer has been seen at two visits yet, so nothing can be compared.', into, 'm'); }
    if (body.notes[x.f.key]?.trim()) or(body.notes[x.f.key], '', into); }
  into = d.body;
  for (const x of fig.agreed) { el('h3', name(x.f)); const f = el('figure'); f.appendChild(shares(d, x.rows)).style.maxWidth = '150mm'; el('figcaption', `Figure ${++picture}. Volunteers who agreed (4 or 5 of 5), ${day(x.visit)}.`, f, 'm');
    grid(`Self-assessment at ${day(x.visit)}`, ['Statement', 'Agreed', 'Answered', 'Share', 'p (above 60%)'], x.rows.map(q => [q.q, q.k, q.n, `${q.pct.toFixed(0)}%`, q.p === null ? 'not tested' : pText(q.p)]), 'n'); if (body.notes[x.f.key]?.trim()) or(body.notes[x.f.key], '', d.body); }
  for (const x of fig.counted) { el('h3', x.f.title[0]); grid(`${x.f.about[0]} Answers at ${day(x.visit)}`, ['Answer', 'Volunteers', 'Share'], x.rows.map(q => [q.a, q.k, `${(q.k / x.n * 100).toFixed(0)}%`]), 'n'); if (body.notes[x.f.key]?.trim()) or(body.notes[x.f.key], '', d.body); }
  const us = at('usage'); if (us.length) { const last = Math.max(...us.map(m => m.visit)), l = us.filter(m => m.visit === last); el('p', `Use of the product up to ${day(last)}: ${l.filter(m => m.scores.often === 3).length} of ${l.length} used it every time as told, and ${l.filter(m => m.scores.other === 1).length} also used another product or medicine on the same area.`); }
  if (fig.left.length) el('p', `Recorded in the study and left out of this report by the doctor: ${fig.left.map(name).join('; ')}.`);
  if (fig.waiting.length) el('p', `Part of the study, without an entry so far: ${fig.waiting.map(name).join('; ')}.`, d.body, 'm');

  /* ── photographs ── */
  h2('Photographs, before and after', 'pb'); const by = new Map(data.photos.map(p => [p.id, p])); let shown = 0, kept = 0;
  for (const p of body.pairs) { const b = by.get(p.before), e = by.get(p.after); if (!b || !e) { if (!r.final) el('span', 'To be completed: a chosen photograph is no longer there', el('p'), 'todo'); continue; } if (r.outside && !(r.may.has(b.id) && r.may.has(e.id))) { kept++; continue; }
    shown++; const f = el('figure'); const two = el('div', undefined, f, 'pair'); for (const x of [b, e]) { const box = el('div', undefined, two); const src = r.pics.get(x.id); if (src) { const i = el('img', undefined, box); i.src = src; i.alt = `${vno(x.no)}, ${x.day === null ? 'undated' : day(x.day)}`; } else el('div', r.final ? 'This photograph is no longer available: it was removed, or the volunteer withdrew.' : 'This photograph could not be loaded.', box, 'none'); el('b', `${x === b ? 'Before' : 'After'}${x.day === null ? '' : ` · ${day(x.day)}`}`, box); }
    el('figcaption', `Figure ${++picture}. Volunteer ${vno(b.no)}. Shown as uploaded${p.coverBefore || p.coverAfter ? ', with the eyes covered' : ''}.`, f, 'm'); }
  if (!body.pairs.length) or('', 'a pair of photographs, before and after', d.body);
  if (kept) el('p', `${kept} ${kept === 1 ? 'pair is' : 'pairs are'} left out of this copy: the volunteer has not agreed to their photographs being shown outside the study.`);
  if (shown) el('p', r.outside ? 'The volunteers shown have agreed to their photographs being shown without their name. The permission can be withdrawn: check it again before each use.' : 'Study record. These photographs must not be shown outside the study: make the copy for use outside it instead.', d.body, 'm s');

  /* ── safety ── */
  h2('Reactions to the product'); const rx = data.reactions;
  if (!rx.length) el('p', `No reaction was reported by the ${S.length} volunteers.`);
  else { grid('Reactions reported', ['Volunteer', 'When', 'What', 'How bad', 'Caused by the product', 'What was done', 'How it ended'], rx.map(x => [vno(x.no), `${x.visit === null ? 'Between visits' : day(x.visit)}, ${dateEn(x.on)}`, x.what.map(w => WHAT[w] ?? 'other').join(', '), x.severity ?? 'not graded', RELATED.find(z => z[0] === body.related[x.id])?.[1] ?? (r.final ? '-' : 'To be completed'), x.action.map(w => ACT[w] ?? w).join(', ') || '-', OUT[x.outcome ?? ''] ?? (x.status === 'closed' ? 'closed' : 'being followed')]), 's');
    const ul = el('ul', undefined, d.body, 'm s'); RELATED.forEach(x => el('li', `${x[1]}: ${x[3]}`, ul)); }

  /* ── words ── */
  h2('Discussion'); if (body.discussion.trim() || !r.final) or(body.discussion, 'the discussion (may be left out)', d.body); el('h3', 'Limits of this study'); lines([...limitsOf(data, fig), ...body.limits.split('\n')].join('\n'), d.body);
  h2('Conclusion'); const sum = fig.compared.flatMap(x => { const p = lastPair(x.series[0]); return p ? [{ x, p }] : []; });
  if (sum.length) grid('Summary, last visit against the first', ['Measurement', 'First', 'Last', 'Change', 'p', 'Significant'], sum.map(({ x, p }) => { const s = x.series[0], all = [...s.rows.values()].filter(z => z.has(fig.visits[0]) && z.has(p.visit)); const w = wayOf(x.f, p); return [x.f.title[0], mean(all.map(z => z.get(fig.visits[0])!)).toFixed(x.dp), `${mean(all.map(z => z.get(p.visit)!)).toFixed(x.dp)} (${day(p.visit)})`, p.pct === null || p.pct === undefined ? signed(p.diff!, x.dp) : `${signed(p.pct)}%`, typeof p.p === 'number' ? pText(p.p) : '-', { better: 'Yes, better', worse: 'Yes, worse', changed: 'Yes', same: 'No', few: 'Not tested' }[w]]; }), 'n');
  or(body.conclusion, 'the conclusion', d.body);
  h2('Statement'); lines(['The results hold for the batch and the volunteers of this study only.', 'The product is a cosmetic. This report does not show that it treats, cures or prevents a disease, and it is not an approval or a certificate.', 'It is a study record, not wording for advertising. A claim taken from it has to be checked against the Malaysian rules for cosmetic products first.', 'A part of this report may be copied only with the agreement of the clinic and the sponsor.'].join('\n'), d.body);
  h2('Signatures'); const sg = el('div', undefined, d.body, 'sign'); const box = (what: string, name: string, more: string) => { const b = el('div', undefined, sg); el('b', what, b); el('div', undefined, b, 'l'); el('div', name || (r.final ? '-' : 'Name'), b); if (more) el('div', more, b, 'm s'); };
  box('Prepared by', body.prepared.trim(), body.preparedRole.trim()); box(r.final ? 'Reviewed and signed by' : 'To be signed by', r.signer?.name ?? '', [r.signer?.qualifications, r.signer?.specialty, r.signer?.mmc_no ? `MMC ${r.signer.mmc_no}` : '', data.clinic.name].filter(Boolean).join(' · ')); box('Received by', '', `For ${r.company.name}`);
  if (r.final) el('p', `Signed in the FACERINNA portal on ${dateEn(r.finalAt)} by ${r.signer?.name}. The figures were taken from the study's database at that moment and have not changed since.`, d.body, 'm s');

  /* ── raw data ── */
  if (fig.compared.length) { h2('Appendix: figures of each volunteer', 'pb'); el('p', 'One row for each volunteer. A dash is a visit without an entry.', d.body, 'm s');
    for (const x of fig.compared) for (const s of x.series) grid(`${x.f.title[0]}${x.series.length > 1 ? `, ${s.name.toLowerCase()}` : ''}${x.f.unit ? ` (${x.f.unit})` : ''}`, ['Volunteer', ...fig.visits.map(day)], S.filter(z => s.rows.has(z.no)).map(z => [vno(z.no), ...fig.visits.map(v => s.rows.get(z.no)!.get(v)?.toFixed(x.f.kind === 'measure' ? x.f.dp ?? x.dp : Number.isInteger(s.rows.get(z.no)!.get(v)) ? 0 : 1) ?? '-')]), 'n s'); }
  el('p', `End of report ${r.number}, version ${r.version}.`, d.body, 'm'); d.body.dataset.ready = '1';
}

/* ── charts ── */
const node = (d: Document, tag: string, a: Record<string, string | number>, text?: string) => { const e = d.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, String(a[k])); if (text !== undefined) e.textContent = text; return e; };
/** Steps of an axis that starts at nought: 1, 2 or 5 times a power of ten. */
export function ticks(max: number): number[] { if (!(max > 0)) return [0, 1]; const raw = max / 4, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= raw)!; const out: number[] = []; for (let i = 0; i <= Math.ceil(max / step - 1e-9); i++) out.push(Number((i * step).toPrecision(12))); return out; }
function columns(d: Document, x: Compared, visits: number[]): SVGSVGElement {
  const W = 560, H = 250, L = 46, R = 10, T = x.series.length > 1 ? 40 : 24, B = 26; const top = Math.max(...x.series.flatMap((s: Series) => s.points.map(p => p.mean + (p.sd ?? 0)))); const tk = ticks(top), hi = tk[tk.length - 1]; const y = (v: number) => T + (H - T - B) * (1 - v / hi); const band = (W - L - R) / visits.length, w = 32, gap = 14;
  const say = x.series.map(s => `${s.name}: ${s.points.map(p => `${day(p.visit)} ${p.mean.toFixed(x.dp)}`).join(', ')}`).join('; '); const s = node(d, 'svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': say, 'data-chart': x.f.key }) as SVGSVGElement;
  for (const t of tk) s.append(node(d, 'line', { x1: L, x2: W - R, y1: y(t), y2: y(t), stroke: LINE, 'stroke-width': 1 }), node(d, 'text', { x: L - 7, y: y(t) + 3.5, 'text-anchor': 'end', 'font-size': 10, fill: SOFT }, String(t)));
  if (x.f.unit) s.append(node(d, 'text', { x: 2, y: 11, 'font-size': 10, fill: SOFT }, x.f.unit));
  if (x.series.length > 1) x.series.forEach((q, i) => s.append(node(d, 'rect', { x: L + i * 170, y: 16, width: 10, height: 10, rx: 2, fill: [BLUE, ORANGE][i] }), node(d, 'text', { x: L + 15 + i * 170, y: 25, 'font-size': 11, fill: INK }, q.name)));
  visits.forEach((v, i) => { const mid = L + band * (i + 0.5), n = x.series.length; s.append(node(d, 'text', { x: mid, y: H - 8, 'text-anchor': 'middle', 'font-size': 11, fill: INK }, day(v)));
    x.series.forEach((q, j) => { const p = q.points.find(z => z.visit === v); const cx = mid + (j - (n - 1) / 2) * (w + gap + 8); if (!p) { if (!j) s.append(node(d, 'text', { x: cx, y: y(0) - 6, 'text-anchor': 'middle', 'font-size': 10, fill: SOFT }, 'no entry')); return; }
      const h = y(0) - y(p.mean), rr = Math.min(4, h); s.append(node(d, 'path', { d: `M${cx - w / 2} ${y(0)}V${y(p.mean) + rr}q0 ${-rr} ${rr} ${-rr}h${w - 2 * rr}q${rr} 0 ${rr} ${rr}V${y(0)}Z`, fill: [BLUE, ORANGE][j], 'data-col': v }));
      const up = y(p.mean + (p.sd ?? 0)); if (p.sd) { const lo = y(Math.max(0, p.mean - p.sd)); s.append(node(d, 'path', { d: `M${cx} ${up}V${lo}M${cx - 5} ${up}H${cx + 5}M${cx - 5} ${lo}H${cx + 5}`, stroke: INK, 'stroke-width': 1.2, fill: 'none' })); }
      s.append(node(d, 'text', { x: cx, y: up - 5, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: INK }, `${p.mean.toFixed(x.dp)}${typeof p.p === 'number' ? ' ' + stars(p.p) : ''}`)); }); });
  return s;
}
function shares(d: Document, rows: { q: string; pct: number; n: number }[]): SVGSVGElement {
  const W = 560, step = 23, L = 268, R = 42, T = 6; const H = T + rows.length * step + 20; const x = (v: number) => L + (W - L - R) * v / 100;
  const s = node(d, 'svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': rows.map(q => `${q.q}: ${q.pct.toFixed(0)}%`).join('; '), 'data-chart': 'agree' }) as SVGSVGElement;
  for (const t of [0, 25, 50, 75, 100]) s.append(node(d, 'line', { x1: x(t), x2: x(t), y1: T, y2: H - 18, stroke: LINE }), node(d, 'text', { x: x(t), y: H - 5, 'text-anchor': 'middle', 'font-size': 10, fill: SOFT }, `${t}%`));
  rows.forEach((q, i) => { const y = T + i * step + 4, w = x(q.pct) - x(0); s.append(node(d, 'text', { x: L - 8, y: y + 11, 'text-anchor': 'end', 'font-size': 10.5, fill: INK }, q.q)); if (w > 0) { const r = Math.min(4, w); s.append(node(d, 'path', { d: `M${L} ${y}h${w - r}q${r} 0 ${r} ${r}v${15 - 2 * r}q0 ${r} ${-r} ${r}h${-(w - r)}Z`, fill: BLUE })); } s.append(node(d, 'text', { x: L + w + 6, y: y + 11, 'font-size': 10.5, 'font-weight': 700, fill: INK }, q.n ? `${q.pct.toFixed(0)}%` : 'no answer')); });
  return s;
}

/** The words a new report opens with, from the study: a start to correct, never a finding. */
export function firstBody(d: ReportData): Body {
  return { title: '', objective: d.study.objective ?? '', appearance: '', size: '', batch: '', area: '', use: '', others: '', inclusion: d.study.details ?? '', exclusion: d.study.instruments.includes('screening') ? EXCLUDE_EN.join('\n') : '', ethics: d.study.ethics ?? '',
    devices: {}, notes: {}, left: [], pairs: [], related: {}, discussion: '', limits: '', conclusion: '', prepared: '', preparedRole: '' };
}
/** A saved body, made whole: a part that is missing or of another shape is empty. */
export function asBody(x: unknown): Body {
  const b = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>; const s = (k: string) => (typeof b[k] === 'string' ? b[k] as string : ''); const map = (k: string) => (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? b[k] as Record<string, unknown> : {});
  const words = (k: string) => Object.fromEntries(Object.entries(map(k)).filter((e): e is [string, string] => typeof e[1] === 'string')); const cover = (c: unknown) => (Array.isArray(c) && c.length === 2 && c.every(n => typeof n === 'number') ? [c[0], c[1]] as const : null);
  return { title: s('title'), objective: s('objective'), appearance: s('appearance'), size: s('size'), batch: s('batch'), area: s('area'), use: s('use'), others: s('others'), inclusion: s('inclusion'), exclusion: s('exclusion'), ethics: s('ethics'), devices: words('devices'), notes: words('notes'),
    left: Array.isArray(b.left) ? b.left.filter((k): k is string => typeof k === 'string') : [], pairs: Array.isArray(b.pairs) ? b.pairs.filter(p => p && typeof p.before === 'string' && typeof p.after === 'string').map(p => ({ before: p.before, after: p.after, coverBefore: cover(p.coverBefore), coverAfter: cover(p.coverAfter) })) : [],
    related: Object.fromEntries(Object.entries(map('related')).filter((e): e is [string, number] => [0, 1, 2, 3].includes(e[1] as number))), discussion: s('discussion'), limits: s('limits'), conclusion: s('conclusion'), prepared: s('prepared'), preparedRole: s('preparedRole') };
}
export type { Body, Figures, ReportData } from './reportFigures';
