import { formAt, type Instrument, type Scores } from './instruments';
import { CLAIMS, type Claim } from './reportForms';
import { photoSetsOf, setKey } from './photoSets';
import type { View } from './photos';
import { atLeast, beforeAfter, mean, MIN_PAIRS, pText, sd, type Test } from './stats';

/* From the rows of fx_report_data (migration 0059) to the figures, tests and sentences of a study report. Nothing here is
   typed by anybody: a sentence says "significant" only when the test beside it does, and names a change for the worse as one.
   The report is an English document, like the printed record. */
export interface Subject { no: number; id?: string; ticket?: string; age: number | null; gender: string; skin_type: string; products: string[] | null; day0: string; status: string }
export interface Mark { no: number; visit: number; form: string; rater: string; scores: Scores; total: number | null; on: string }
export interface Photo { id: string; no: number; kind: string; day: number | null; on: string; show?: boolean; /** the person agreed to a notice that says a signed report keeps photographs */ keep?: boolean; source?: 'participant' | 'clinic'; device?: string; view?: View }
export interface Rx { id: string; no: number; visit: number | null; what: string[]; on: string; severity: string | null; action: string[]; outcome: string | null; status: string }
export interface ReportData {
  tests: boolean; /** the personal data notice says that a signed report keeps photographs */ keeps?: boolean;
  study: { id: string; code: string; title: string; summary: string; details: string; objective: string; duration: string; methodology: string; ethics: string; sponsors: string; products: string; visits: number[]; instruments: string[] };
  clinic: { id: string; name: string; address: string | null; state: string | null; phone: string | null };
  counts: { joined: number; waiting: number; withdrawn: number; declined: number; completed: number };
  subjects: Subject[]; marks: Mark[]; reactions: Rx[]; batches: { product: string; batch: string; expires_on: string | null; people: number }[]; photos: Photo[];
}
/** A black bar over the eyes: how far down it starts and how high it is, as parts of the picture. */
export type Cover = readonly [top: number, height: number] | null;
/** One volunteer's photographs: one for every visit of the study, none left out. A volunteer may be in more than one set. */
export interface Shot { visit: number; id: string; cover: Cover }
export interface Person { no: number; shots: Shot[] }
export interface Tool { name: string; detail: string }
export interface Body {
  title: string; objective: string; /** the name of the sample, the design of the study and the expiry date, where the study or the records do not say them or say them otherwise */ sample: string; design: string; expiry: string; /** more about the sample: what, and its value */ more: Tool[];
  appearance: string; size: string; batch: string; area: string; use: string; others: string; inclusion: string; exclusion: string; ethics: string;
  withdrawal: string; rules: string; steps: string; deviations: string; refs: string; equipment: Tool[]; camera: string;
  devices: Record<string, string>; notes: Record<string, string>; left: string[]; people: Person[]; related: Record<string, number>; discussion: string; limits: string; conclusion: string; prepared: string; checked: string; /** prepared or checked by the person who signs */ preparedSame: boolean; checkedSame: boolean;
}
/** The figures with what the writer says of the study itself put in: the name of the sample and the design. */
export const asWritten = (d: ReportData, b: Pick<Body, 'sample' | 'design'>): ReportData => ({ ...d, study: { ...d.study, products: b.sample.trim() || d.study.products, methodology: b.design.trim() || d.study.methodology } });
/** The first visit is the baseline, the others D14, D28, as the laboratories write them. */
export const day = (v: number, first = 0) => (v === first ? 'Baseline' : `D${v}`);
export const vno = (n: number) => `V${String(n).padStart(2, '0')}`;
export const signed = (n: number, dp = 1) => `${n > 0 ? '+' : ''}${n.toFixed(dp)}`;

