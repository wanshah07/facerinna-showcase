import { formAt, type Instrument, type Scores } from './instruments';
import { atLeast, mean, MIN_PAIRS, pairedT, pText, sd, signedRank } from './stats';

/* From the rows of fx_report_data (migration 0059) to the figures, tests and sentences of a study report. Nothing here is
   typed by anybody: a sentence says "significant" only when the test beside it does, and names a change for the worse as one.
   The report is an English document, like the printed record. */
export interface Subject { no: number; id?: string; ticket?: string; age: number | null; gender: string; skin_type: string; products: string[] | null; day0: string; status: string }
export interface Mark { no: number; visit: number; form: string; rater: string; scores: Scores; total: number | null; on: string }
export interface Photo { id: string; no: number; kind: string; day: number | null; on: string; show?: boolean }
export interface Rx { id: string; no: number; visit: number | null; what: string[]; on: string; severity: string | null; action: string[]; outcome: string | null; status: string }
export interface ReportData {
  tests: boolean;
  study: { id: string; code: string; title: string; summary: string; details: string; objective: string; duration: string; methodology: string; ethics: string; sponsors: string; products: string; visits: number[]; instruments: string[] };
  clinic: { id: string; name: string; address: string | null; state: string | null; phone: string | null };
  counts: { joined: number; waiting: number; withdrawn: number; declined: number; completed: number };
  subjects: Subject[]; marks: Mark[]; reactions: Rx[]; batches: { product: string; batch: string; expires_on: string | null; people: number }[]; photos: Photo[];
}
/** A black bar over the eyes: how far down it starts and how high it is, as parts of the picture. */
export type Cover = readonly [top: number, height: number] | null;
export interface Pair { before: string; after: string; coverBefore: Cover; coverAfter: Cover }
export interface Body {
  title: string; objective: string; appearance: string; size: string; batch: string; area: string; use: string; others: string; inclusion: string; exclusion: string; ethics: string;
  devices: Record<string, string>; notes: Record<string, string>; left: string[]; pairs: Pair[]; related: Record<string, number>; discussion: string; limits: string; conclusion: string; prepared: string; preparedRole: string;
}
export const day = (v: number) => `Day ${v}`;
export const vno = (n: number) => `V${String(n).padStart(2, '0')}`;
export const signed = (n: number, dp = 1) => `${n > 0 ? '+' : ''}${n.toFixed(dp)}`;

export interface Point { visit: number; n: number; mean: number; sd: number | null; /** against the first visit, in the people seen at both */ pairs?: number; pct?: number | null; diff?: number; p?: number | null }
export interface Series { name: string; points: Point[]; rows: Map<number, Map<number, number>> }
export interface Compared { f: Instrument; test: string; series: Series[]; dp: number }
export interface Agreed { f: Instrument; visit: number; n: number; rows: { q: string; n: number; k: number; pct: number; p: number | null }[] }
export interface Counted { f: Instrument; visit: number; n: number; rows: { a: string; k: number }[] }
export interface Figures { visits: number[]; compared: Compared[]; agreed: Agreed[]; counted: Counted[]; waiting: Instrument[]; left: Instrument[] }

const readings = (s: Scores, keys: string[]) => { const v = keys.map(k => s[k]).filter((x): x is number => typeof x === 'number'); return v.length ? mean(v) : null; };
export function figures(d: ReportData, body: Pick<Body, 'left'>, all: Instrument[]): Figures {
  const visits = [...new Set(d.study.visits?.length ? d.study.visits : [0])].sort((a, b) => a - b), first = visits[0];
  const here = new Set(d.subjects.map(s => s.no)); const forms = all.filter(f => d.study.instruments.includes(f.key));
  const of = (f: Instrument) => d.marks.filter(m => m.form === f.key && m.rater === f.rater && here.has(m.no) && visits.includes(m.visit));
  const out: Figures = { visits, compared: [], agreed: [], counted: [], waiting: [], left: [] };
  for (const f of forms) {
    const marks = of(f); if (body.left.includes(f.key) && f.kind !== 'check') { if (marks.length) out.left.push(f); continue; }
    if (f.kind === 'check') continue;
    if (f.kind === 'agree' || f.kind === 'answers') {
      const last = Math.max(...marks.map(m => m.visit)); const at = marks.filter(m => m.visit === last); if (!at.length) { out.waiting.push(f); continue; }
      if (f.kind === 'agree') out.agreed.push({ f, visit: last, n: at.length, rows: f.items.map(i => { const v = at.map(m => m.scores[i.k]).filter(x => typeof x === 'number'); const k = v.filter(x => x > 3).length; return { q: i.label[0], n: v.length, k, pct: v.length ? k / v.length * 100 : 0, p: v.length >= MIN_PAIRS ? atLeast(k, v.length, 0.6) : null }; }) });
      else { const i = f.items[0]; if (i.type === 'choice') out.counted.push({ f, visit: last, n: at.length, rows: i.options.map(o => ({ a: o[1][0], k: at.filter(m => m.scores[i.k] === o[0]).length })) }); }
      continue;
    }
    const t = f.kind === 'measure' && f.key !== 'acne_count'; const dp = f.dp ?? 1;
    const series = (name: string, value: (m: Mark) => number | null): Series => {
      const rows = new Map<number, Map<number, number>>(); for (const m of marks) { const v = value(m); if (v !== null && Number.isFinite(v)) { if (!rows.has(m.no)) rows.set(m.no, new Map()); rows.get(m.no)!.set(m.visit, v); } }
      const points = visits.flatMap((visit): Point[] => { const v = [...rows.values()].flatMap(r => (r.has(visit) ? [r.get(visit)!] : [])); if (!v.length) return [];
        const pt: Point = { visit, n: v.length, mean: mean(v), sd: sd(v) }; if (visit === first) return [pt];
        const both = [...rows.values()].filter(r => r.has(first) && r.has(visit)); const a = both.map(r => r.get(first)!), b = both.map(r => r.get(visit)!); if (!both.length) return [pt];
        const ma = mean(a), mb = mean(b); return [{ ...pt, pairs: both.length, diff: mb - ma, pct: ma > 0 ? (mb - ma) / ma * 100 : null, p: t ? pairedT(a, b) : signedRank(a, b) }]; });
      return { name, points, rows };
    };
    const main = series(f.key === 'm_sebum' ? 'Product area' : f.title[0], m => (typeof m.total === 'number' ? Number(m.total) : null)); if (!main.points.length) { out.waiting.push(f); continue; }
    const beside = f.key === 'm_sebum' ? series('Area without the product', m => readings(m.scores, ['c1', 'c2', 'c3'])) : null;
    out.compared.push({ f, dp: t ? dp : f.kind === 'measure' ? 1 : 2, test: t ? 'paired t-test' : 'Wilcoxon signed-rank test', series: beside?.points.length ? [main, beside] : [main] });
  }
  return out;
}

