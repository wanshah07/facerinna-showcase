import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, CircleDashed, Pencil } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { curLang, useLang, z, two } from '../lib/i18n';
import { complete as isComplete, formAt, visitName, type Instrument, type Item, type L, type Scores } from '../lib/instruments';
import { OWN_NOTE, useForms } from '../lib/forms';
import { AGREE_STEPS } from '../lib/reportForms';
import { Badge, Note, Spinner, fmtDate } from './ui';
import { Guide } from './ui/choices';
import { formSaved } from '../lib/reactions';
import GradeTrail, { ReasonField } from './GradeTrail';
import { useTrail } from '../lib/recordTrail';
import { todayHere, visitOn } from '../lib/visits';
import { useAppointments } from '../lib/clinicDay';

interface Row { id: string; visit: number; instrument: string; rater: 'patient' | 'assessor'; scores: Scores; total: number | null; note: string; done_on: string; updated_at: string }

/** The visits of a case study, one at a time (Day 0, Day 14 ...), with the forms due at each. `rater` is who is
    looking: a patient fills in the patient forms, the study team the assessor forms; each sees the other's
    answers but cannot change them. The database enforces the same. */
export default function Assessments({ enrolmentId, visits, instruments, startedOn, rater, canWrite, start }:
  { enrolmentId: string; visits: number[]; instruments: string[]; startedOn: string | null; rater: 'patient' | 'assessor'; canWrite: boolean; start?: { visit: number; form: string } }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tx = two;
  const [rows, setRows] = useState<Row[] | null>(null); const [err, setErr] = useState('');
  const days = useMemo(() => [...new Set(visits.length ? visits : [0])].sort((a, b) => a - b), [visits]);
  const { forms: all, asked } = useForms();
  const forms = useMemo(() => all.filter(i => instruments.includes(i.key)), [all, instruments]);
  const today = todayHere(); const times = useAppointments(enrolmentId);
  /* open on the visit that is due: the last one whose day has come */
  const due = useMemo(() => { let d = days[0]; for (const x of days) { const on = visitOn(startedOn, x, times); if (on && on <= today) d = x; } return d; }, [days, startedOn, today, times]);
  const [visit, setVisit] = useState(due); const [edit, setEdit] = useState<string | null>(null);
  useEffect(() => { setVisit(due); }, [due]);
  /* after the last own form of a visit is saved, the panel moves on to the next visit and says so */
  const [moved, setMoved] = useState<{ from: number; to: number | null } | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('fx_assessments').select('id,visit,instrument,rater,scores,total,note,done_on,updated_at').eq('enrolment_id', enrolmentId);
    if (error) { setErr(message(error)); return null; }
    setRows(data as Row[]); return data as Row[];
  }, [enrolmentId]);
  useEffect(() => { void load(); }, [load]);
  /* asked for from Home: that form, open and in view */
  const ready = rows !== null && forms.length > 0; const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!start || !ready) return; setVisit(start.visit); setEdit(rows!.some(r => r.visit === start.visit && r.instrument === start.form && r.rater === rater) ? null : start.form); const t = setTimeout(() => box.current?.querySelector(`[data-form="${start.form}"]`)?.scrollIntoView({ block: 'start' }), 120); return () => clearTimeout(t); }, [start, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const trail = useTrail(enrolmentId, rows);   // the earlier values of changed forms; null where the database keeps none yet

  if (!asked && instruments.some(k => k.startsWith('x_'))) return <Spinner label={ms ? 'Memuatkan' : z('Loading')} />;
  if (!forms.length) return <p className="text-sm text-ink-soft">{rater === 'patient' ? (ms ? 'Tiada borang penilaian untuk kajian ini.' : z('This study has no assessment forms.')) : ms ? 'Tiada borang penilaian ditanda untuk kajian ini. Tandakannya di bawah Sunting.' : z('No assessment forms are ticked for this study. Tick them under Edit.')}</p>;
  if (err && !rows) return <Note tone="error">{err}</Note>;
  if (!rows) return <Spinner label={ms ? 'Memuatkan' : z('Loading')} />;
  const got = (v: number, key: string, who: Row['rater']) => rows.find(r => r.visit === v && r.instrument === key && r.rater === who);
  const mineAt = (v: number) => forms.filter(f => f.rater === rater && formAt(f, v, days)); const here = forms.filter(f => formAt(f, visit, days) || got(visit, f.key, f.rater));
  /* the answer to the same form at the last visit before this one, for reference beside it: never filled in for them */
  const before = (v: number, f: Instrument) => { for (const d of [...days].reverse()) if (d < v) { const r = got(d, f.key, f.rater); if (r) return r; } return undefined; };
  const doneAt = (v: number) => mineAt(v).filter(f => got(v, f.key, rater)).length;

  return (
    <div ref={box} className="grid gap-3" data-testid="assessments">
      {/* the visits, in order: where the patient is in the study */}
      <ol className="flex gap-1.5 overflow-x-auto pb-1" aria-label={ms ? 'Lawatan' : z('Visits')} data-testid="visits">
        {days.map(d => { const on = visitOn(startedOn, d, times); const all = mineAt(d).length, n = doneAt(d); const state = all > 0 && n === all ? 'done' : on && on <= today ? 'due' : 'later';
          return (
            <li key={d}><button type="button" onClick={() => { setVisit(d); setEdit(null); setMoved(null); }} aria-current={d === visit ? 'step' : undefined} data-visit={d} data-state={state}
              className={`flex min-w-[7.5rem] flex-col items-start rounded-xl border px-3 py-2 text-left transition ${d === visit ? 'border-brand-deep bg-brand-soft' : 'border-line bg-white hover:border-brand'}`}>
              <span className="flex items-center gap-1.5 text-sm font-semibold">{state === 'done' ? <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden /> : <CircleDashed className={`h-4 w-4 ${state === 'due' ? 'text-amber-600' : 'text-ink-mute'}`} aria-hidden />}{visitName(d, ms)}</span>
              <span className="text-xs text-ink-soft">{on ? fmtDate(on) : (ms ? 'Tarikh belum ditetapkan' : z('Date not set'))}</span>
              {all > 0 && <span className="text-[0.6875rem] text-ink-mute">{n}/{all} {ms ? 'borang' : z(all === 1 ? 'form' : 'forms')}</span>}
            </button></li>); })}
      </ol>
      {err && <Note tone="error">{err}</Note>}
      {moved && <div data-testid="visit-moved"><Note tone="ok">{movedText(moved, moved.to === null ? null : visitOn(startedOn, moved.to, times), today, ms)}</Note></div>}
      <ul className="grid gap-2">
        {here.map(f => { const row = got(visit, f.key, f.rater); const prev = before(visit, f); const own = f.rater === rater; const editing = edit === f.key;
          return (
            <li key={f.key} className="scroll-mt-36 rounded-xl border border-line bg-white p-3" data-form={f.key} data-rater={f.rater}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0"><p className="font-semibold">{tx(f.title)}</p>
                  <p className="text-xs text-ink-mute">{f.rater === 'patient' ? (ms ? 'Diisi oleh peserta' : z('Filled in by the participant')) : (ms ? 'Diisi oleh penilai' : z('Filled in by the assessor'))}{f.own ? ` · ${tx(OWN_NOTE)}` : ''}{row ? ` · ${fmtDate(row.done_on)}` : ''}</p></div>
                <div className="flex items-center gap-2">
                  {row && <Result f={f} row={row} tx={tx} />}
                  {own && canWrite && !editing && <button type="button" className={row ? 'btn-ghost min-h-[2.75rem] !px-4 !py-1.5 text-sm' : 'btn min-h-[2.75rem] !px-4 !py-1.5 text-sm'} onClick={() => setEdit(f.key)}>{row ? <><Pencil className="h-3.5 w-3.5" aria-hidden />{ms ? 'Ubah' : z('Change')}</> : (ms ? 'Isi' : z('Fill in'))}</button>}
                  {!row && !(own && canWrite) && <Badge>{ms ? 'Belum diisi' : z('Not filled in yet')}</Badge>}
                </div>
              </div>
              {prev && <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-soft" data-testid="previous-result"><span>{visitName(prev.visit, ms)}:</span><Result f={f} row={prev} tx={tx} /></p>}
              {editing && <Form f={f} row={row} tx={tx} ms={ms} askWhy={Boolean(row) && f.rater === 'assessor' && trail !== null} onCancel={() => setEdit(null)} onSave={async (scores, total, note, why) => {
                const { error } = await supabase.from('fx_assessments').upsert({ enrolment_id: enrolmentId, visit, instrument: f.key, rater: f.rater, scores, total, note, done_on: today, ...(why ? { change_reason: why } : {}) }, { onConflict: 'enrolment_id,visit,instrument,rater' });
                if (error) return message(error);
                setEdit(null);
                formSaved(enrolmentId, f.flag?.(scores) === true, Boolean(row && f.flag?.(row.scores)));
                const fresh = await load();
                /* all of this person's forms for the visit are in: on to the next visit, or, after the last one, say it is complete */
                const inAt = (d: number) => mineAt(d).every(x => fresh!.some(r => r.visit === d && r.instrument === x.key && r.rater === rater));
                if (fresh && inAt(visit)) {
                  const next = days.find(d => d > visit && !inAt(d));
                  if (next !== undefined) { setMoved({ from: visit, to: next }); setVisit(next); } else if (visit === days[days.length - 1]) setMoved({ from: visit, to: null });
                }
                return '';
              }} />}
              {row && !editing && row.note && <p className="mt-2 whitespace-pre-wrap text-sm text-ink-soft">{row.note}</p>}
              {trail && !editing && <GradeTrail f={f} tx={tx} items={trail.filter(h => h.visit === visit && h.instrument === f.key && h.rater === f.rater)} result={h => <Result f={f} row={h} tx={tx} />} />}
            </li>); })}
      </ul>
    </div>
  );
}

/** What is said when the panel moves on: which visit is complete, and when the next one is. */
function movedText(m: { from: number; to: number | null }, on: string | null, today: string, ms: boolean): string {
  const done = ms ? `${visitName(m.from, true)} selesai.` : curLang() === 'zh' ? `${visitName(m.from)}已完成。` : `${visitName(m.from)} is complete.`;
  if (m.to === null) return `${done} ${ms ? 'Itulah lawatan terakhir. Terima kasih.' : z('That was the last visit. Thank you.')}`;
  const when = on ? `, ${fmtDate(on)}` : '';
  const next = ms ? `Seterusnya: ${visitName(m.to, true)}${when}.` : curLang() === 'zh' ? `下一次：${visitName(m.to)}${when}。` : `Next: ${visitName(m.to)}${when}.`;
  return `${done} ${next}${on && on > today ? ` ${ms ? 'Isi borang di bawah apabila hari itu tiba.' : z('Fill in the forms below when that day comes.')}` : ''}`;
}

function Result({ f, row, tx }: { f: Instrument; row: Pick<Row, 'scores' | 'total'>; tx: (l: L) => string }) {
  const band = row.total !== null && f.band ? f.band(Number(row.total)) : null; const flag = f.flag?.(row.scores); const says = f.says?.(row.scores);
  /* a single choice reads better as its own words than as a number */
  const one = f.items.length === 1 && f.items[0].type === 'choice' ? f.items[0].options.find(o => o[0] === row.scores[f.items[0].k]) : null;
  return (
    <span className="flex items-center gap-1.5 text-sm" data-result>
      {flag && <AlertTriangle className="h-4 w-4 text-rose-600" aria-label={two(['Needs attention', 'Perlu perhatian'])} />}
      {one ? <span className="max-w-[16rem] truncate font-semibold" title={tx(one[1])}>{tx(one[1])}</span>
        : says ? <Badge tone={says[0]}>{tx(says[1])}</Badge>
        : row.total !== null && <span className="font-semibold tabular-nums">{Number(row.total)}{f.unit ? <span className="font-normal text-ink-mute"> {f.unit}</span> : null}{f.max ? <span className="font-normal text-ink-mute"> / {f.max}</span> : null}</span>}
      {band && <Badge tone={/severe|teruk/i.test(band[0]) ? 'red' : /moderate/i.test(band[0]) ? 'amber' : 'green'}>{tx(band)}</Badge>}
    </span>
  );
}

/** A figure as it is typed: with a point or a comma, cut to the decimals the form keeps. Empty is "not measured", never 0. */
function Figure({ id, value, dp, required, onChange }: { id: string; value?: number; dp: number; required: boolean; onChange: (n: number | undefined) => void }) {
  const [t, setT] = useState(value === undefined ? '' : String(value));
  return <input id={id} className="field !w-32 !py-2 tabular-nums" inputMode={dp ? 'decimal' : 'numeric'} autoComplete="off" maxLength={9} data-required={required || undefined} value={t}
    onChange={e => { const v = e.target.value.replace(',', '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'); setT(v); const n = v === '' || v === '.' ? NaN : Number(Number(v).toFixed(dp)); onChange(Number.isFinite(n) ? n : undefined); }}
    onBlur={() => { if (value !== undefined) setT(String(value)); }} />;
}

/** What each number of a rating stands for, as a note under the circles: the answers of the question itself, or the ranges the
    form names (0 none, 1 to 2 mild). A scale also says what its two ends are. */
type Step = { from: number; to: number; says: string };
function stepsOf(f: Instrument, i: Item, tx: (l: L) => string): Step[] {
  if (i.type === 'choice') return [...i.options].sort((a, b) => a[0] - b[0]).map(o => ({ from: o[0], to: o[0], says: tx(o[1]).replace(/^\d+\s*[:：]\s*/, '') }));
  if (i.type !== 'scale') return [];
  if (f.kind === 'agree') return AGREE_STEPS.map(([n, l]) => ({ from: n, to: n, says: tx(l) }));
  const ends = [i.lo[0] && { from: i.min, to: i.min, says: tx(i.lo) }, i.hi[0] && { from: i.max, to: i.max, says: tx(i.hi) }].filter((x): x is Step => Boolean(x)); if (!f.band || f.items.length > 1) return ends;
  const out: Step[] = []; for (let n = i.min; n <= i.max; n++) { const b = f.band(n); if (!b) return ends; const says = tx(b), last = out[out.length - 1]; if (last?.says === says) last.to = n; else out.push({ from: n, to: n, says }); } return out;
}
/** An answer with, on the same line where there is room, what goes with it: Save and Cancel of a form with one question. */
const Beside = ({ side, wide, children }: { side?: ReactNode; /** what the answer would like, in rem */ wide?: number; children: ReactNode }) => (side ? <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><div className="min-w-0 max-w-full" style={wide ? { flex: `0 1 ${wide}rem` } : undefined}>{children}</div>{side}</div> : <>{children}</>);
/** The answer to one question in words, for the line it folds into. */
function answerText(f: Instrument, i: Item, v: number, tx: (l: L) => string, ms: boolean): string {
  if (i.type === 'yesno') return v ? (ms ? 'Ya' : z('Yes')) : (ms ? 'Tidak' : z('No')); const at = stepsOf(f, i, tx).find(x => v >= x.from && v <= x.to); return at && at.says !== String(v) ? `${v} · ${at.says}` : String(v);
}
/* one question at a time, or all of them: remembered on this device */
const FOLD = 'fx.forms.all'; const allOpen = () => { try { return localStorage.getItem(FOLD) === '1'; } catch { return false; } };
/** A question answered with a number: a row of circles, and under it what the numbers mean. Pressing the words picks their number too. */
function Rating({ id, f, i, value, tx, onPick, side }: { id: string; f: Instrument; i: Item; value?: number; tx: (l: L) => string; onPick: (n: number) => void; side?: ReactNode }) {
  const steps = stepsOf(f, i, tx); const all = i.type === 'choice' ? steps.map(x => x.from) : i.type === 'scale' ? Array.from({ length: i.max - i.min + 1 }, (_, n) => n + i.min) : []; const at = (n: number) => steps.find(x => n >= x.from && n <= x.to); const ends = i.type === 'scale' && f.kind !== 'agree'; const long = steps.some(x => x.says.length > 26);
  return (
    <div>
      <Beside side={side} wide={all.length * 3.125}><div className="flex min-w-0 gap-1 sm:gap-1.5" style={{ width: `min(100%, ${all.length * 3.125}rem)` }} role="radiogroup" aria-label={tx(i.label)} aria-describedby={!ends || steps.length > 2 ? `${id}-n` : undefined} id={id}>
        {all.map(n => <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={at(n) ? `${n}: ${at(n)!.says}` : String(n)} onClick={() => onPick(n)} data-value={n}
          className={`grid h-11 min-w-0 max-w-[2.75rem] flex-1 place-items-center rounded-full border text-sm font-bold tabular-nums transition ${value === n ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white text-ink hover:border-brand'}`}>{n}</button>)}
      </div></Beside>
      {ends && <p className="mt-1 flex max-w-[34rem] justify-between gap-3 text-xs text-ink-mute"><span>{i.min}{i.lo[0] && `: ${tx(i.lo)}`}</span><span className="text-right">{i.max}{i.hi[0] && `: ${tx(i.hi)}`}</span></p>}
      {(!ends || steps.length > 2) && <ul id={`${id}-n`} className={`mt-1.5 text-xs leading-snug text-ink-soft ${long ? 'grid gap-0.5' : 'flex flex-wrap gap-x-3 gap-y-0.5'}`} data-note>
        {steps.map(x => { const on = value !== undefined && value >= x.from && value <= x.to; return <li key={x.from} className={`flex gap-1.5 rounded px-1 py-0.5 ${on ? 'bg-brand-soft font-semibold text-ink' : ''} ${x.from === x.to ? 'cursor-pointer hover:bg-brand-soft' : ''}`} onClick={x.from === x.to ? () => onPick(x.from) : undefined} data-on={on || undefined}><b className="shrink-0 tabular-nums">{x.from === x.to ? x.from : `${x.from}-${x.to}`}</b><span>{x.says}</span></li>; })}
      </ul>}
    </div>);
}

function Form({ f, row, tx, ms, askWhy, onSave, onCancel }: { f: Instrument; row?: Row; tx: (l: L) => string; ms: boolean; askWhy: boolean; onSave: (s: Scores, total: number | null, note: string, why: string) => Promise<string>; onCancel: () => void }) {
  const [s, setS] = useState<Scores>(row?.scores ?? {}); const [note, setNote] = useState(row?.note ?? ''); const mine = f.rater === 'patient';
  const [noteOpen, setNoteOpen] = useState(Boolean(row?.note)); const left = f.items.filter(i => typeof s[i.k] !== 'number' && !(i.type === 'number' && i.optional)).length; const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const total = f.total ? f.total(s) : null; const band = total !== null && f.band ? f.band(total) : null;
  const complete = isComplete(f, s); const wrong = f.items.find(i => i.type === 'number' && typeof s[i.k] === 'number' && (s[i.k] < i.min || s[i.k] > i.max));
  /* a saved grade that is really being changed: why */
  const [why, setWhy] = useState(''); const asks = askWhy && row !== undefined && (note.trim() !== row.note || f.items.some(i => s[i.k] !== row.scores[i.k]));
  async function submit(e: FormEvent) {
    e.preventDefault(); if (wrong && wrong.type === 'number') { setErr(`${tx(wrong.label)}: ${ms ? `antara ${wrong.min} dan ${wrong.max}` : z(`between ${wrong.min} and ${wrong.max}`)}.`); return; } if (!complete) { setAgain(null); setErr(ms ? 'Sila jawab setiap soalan.' : z('Please answer every question.')); return; }
    if (asks && !why.trim()) { setErr(ms ? 'Sila tulis sebab perubahan ini.' : z('Please write why you are changing it.')); return; }
    setBusy(true); setErr(''); const m = await onSave(s, total, note.trim(), asks ? why.trim() : ''); setBusy(false); if (m) setErr(m);
  }
  /* a question that is answered folds into one line and the next one opens; pressing the line opens it again. Figures that are
     typed stay as they are. "Show every question" turns the folding off. */
  const many = f.items.length > 1; const [every, setEvery] = useState(allOpen); const [again, setAgain] = useState<string | null>(null); const box = useRef<HTMLFormElement>(null);
  const has = (i: Item) => typeof s[i.k] === 'number'; const now = !many || every ? null : again ?? f.items.find(i => i.type !== 'number' && !has(i))?.k ?? '';
  const shows = (i: Item) => now === null || i.type === 'number' || now === i.k;
  const answer = (k: string, n: number) => { setS(v => ({ ...v, [k]: n })); setAgain(null); if (many && !every) setTimeout(() => { if (document.activeElement && document.activeElement !== document.body) return; (box.current?.querySelector<HTMLElement>('[data-now]') ?? box.current?.querySelector<HTMLElement>('button.btn'))?.focus({ preventScroll: true }); }, 30); };
  const flip = () => { const v = !every; setEvery(v); setAgain(null); try { localStorage.setItem(FOLD, v ? '1' : '0'); } catch { /* not kept */ } };
  const buttons = <div className="flex shrink-0 gap-2" data-testid="form-buttons"><button className="btn !py-2" disabled={busy}>{ms ? 'Simpan' : z('Save')}</button><button type="button" className="btn-ghost !py-2" onClick={onCancel}>{ms ? 'Batal' : z('Cancel')}</button></div>;
  const ask = (i: Item) => { const id = `as-${f.key}-${i.k}`, side = many ? undefined : buttons;
    if (i.type === 'scale' || i.type === 'choice') return <Rating id={id} f={f} i={i} value={s[i.k]} tx={tx} side={side} onPick={n => answer(i.k, n)} />;
    if (i.type === 'number') return <Beside side={side}><div className="flex items-center gap-2"><Figure id={id} value={s[i.k]} dp={i.dp} required={!i.optional} onChange={n => setS(v => { const x = { ...v }; if (n === undefined) delete x[i.k]; else x[i.k] = n; return x; })} />
      <span className="text-sm text-ink-soft">{i.unit}{i.optional ? `${i.unit ? ' ' : ''}(${ms ? 'pilihan' : z('optional')})` : ''}</span></div></Beside>;
    return <Beside side={side}><div className="flex gap-2" role="radiogroup" aria-label={tx(i.label)} id={id}>
      {([[0, ms ? 'Tidak' : z('No')], [1, ms ? 'Ya' : z('Yes')]] as const).map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={s[i.k] === v} onClick={() => answer(i.k, v)} data-value={v}
          className={`min-h-[2.75rem] min-w-[4.5rem] rounded-full border px-4 py-1.5 text-sm font-semibold ${s[i.k] === v ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white'}`}>{l}</button>))}</div></Beside>; };
  const typed = f.items.every(i => i.type === 'number');
  return (
    <form ref={box} onSubmit={submit} className="mt-3 grid gap-3 border-t border-line pt-3">
      {mine && <Guide>{ms ? `Kurang seminit: ${f.items.length} soalan, setiap satu hanya perlu ditekan. Tiada jawapan yang salah. Untuk mengubah jawapan, tekan jawapan lain; selepas disimpan, tekan Ubah.` : z(`Under a minute: ${f.items.length} ${f.items.length === 1 ? 'question' : 'questions'}, each one a tap. There are no wrong answers. To change an answer, tap another one; after saving, press Change.`)}</Guide>}
      {(f.about[0] || (many && !typed)) && <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">{f.about[0] && <p className="min-w-0 flex-1 basis-64 text-sm text-ink-soft">{tx(f.about)}</p>}
        {many && !typed && <button type="button" className="link text-sm text-brand-deep" aria-pressed={every} onClick={flip} data-testid="form-fold">{every ? (ms ? 'Sembunyikan soalan yang dijawab' : z('Hide answered questions')) : (ms ? 'Tunjukkan semua soalan' : z('Show every question'))}</button>}</div>}
      <div className={typed && many ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'grid max-w-3xl gap-2'}>
        {f.items.map(i => shows(i) ? (
          <div key={i.k} className={`min-w-0 ${many && !typed ? 'rounded-xl border border-line bg-white p-3 outline-none' : ''} ${now === i.k ? '!border-brand' : ''}`} data-item={i.k} data-now={now === i.k || undefined} tabIndex={now === i.k ? -1 : undefined}>
            {i.type === 'number' ? <label className="label" htmlFor={`as-${f.key}-${i.k}`}>{tx(i.label)}</label> : <p className="label">{tx(i.label)}</p>}{ask(i)}
          </div>) : (
          <button key={i.k} type="button" className="flex min-h-[2.75rem] w-full min-w-0 items-center gap-3 rounded-xl border border-line bg-white px-3 py-1.5 text-left text-sm transition hover:border-brand" aria-expanded={false} onClick={() => setAgain(i.k)} data-fold={i.k}>
            <span className={`min-w-0 flex-1 break-words ${has(i) ? '' : 'text-ink-mute'}`}>{tx(i.label)}</span>{has(i) && <b className="max-w-[55%] shrink-0 truncate text-brand-deep" data-answer>{answerText(f, i, s[i.k], tx, ms)}</b>}<ChevronDown className="h-4 w-4 shrink-0 text-ink-mute" aria-hidden /></button>))}
      </div>
      {!noteOpen ? null :
      <div className="max-w-3xl"><label className="label" htmlFor={`as-${f.key}-note`}>{ms ? 'Catatan (pilihan)' : z('Note (optional)')}</label>
        <textarea id={`as-${f.key}-note`} className="field !py-2" rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} placeholder={f.rater === 'patient' ? (ms ? 'cth. Lebih gatal pada waktu malam' : z('e.g. Itchier at night')) : ms ? 'cth. Dinilai di bawah cahaya yang sama seperti Hari 0' : z('e.g. Assessed under the same light as Day 0')} /></div>}
      <p className="text-[0.6875rem] leading-snug text-ink-mute">{f.own ? tx(OWN_NOTE) : f.source}</p>
      {asks && <ReasonField id={`as-${f.key}-why`} value={why} onChange={setWhy} />}
      {err && <Note tone="error">{err}</Note>}
      <div className={many ? 'sticky bottom-0 z-10 [.fx-win_&]:-bottom-4 sm:[.fx-win_&]:-bottom-5 -mx-3 -mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-b-xl border-t border-line bg-white px-3 py-2' : 'flex flex-wrap items-center gap-x-4 gap-y-1'}>
        {many && total !== null && <p className="text-sm" data-testid="form-total"><span className="text-ink-soft">{f.kind === 'measure' && f.key !== 'acne_count' ? (ms ? 'Min' : z('Mean')) : (ms ? 'Skor' : z('Score'))}: </span><b className="tabular-nums">{total}</b>{f.unit ? ` ${f.unit}` : ''}{f.max ? <span className="text-ink-mute"> / {f.max}</span> : null}{band ? ` · ${tx(band)}` : ''}</p>}
        {left > 0 && many && <p className="text-sm text-ink-soft" aria-live="polite" data-testid="form-left">{ms ? `${left} soalan lagi.` : z(`${left} ${left === 1 ? 'question' : 'questions'} left.`)}</p>}
        {!noteOpen && <button type="button" className="min-h-[2.75rem] text-sm font-semibold text-brand-deep underline-offset-2 hover:underline" onClick={() => setNoteOpen(true)} data-testid="note-open">{ms ? 'Tambah catatan (pilihan)' : z('Add a note (optional)')}</button>}
        {many && <div className="ml-auto">{buttons}</div>}
      </div>
    </form>
  );
}