export interface Point { visit: number; n: number; mean: number; sd: number | null; /** against the baseline, in the people seen at both */ pairs?: number; diff?: number; /** the improvement rate: above nought is better; for a figure without a better side, the change */ rate?: number | null; p?: number | null; test?: Test }
export interface Series { name: string; points: Point[]; rows: Map<number, Map<number, number>> }
export interface Cleared { visit: number; n: number; cleared: number; much: number; some: number; none: number }
export interface Compared { f: Instrument; series: Series[]; dp: number; graded: boolean; /** how the rate is taken: each person's own, then their mean, or that of the two means */ each: boolean; cleared: Cleared[] }
export interface Agreed { f: Instrument; at: { visit: number; n: number }[]; rows: { q: string; at: ({ n: number; k: number; pct: number; p: number | null } | null)[] }[] }
export interface Counted { f: Instrument; at: { visit: number; n: number }[]; rows: { a: string; at: number[] }[] }
export type Verdict = 'shown' | 'partly' | 'not' | 'few';
export interface Judged { claim: string; name: string; of: Instrument[]; verdict: Verdict }
export interface Figures { visits: number[]; first: number; compared: Compared[]; agreed: Agreed[]; counted: Counted[]; judged: Judged[]; waiting: Instrument[]; left: Instrument[] }

const readings = (s: Scores, keys: string[]) => { const v = keys.map(k => s[k]).filter((x): x is number => typeof x === 'number'); return v.length ? mean(v) : null; };
export function figures(d: ReportData, body: Pick<Body, 'left'>, all: Instrument[]): Figures {
  const visits = [...new Set(d.study.visits?.length ? d.study.visits : [0])].sort((a, b) => a - b), first = visits[0];
  const here = new Set(d.subjects.map(s => s.no)); const forms = all.filter(f => d.study.instruments.includes(f.key));
  const of = (f: Instrument) => d.marks.filter(m => m.form === f.key && m.rater === f.rater && here.has(m.no) && visits.includes(m.visit));
  const out: Figures = { visits, first, compared: [], agreed: [], counted: [], judged: [], waiting: [], left: [] };
  for (const f of forms) {
    const marks = of(f); if (body.left.includes(f.key) && f.kind !== 'check') { if (marks.length) out.left.push(f); continue; }
    if (f.kind === 'check') continue;
    if (f.kind === 'agree' || f.kind === 'answers') {
      const at = visits.map(visit => ({ visit, m: marks.filter(m => m.visit === visit) })).filter(x => x.m.length); if (!at.length) { out.waiting.push(f); continue; } const seen = at.map(x => ({ visit: x.visit, n: x.m.length }));
      if (f.kind === 'agree') out.agreed.push({ f, at: seen, rows: f.items.map(i => ({ q: i.label[0], at: at.map(x => { const v = x.m.map(m => m.scores[i.k]).filter(z => typeof z === 'number'), k = v.filter(z => z > 3).length; return v.length ? { n: v.length, k, pct: k / v.length * 100, p: v.length >= MIN_PAIRS ? atLeast(k, v.length, 0.6) : null } : null; }) })) });
      else { const i = f.items[0]; if (i.type === 'choice') out.counted.push({ f, at: seen, rows: i.options.map(o => ({ a: o[1][0], at: at.map(x => x.m.filter(m => m.scores[i.k] === o[0]).length) })) }); }
      continue;
    }
    const counts = f.key === 'acne_count' || f.key === 'blackheads', graded = f.kind !== 'measure' || counts; const dp = f.dp ?? 1; const good = f.better === 'lower' ? -1 : 1;
    const value = (name: string, read: (m: Mark) => number | null) => { const rows = new Map<number, Map<number, number>>(); for (const m of marks) { const v = read(m); if (v !== null && Number.isFinite(v)) { if (!rows.has(m.no)) rows.set(m.no, new Map()); rows.get(m.no)!.set(m.visit, v); } } return { name, rows }; };
    const main = value(f.key === 'm_sebum' ? 'Product area' : f.title[0], m => (typeof m.total === 'number' ? Number(m.total) : null)); const beside = f.key === 'm_sebum' ? value('Control area', m => readings(m.scores, ['c1', 'c2', 'c3'])) : null;
    if (!main.rows.size) { out.waiting.push(f); continue; }
    const each = !graded && [main, ...(beside ? [beside] : [])].every(x => [...x.rows.values()].every(z => !z.has(first) || z.get(first)! > 0));
    const series = ({ name, rows }: ReturnType<typeof value>): Series => ({ name, rows, points: visits.flatMap((visit): Point[] => {
      const v = [...rows.values()].flatMap(z => (z.has(visit) ? [z.get(visit)!] : [])); if (!v.length) return []; const pt: Point = { visit, n: v.length, mean: mean(v), sd: sd(v) }; if (visit === first) return [pt];
      const both = [...rows.values()].filter(z => z.has(first) && z.has(visit)); if (!both.length) return [pt]; const a = both.map(z => z.get(first)!), b = both.map(z => z.get(visit)!), ma = mean(a), mb = mean(b);
      const rate = each ? mean(a.map((x, i) => good * (b[i] - x) / x)) * 100 : ma > 0 ? good * (mb - ma) / ma * 100 : null; return [{ ...pt, pairs: both.length, diff: mb - ma, rate, ...beforeAfter(a, b, graded) }]; }) });
    const cleared = f.lesions ? visits.filter(v => v !== first).flatMap((visit): Cleared[] => { const both = [...main.rows.values()].filter(z => z.has(visit) && (z.get(first) ?? 0) > 0); if (!both.length) return []; const fall = both.map(z => (z.get(first)! - z.get(visit)!) / z.get(first)! * 100); const of = (lo: number, hi: number) => fall.filter(x => x >= lo - 1e-9 && x < hi - 1e-9).length; return [{ visit, n: both.length, cleared: of(90, Infinity), much: of(60, 90), some: of(20, 60), none: of(-Infinity, 20) }]; }) : [];
    out.compared.push({ f, dp: f.kind === 'measure' ? (counts ? 1 : dp) : 2, graded, each, cleared, series: [series(main), ...(beside?.rows.size ? [series(beside)] : [])] });
  }
  for (const claim of Object.keys(CLAIMS) as Claim[]) { const own = out.compared.filter(c => c.f.claim === claim); if (!own.length) continue; const ways = own.map(c => { const p = lastPair(c.series[0]); return p ? wayOf(c.f, p) : 'few'; }), better = ways.filter(w => w === 'better').length;
    out.judged.push({ claim, name: CLAIMS[claim], of: own.map(c => c.f), verdict: better === ways.length ? 'shown' : better ? 'partly' : ways.every(w => w === 'few') ? 'few' : 'not' }); }
  /* a reading the team added has no test item of its own to speak for: it is one by itself */
  for (const c of out.compared) if (!c.f.claim && c.f.own && c.f.kind === 'measure') { const p = lastPair(c.series[0]), w = p ? wayOf(c.f, p) : 'few'; out.judged.push({ claim: c.f.key, name: c.f.title[0], of: [c.f], verdict: w === 'better' ? 'shown' : w === 'few' ? 'few' : 'not' }); }
  return out;
}