/** The latest visit of a series that can be set against the first. */
export const lastPair = (s: Series) => [...s.points].reverse().find(p => p.pairs !== undefined);
export type Way = 'better' | 'worse' | 'same' | 'changed' | 'few';
/** What may be said of a change: better, worse or changed only when the test finds it. */
export const wayOf = (f: Instrument, p: Point): Way => (p.p === null || p.p === undefined ? 'few' : p.p >= 0.05 || !p.diff ? 'same' : !f.better ? 'changed' : (p.diff < 0) === (f.better === 'lower') ? 'better' : 'worse');
export function sentence(c: Compared, s: Series, p: Point): string {
  const base = s.points[0]; const u = c.f.unit ? ` ${c.f.unit}` : ''; const all = [...s.rows.values()].filter(r => r.has(base.visit) && r.has(p.visit));
  const a = mean(all.map(r => r.get(base.visit)!)), b = mean(all.map(r => r.get(p.visit)!));
  const how = `In the ${p.pairs} ${p.pairs === 1 ? 'volunteer' : 'volunteers'} seen at both visits, the mean ${b === a ? 'stayed at' : `${b > a ? 'rose' : 'fell'} from`} ${a.toFixed(c.dp)}${u}${b === a ? '' : ` at ${day(base.visit)} to ${b.toFixed(c.dp)}${u} at ${day(p.visit)}`}${p.pct !== null && p.pct !== undefined && b !== a ? ` (${signed(p.pct)}%)` : ''}.`;
  const test = p.p === null || p.p === undefined ? '' : `(${c.test}, p ${/^</.test(pText(p.p)) ? pText(p.p) : '= ' + pText(p.p)})`;
  const says: Record<Way, string> = {
    better: `The improvement was statistically significant ${test}.`, worse: `The change was statistically significant, and for the worse ${test}.`, changed: `The change was statistically significant ${test}.`,
    same: `The difference was not statistically significant ${test}, so no change can be claimed from it.`,
    few: (p.pairs ?? 0) < MIN_PAIRS ? `With fewer than ${MIN_PAIRS} volunteers seen at both visits, no statistical test was done.` : 'Every volunteer changed by the same amount, so no statistical test was done.' };
  return `${how} ${says[wayOf(c.f, p)]}`;
}