/** The latest visit of a series that can be set against the first. */
export const lastPair = (s: Series) => [...s.points].reverse().find(p => p.pairs !== undefined);
export type Way = 'better' | 'worse' | 'same' | 'changed' | 'few';
/** What may be said of a change: better, worse or changed only when the test finds it. */
export const wayOf = (f: Instrument, p: Point): Way => (p.p === null || p.p === undefined ? 'few' : p.p >= 0.05 || !p.diff ? 'same' : !f.better ? 'changed' : (p.diff < 0) === (f.better === 'lower') ? 'better' : 'worse');
const DOING: Record<Way, string> = { better: 'an improvement', worse: 'a change for the worse', changed: 'a change', same: 'no change', few: '' };
/** What one row of a table says, visit by visit, in the manner of the laboratories: the direction, the rate, the test. */
export function sentence(c: Compared, s: Series, fig: Pick<Figures, 'first'>): string {
  const pts = s.points.filter(p => p.pairs !== undefined); if (!pts.length) return 'No volunteer has been seen at two visits yet, so nothing can be compared.'; const name = c.f.title[0]; const u = c.f.unit ? ` ${c.f.unit}` : '';
  const one = (p: Point) => { const w = wayOf(c.f, p), test = p.test === 't' ? 'paired t-test' : 'Wilcoxon signed-rank test', moved = !p.diff ? 'did not move' : p.diff > 0 ? 'was higher' : 'was lower';
    const rate = p.rate === null || p.rate === undefined || !p.diff ? '' : c.f.better ? `, an improvement rate of ${p.rate.toFixed(2)}%` : `, a change of ${signed(p.rate)}%`;
    return `At ${day(p.visit, fig.first)} it ${moved}${p.diff ? ` than the baseline by ${Math.abs(p.diff).toFixed(c.dp)}${u}` : ''}${rate}. ${w === 'few' ? ((p.pairs ?? 0) < MIN_PAIRS ? `With fewer than ${MIN_PAIRS} volunteers seen at both visits, no test was done.` : 'Every volunteer changed by the same amount, so no test was done.')
      : w === 'same' ? `The difference was not significant (${test}, P = ${pText(p.p!)}).` : `The difference was ${p.p! < 0.01 ? 'highly significant' : 'significant'} (${test}, P ${/^</.test(pText(p.p!)) ? pText(p.p!) : '= ' + pText(p.p!)})${w === 'worse' ? ', and for the worse' : ''}.`}`; };
  const last = pts[pts.length - 1], w = wayOf(c.f, last); const end = w === 'few' ? '' : w === 'same' ? ` No change in this figure can be claimed after ${last.visit} days of use.${c.f.lesions ? ' There was no significant increase in spots.' : ''}` : ` After ${last.visit} days of use the figure therefore shows ${DOING[w]}.`;
  return `${name}: ${pts.map(one).join(' ')}${end}`;
}