const list = (v: string[]) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} and ${v[v.length - 1]}`);
/** A first wording of the conclusion, from the figures alone; the doctor makes it their own. */
export function suggest(d: ReportData, fig: Figures, use: string): string {
  const n = d.subjects.length, last = fig.visits[fig.visits.length - 1]; const got: Record<Way, string[]> = { better: [], worse: [], same: [], changed: [], few: [] };
  for (const c of fig.compared) { const p = lastPair(c.series[0]); if (p) got[wayOf(c.f, p)].push(`${c.f.title[0].toLowerCase().replace(/\btewl\b/, 'TEWL').replace(/\bra\b/, 'Ra').replace(/mmasi/, 'mMASI')}${p.pct !== null && p.pct !== undefined ? ` (${signed(p.pct)}% at ${day(p.visit)})` : ''}`); }
  const lines = [`Under the conditions of this study, ${n} ${n === 1 ? 'volunteer' : 'volunteers'} used ${d.study.products || 'the product'}${use ? ` ${use.trim().replace(/\.$/, '').replace(/^[A-Z](?=[a-z])/, x => x.toLowerCase())}` : ''} for up to ${last} days.`];
  if (got.better.length) lines.push(`Compared with the first visit, a statistically significant improvement was found in ${list(got.better)}.`);
  if (got.same.length) lines.push(`No statistically significant difference was found in ${list(got.same)}.`);
  if (got.worse.length) lines.push(`A statistically significant change for the worse was found in ${list(got.worse)}.`);
  if (got.changed.length) lines.push(`A statistically significant change was found in ${list(got.changed)}.`);
  if (got.few.length) lines.push(`Too few volunteers were seen at both visits to test ${list(got.few)}.`);
  for (const a of fig.agreed) { const o = a.rows.find(r => /satisfied/.test(r.q)); if (o?.n) lines.push(`${o.k} of ${o.n} volunteers (${o.pct.toFixed(0)}%) agreed that they were satisfied with the product overall.`); }
  const people = new Set(d.reactions.map(r => r.no)).size;
  lines.push(d.reactions.length ? `${d.reactions.length} ${d.reactions.length === 1 ? 'reaction was' : 'reactions were'} reported, by ${people} of ${n} volunteers.` : 'No reaction to the product was reported.');
  return lines.join(' ');
}

/** What the report rests on that is one group without a comparison: said in every report, whatever the doctor adds. */
export function limitsOf(d: ReportData, fig: Figures): string[] {
  const out = [fig.compared.some(c => c.series.length > 1) ? 'Except for skin oil, there was no comparison area or group: a change may have causes other than the product.' : 'There was no comparison group: a change may have causes other than the product.'];
  if (d.subjects.length < 30) out.push(`The group was small (${d.subjects.length}), so the figures may not hold for other people.`);
  if (fig.compared.length > 1) out.push('Several measurements were tested, without a correction for testing many at once.');
  if (fig.agreed.length || fig.counted.length) out.push('The volunteers knew which product they used, which can influence what they say about it.');
  return out;
}

export interface Gap { must: boolean; part: 'about' | 'people' | 'method' | 'results' | 'photos' | 'safety' | 'words'; text: string; ms: string }
/** What is still missing. `must`: the report cannot be signed without it (the database asks for the same). */
export function gaps(d: ReportData, b: Body, fig: Figures, all: Instrument[]): Gap[] {
  const out: Gap[] = []; const add = (must: boolean, part: Gap['part'], text: string, ms: string) => { out.push({ must, part, text, ms }); };
  if (!d.subjects.length) add(true, 'people', 'Nobody takes part at this clinic yet', 'Belum ada sesiapa menyertai di klinik ini');
  if (b.objective.trim().length < 10) add(true, 'about', 'The objective', 'Objektif');
  if (!d.batches.length && !b.batch.trim()) add(true, 'about', 'The batch of the product', 'Kelompok produk');
  if (!b.ethics.trim()) add(false, 'people', 'The ethics approval, or why none was needed', 'Kelulusan etika, atau sebab ia tidak diperlukan');
  if (!b.inclusion.trim()) add(false, 'people', 'Who could take part', 'Siapa yang boleh menyertai');
  if (!b.area.trim()) add(false, 'method', 'The test area', 'Kawasan ujian');
  if (!b.use.trim()) add(false, 'method', 'How the product was used', 'Cara produk digunakan');
  for (const c of fig.compared) if (c.f.device && !b.devices[c.f.key]?.trim()) add(false, 'method', `The instrument used: ${c.f.title[0]}`, `Alat yang digunakan: ${c.f.title[1]}`);
  if (!fig.compared.some(c => c.series[0].points.length > 1)) add(true, 'results', 'A chart needs one form filled in at two visits', 'Carta memerlukan satu borang yang diisi pada dua lawatan');
  const forms = all.filter(f => d.study.instruments.includes(f.key) && f.kind !== 'check'); const now = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
  let empty = 0; for (const s of d.subjects) for (const v of fig.visits) if (new Date(Date.parse(s.day0 + 'T00:00:00Z') + v * 864e5).toISOString().slice(0, 10) <= now) for (const f of forms) if (formAt(f, v, fig.visits) && !d.marks.some(m => m.no === s.no && m.visit === v && m.form === f.key)) empty++;
  if (empty) add(false, 'results', `${empty} forms of visits that have passed are not filled in`, `${empty} borang bagi lawatan yang sudah berlalu belum diisi`);
  if (!b.pairs.length) add(true, 'photos', 'A pair of photographs, before and after', 'Sepasang gambar, sebelum dan selepas');
  const open = d.reactions.filter(r => b.related[r.id] === undefined).length; if (open) add(true, 'safety', `${open} reactions to judge: could the product have caused it`, `${open} tindak balas untuk dinilai: mungkinkah produk menyebabkannya`);
  if (b.conclusion.trim().length < 20) add(true, 'words', 'The conclusion', 'Kesimpulan');
  return out;
}