const list = (v: string[]) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} and ${v[v.length - 1]}`);
/** A measurement's name inside a sentence. */
export const low = (f: Instrument) => { const t = f.title[0]; return /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t; };
/** A first wording of the conclusion, from the figures alone; the doctor or assessor makes it their own. */
export function suggest(d: ReportData, fig: Figures, use: string): string {
  const n = d.subjects.length, last = fig.visits[fig.visits.length - 1]; const got: Record<Way, string[]> = { better: [], worse: [], same: [], changed: [], few: [] };
  for (const c of fig.compared) { const p = lastPair(c.series[0]); if (p) { const w = wayOf(c.f, p); got[w].push(`${low(c.f)}${typeof p.rate === 'number' && w !== 'few' ? ` (${c.f.better ? `improvement rate ${p.rate.toFixed(2)}%` : `${signed(p.rate)}%`} at ${day(p.visit, fig.first)})` : ''}`); } }
  const lines = [`In this group of ${n} ${n === 1 ? 'volunteer' : 'volunteers'}, ${d.study.products || 'the product'} was used${use ? ` ${use.trim().replace(/\.$/, '').replace(/^[A-Z](?=[a-z])/, x => x.toLowerCase())}` : ''} for up to ${last} days.`];
  if (got.better.length) lines.push(`Compared with the baseline, a significant improvement was found in ${list(got.better)}.`);
  if (got.same.length) lines.push(`No significant difference was found in ${list(got.same)}.`);
  if (got.worse.length) lines.push(`A significant change for the worse was found in ${list(got.worse)}.`);
  if (got.changed.length) lines.push(`A significant change was found in ${list(got.changed)}.`);
  if (got.few.length) lines.push(`Too few volunteers were seen at both visits to test ${list(got.few)}.`);
  for (const a of fig.agreed) { const at = a.at.length - 1, all = a.rows.map(r => r.at[at]?.pct ?? 0), o = a.rows.find(r => /satisfied/.test(r.q))?.at[at]; lines.push(`In the self-assessment at ${day(a.at[at].visit, fig.first)}, between ${Math.min(...all).toFixed(0)}% and ${Math.max(...all).toFixed(0)}% of the volunteers agreed with each statement${o ? `, and ${o.k} of ${o.n} (${o.pct.toFixed(0)}%) were satisfied overall` : ''}.`); }
  const people = new Set(d.reactions.map(r => r.no)).size; lines.push(d.reactions.length ? `${d.reactions.length} ${d.reactions.length === 1 ? 'reaction was' : 'reactions were'} reported, by ${people} of ${n} volunteers.` : 'No adverse event was reported.');
  const yes = fig.judged.filter(j => j.verdict === 'shown').map(j => j.name.toLowerCase()); if (yes.length) lines.push(`Under the conditions of this study, the figures support the product for: ${list(yes)}.`);
  return lines.join(' ');
}

/** How many visits took place within three days of the plan. */
export function onTime(d: ReportData, fig: Figures): { ok: number; n: number } {
  const seen = new Map<string, string>(); for (const m of d.marks) if (m.rater === 'assessor' || !seen.has(`${m.no}|${m.visit}`)) seen.set(`${m.no}|${m.visit}`, m.on); let ok = 0, n = 0;
  for (const s of d.subjects) for (const v of fig.visits) { const on = seen.get(`${s.no}|${v}`); if (!on) continue; n++; if (Math.abs(Date.parse(on) - Date.parse(s.day0) - v * 864e5) <= 3 * 864e5) ok++; } return { ok, n };
}
/** The photograph of a visit: the newest filed under it, else for the first visit the "before" one. */
export const photoAt = (d: ReportData, no: number, visit: number) => d.photos.filter(p => p.no === no && p.day === visit).sort((a, b) => b.on.localeCompare(a.on))[0];
/** The photographs a new set of this volunteer starts with: like with like where such a set is whole and not in the report yet,
    else the newest of each visit. */
export function shotsFor(d: ReportData, no: number, visits: number[], used: Set<string>): { visit: number; id: string }[] {
  const own = d.photos.filter(p => p.no === no && !used.has(p.id)).sort((a, b) => b.on.localeCompare(a.on)); const whole = photoSetsOf(own, visits, p => p.day).find(s => s.at.size === visits.length);
  return visits.flatMap(visit => { const p = whole ? whole.at.get(visit)![0] : own.find(x => x.day === visit); return p ? [{ visit, id: p.id }] : []; });
}
/** The volunteers who have a photograph at every visit, and for the others the visits without one. */
export function photoSets(d: ReportData, visits: number[]): { no: number; missing: number[] }[] { return d.subjects.map(s => ({ no: s.no, missing: visits.filter(v => !photoAt(d, s.no, v)) })).filter(x => x.missing.length < visits.length); }

/** What the report rests on that is one group without a comparison: said in every report, whatever the doctor adds. */
export function limitsOf(d: ReportData, fig: Figures): string[] {
  const out = [fig.compared.some(c => c.series.length > 1) ? 'Except for skin oil, there was no control area or group: a change may have causes other than the product.' : 'There was no control group: a change may have causes other than the product.'];
  if (d.subjects.length < 30) out.push(`The group was small (${d.subjects.length}), so the figures may not hold for other people.`);
  if (fig.compared.length > 1) out.push('Several measurements were tested, without a correction for testing many at once.');
  if (fig.agreed.length || fig.counted.length) out.push('The volunteers knew which product they used, which can influence what they say about it.');
  return out;
}

export interface Gap { must: boolean; part: 'about' | 'sample' | 'people' | 'tools' | 'method' | 'results' | 'photos' | 'safety' | 'words'; text: string; ms: string }
/** What is still missing. `must`: the report cannot be signed without it (the database asks for the same). */
export function gaps(d: ReportData, b: Body, fig: Figures, all: Instrument[]): Gap[] {
  const out: Gap[] = []; const add = (must: boolean, part: Gap['part'], text: string, ms: string) => { out.push({ must, part, text, ms }); };
  if (!d.subjects.length) add(true, 'people', 'Nobody takes part at this clinic yet', 'Belum ada sesiapa menyertai di klinik ini');
  if (b.objective.trim().length < 10) add(true, 'about', 'The objective', 'Objektif');
  if (!d.study.products.trim() && !b.sample.trim()) add(true, 'sample', 'The name of the sample', 'Nama sampel');
  if (!d.batches.length && !b.batch.trim()) add(true, 'sample', 'The batch of the product', 'Kelompok produk');
  if (!d.study.methodology.trim() && !b.design.trim()) add(false, 'about', 'The design of the study', 'Reka bentuk kajian');
  if (!b.ethics.trim()) add(false, 'people', 'The ethics approval, or why none was needed', 'Kelulusan etika, atau sebab ia tidak diperlukan');
  if (!b.inclusion.trim()) add(false, 'people', 'Who could take part', 'Siapa yang boleh menyertai');
  if (!b.area.trim()) add(false, 'method', 'The test area', 'Kawasan ujian');
  if (!b.use.trim()) add(false, 'method', 'How the product was used', 'Cara produk digunakan');
  if (!b.equipment.length) add(false, 'tools', 'The equipment', 'Peralatan'); else for (const c of fig.compared) if (c.f.device && !b.devices[c.f.key]?.trim()) add(false, 'tools', `The instrument used: ${c.f.title[0]}`, `Alat yang digunakan: ${c.f.title[1]}`);
  if (!fig.compared.some(c => c.series[0].points.length > 1)) add(true, 'results', 'A chart needs one form filled in at two visits', 'Carta memerlukan satu borang yang diisi pada dua lawatan');
  const forms = all.filter(f => d.study.instruments.includes(f.key) && f.kind !== 'check'); const now = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
  let empty = 0; for (const s of d.subjects) for (const v of fig.visits) if (new Date(Date.parse(s.day0 + 'T00:00:00Z') + v * 864e5).toISOString().slice(0, 10) <= now) for (const f of forms) if (formAt(f, v, fig.visits) && !d.marks.some(m => m.no === s.no && m.visit === v && m.form === f.key)) empty++;
  if (empty) add(false, 'results', `${empty} forms of visits that have passed are not filled in`, `${empty} borang bagi lawatan yang sudah berlalu belum diisi`);
  if (d.subjects.length && d.subjects.length < 30) add(false, 'people', `${d.subjects.length} volunteers: the laboratories use 30 or more`, `${d.subjects.length} sukarelawan: makmal menggunakan 30 atau lebih`);
  if (!b.people.length) add(true, 'photos', 'One volunteer\'s photographs, at every visit', 'Gambar seorang sukarelawan, pada setiap lawatan'); else if (b.people.some(p => fig.visits.some(v => !p.shots.some(x => x.visit === v && d.photos.some(f => f.id === x.id && f.no === p.no))))) add(true, 'photos', 'A chosen volunteer has a visit without a photograph', 'Sukarelawan yang dipilih mempunyai lawatan tanpa gambar');
  const mixed = [...new Set(b.people.filter(p => new Set(p.shots.map(x => d.photos.find(f => f.id === x.id)).filter((f): f is Photo => Boolean(f)).map(setKey)).size > 1).map(p => vno(p.no)))]; if (mixed.length) add(false, 'photos', `${mixed.join(', ')}: photographs of different equipment or views cannot be compared`, `${mixed.join(', ')}: gambar daripada peralatan atau pandangan yang berbeza tidak boleh dibandingkan`);
  if (b.people.length && !d.tests && !d.keeps) add(true, 'photos', 'The personal data notice has to say that a signed report keeps photographs (study team)', 'Notis data peribadi perlu menyatakan bahawa laporan yang ditandatangani menyimpan gambar (pasukan kajian)');
  else if (!d.tests && b.people.some(p => p.shots.some(x => d.photos.find(f => f.id === x.id)?.keep === false))) add(true, 'photos', 'A chosen volunteer agreed to an earlier notice, so the report may not keep their photographs', 'Sukarelawan yang dipilih bersetuju dengan notis terdahulu, jadi laporan tidak boleh menyimpan gambarnya');
  const open = d.reactions.filter(r => b.related[r.id] === undefined).length; if (open) add(true, 'safety', `${open} reactions to judge: could the product have caused it`, `${open} tindak balas untuk dinilai: mungkinkah produk menyebabkannya`);
  if (b.conclusion.trim().length < 20) add(true, 'words', 'The conclusion', 'Kesimpulan');
  return out;
}
