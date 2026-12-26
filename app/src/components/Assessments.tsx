import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { AlertTriangle, Camera, CheckCircle2, ChevronDown, ChevronUp, CircleDashed, Pencil } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { supabase, message } from '../lib/supabase';
import { curLang, useLang, z, two } from '../lib/i18n';
import { complete as isComplete, formAt, visitName, type Instrument, type Item, type L, type Scores } from '../lib/instruments';
import { OWN_NOTE, useForms } from '../lib/forms';
import { AGREE_STEPS } from '../lib/reportForms';
import { Badge, Note, Spinner, fmtDate, Failed } from './ui';
import { Guide } from './ui/choices';
import { formSaved } from '../lib/reactions';
import GradeTrail, { ReasonField } from './GradeTrail';
import { useTrail } from '../lib/recordTrail';
import { leavingNow } from '../lib/leaving';
import { bring } from '../lib/inView';
import { heldOf, hold, holdOn, isHeld, letGo, noAnswer, startKeeping, type Held } from '../lib/formKeep';
import { formsSaved } from '../lib/formMarks';
import { Advice } from './Reactions';
import { todayHere, visitOn } from '../lib/visits';
import { inDays, Missing } from './NextVisit';
import { LineStep, type DotKind } from './TicketLine';
import { apptTime, useAppointments } from '../lib/clinicDay';
import { saidSaved } from '../lib/toast';

/** what has been answered of a form that is not in yet: its writer's own, never part of the study (migration 0063) */
interface Draft { visit: number; instrument: string; scores: Scores; note: string; updated_at: string }
interface Row { id: string; visit: number; instrument: string; rater: 'patient' | 'assessor'; scores: Scores; total: number | null; note: string; done_on: string; updated_at: string; /** who saved it last: not known for a row this page has just made up itself */ user_id?: string | null }

/** why something was not saved */
interface Trouble { text: string; /** the database did not answer: it goes again by itself */ wait?: boolean; /** ...and until then it is on this device */ kept?: boolean; /** no use in trying again */ over?: boolean }
/** what the database answers before migration 0063 */
const noTable = (e: { code?: string }) => e.code === '42P01' || e.code === 'PGRST205';

/** The participant's own page draws the visits as a line from joining to the end of the study: what comes before and after them, and the
    photographs, which are kept in another part of the ticket. `slots` are those that are in ("before:0", "after:14"), null while they are read. */
export interface Line { head: ReactNode; tail: ReactNode; slots: string[] | null; /** the study has one visit, with a photograph before and after */ single: boolean; first: number; canAdd: boolean; onPhoto: (slot: string) => void }
/** The visits of a case study, one at a time (Day 0, Day 14 ...), with the forms due at each. `rater` is who is
    looking: a patient fills in the patient forms, the study team the assessor forms; each sees the other's
    answers but cannot change them. The database enforces the same. */
export default function Assessments({ enrolmentId, visits, instruments, startedOn, rater, canWrite, start, line }:
  { line?: Line; enrolmentId: string; visits: number[]; instruments: string[]; startedOn: string | null; rater: 'patient' | 'assessor'; canWrite: boolean; start?: { visit: number; form: string } }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tx = two; const { session, can } = useAuth(); const me = session?.user.id ?? '', team = can('case_studies');
  const [rows, setRows] = useState<Row[] | null>(null); const [err, setErr] = useState('');
  const days = useMemo(() => [...new Set(visits.length ? visits : [0])].sort((a, b) => a - b), [visits]);
  const { forms: all, asked } = useForms();
  const forms = useMemo(() => all.filter(i => instruments.includes(i.key)), [all, instruments]);
  const today = todayHere(); const times = useAppointments(enrolmentId);
  /* open on the visit that is due: the last one whose day has come */
  const due = useMemo(() => { let d = days[0]; for (const x of days) { const on = visitOn(startedOn, x, times); if (on && on <= today) d = x; } return d; }, [days, startedOn, today, times]);
  const [visit, setVisit] = useState(due); const [edit, setEdit] = useState<string | null>(null); const [wide, setWide] = useState<string[]>([]);   // the forms whose answers are shown, by visit and form
  /* ...and the one the pointer rests on: its answers hang under the line while it does, and push nothing aside */
  const [peek, setPeek] = useState<string | null>(null); const peekT = useRef<ReturnType<typeof setTimeout>>(); useEffect(() => () => clearTimeout(peekT.current), []);
  useEffect(() => { setVisit(due); }, [due]);
  /* after the last own form of a visit is saved, the panel moves on to the next visit and says so */
  const [moved, setMoved] = useState<{ from: number; to: number | null } | null>(null);
  const rows_ = useRef<Row[] | null>(null); rows_.current = rows;
  const load = useCallback(async (quiet = false) => {
    const { data, error } = await supabase.from('fx_assessments').select('id,visit,instrument,rater,scores,total,note,done_on,updated_at,user_id').eq('enrolment_id', enrolmentId);
    if (error) { if (!quiet) setErr(message(error)); return null; }
    setErr(''); rows_.current = data as Row[]; setRows(data as Row[]); return data as Row[];
  }, [enrolmentId]);
  useEffect(() => { void load(); }, [load]);
  /* drafts: `place` is false while the database has no table for them (before 0063); then what is answered waits in this page only. A
     list that merely could not be read (`missed`) is asked for again: the drafts still go to the database */
  const [drafts, setDrafts] = useState<Draft[]>([]); const place = useRef(true), missed = useRef(false); const at_ = useRef<{ visit: number; edit: string | null }>({ visit, edit }); at_.current = { visit, edit };
  const readDrafts = useCallback(async () => {
    const { data, error } = await supabase.from('fx_assessment_drafts').select('visit,instrument,scores,note,updated_at').eq('enrolment_id', enrolmentId).eq('rater', rater);
    if (error && noTable(error)) place.current = false; missed.current = Boolean(error) && place.current;
    if (!error && Array.isArray(data)) setDrafts((data as Draft[]).filter(d => d && typeof d.instrument === 'string' && d.scores && typeof d.scores === 'object'));
  }, [enrolmentId, rater]);
  useEffect(() => { if (canWrite) void readDrafts(); }, [readDrafts, canWrite]);
  /* what did not reach the database: on this device until it does (lib/formKeep.ts). `stuck`: the form was saved again somewhere else
     since, so the person decides. `refused`: said on the card of a form that is closed. `told`: a form that has just reported a reaction */
  const [held, setHeld] = useState<Held[]>([]); const [stuck, setStuck] = useState<string[]>([]); const [refused, setRefused] = useState<{ id: string; text: string } | null>(null); const [told, setTold] = useState<string | null>(null);
  const idOf = (v: number, key: string) => `${v}:${key}`; const under = useRef(new Set<string>());   // under way: not sent a second time beside it
  const back = (h: Held) => setHeld(l => [...l.filter(x => !(x.visit === h.visit && x.form === h.form)), h]); const off = (v: number, key: string) => { setHeld(l => (l.some(x => x.visit === v && x.form === key) ? l.filter(x => !(x.visit === v && x.form === key)) : l)); setStuck(l => l.filter(x => x !== idOf(v, key))); setRefused(r => (r?.id === idOf(v, key) ? null : r)); };
  const colleague = () => (ms ? 'Diisi oleh rakan sekerja. Hanya mereka atau pasukan kajian boleh mengubahnya.' : z('Filled in by a colleague. Only they or the study team can change it.'));
  function trouble(error: { message: string; code?: string }, status: number, h: Held | null): Trouble {
    if (noAnswer(error, status)) { if (h) { holdOn(me, enrolmentId, h); back(h); } return { text: message(error), wait: true, kept: h !== null && isHeld(me, enrolmentId, h) }; }
    /* refused: it would be refused again, so it is not kept */
    const over = error.code === '42501'; const text = !over ? message(error) : rater === 'assessor' && !team ? colleague() : ms ? 'Borang ini tidak lagi boleh diisi di sini.' : z('This form can no longer be filled in here.');
    if (h) { letGo(me, enrolmentId, h.visit, h.form); off(h.visit, h.form); setRefused({ id: idOf(h.visit, h.form), text }); }
    if (over) { void load(true); if (rater === 'assessor' && !team && h && at_.current.visit === h.visit) setEdit(e => (e === h.form ? null : e)); } return { text, over };
  }
  const putDraft = async (v: number, f: Instrument, h: Held | null): Promise<Trouble | null> => {
    const rest = (l: Draft[]) => l.filter(x => !(x.visit === v && x.instrument === f.key)), id = idOf(v, f.key); if (!h) { letGo(me, enrolmentId, v, f.key); off(v, f.key); }
    if (place.current) {
      const t = supabase.from('fx_assessment_drafts'); under.current.add(id);
      const { error, status } = h ? await t.upsert({ enrolment_id: enrolmentId, visit: v, instrument: f.key, rater, scores: h.scores, note: h.note }, { onConflict: 'enrolment_id,visit,instrument,rater,user_id' })
        : await t.delete().eq('enrolment_id', enrolmentId).eq('visit', v).eq('instrument', f.key).eq('rater', rater);
      under.current.delete(id); if (error && noTable(error)) place.current = false; else if (error) return trouble(error, status, h);
    }
    if (h) { letGo(me, enrolmentId, v, f.key, h); off(v, f.key); }
    /* written on top of what this page shows, so newer than it: the clock of a phone is not asked */
    setDrafts(l => (h ? [...rest(l), { visit: v, instrument: f.key, scores: h.scores, note: h.note, updated_at: '9999' }] : rest(l))); return null;
  };
  const got = (v: number, key: string, who: Row['rater'], from = rows) => from?.find(r => r.visit === v && r.instrument === key && r.rater === who);
  const mineAt = (v: number) => forms.filter(f => f.rater === rater && formAt(f, v, days));
  /* into the record */
  const file = async (v: number, f: Instrument, h: Held): Promise<Trouble | null> => {
    const id = idOf(v, f.key), was = got(v, f.key, f.rater, rows_.current), { scores, note } = h, total = f.total ? f.total(scores) : null; under.current.add(id);
    const { error, status } = await supabase.from('fx_assessments').upsert({ enrolment_id: enrolmentId, visit: v, instrument: f.key, rater: f.rater, scores, total, note, done_on: today, ...(h.why ? { change_reason: h.why } : {}) }, { onConflict: 'enrolment_id,visit,instrument,rater' });
    under.current.delete(id); if (error) return trouble(error, status, h);
    letGo(me, enrolmentId, v, f.key, h); off(v, f.key);
    const here = v === at_.current.visit, inside = here && box.current?.querySelector(`[data-form="${f.key}"]`)?.contains(document.activeElement);
    /* what was just saved is shown at once, not after it has been read back */
    setRows(l => [...(l ?? []).filter(r => !(r.visit === v && r.instrument === f.key && r.rater === f.rater)), { id: was?.id ?? `new:${f.key}`, visit: v, instrument: f.key, rater: f.rater, scores, total, note, done_on: was?.done_on ?? today, updated_at: new Date().toISOString() }]);
    setDrafts(l => l.filter(x => !(x.visit === v && x.instrument === f.key))); if (here) setEdit(e => (e === f.key ? null : e));
    const flagged = f.flag?.(scores) === true, advise = flagged && rater === 'patient'; setTold(t => (advise ? id : t === id ? null : t));
    formSaved(enrolmentId, flagged, Boolean(was && f.flag?.(was.scores))); formsSaved(enrolmentId); if (!advise) saidSaved(`${two(f.title)}, ${visitName(v, ms)}`);
    const fresh = await load();
    if (inside) setTimeout(() => { if (document.activeElement === document.body || !document.activeElement) box.current?.querySelector<HTMLElement>(`[data-form="${f.key}"] button`)?.focus({ preventScroll: true }); }, 60);
    /* all of this person's forms for the visit are in: on to the next visit, or, after the last one, say it is complete. Someone who has
       already opened another form is left where they are, and somebody who has just reported a reaction with what to do about it */
    const inAt = (d: number) => mineAt(d).every(x => fresh!.some(r => r.visit === d && r.instrument === x.key && r.rater === rater));
    if (fresh && !advise && v === at_.current.visit && inAt(v) && (at_.current.edit === null || at_.current.edit === f.key)) {
      const next = days.find(d => d > v && !inAt(d));
      if (next !== undefined) { setMoved({ from: v, to: next }); setVisit(x => (x === v ? next : x)); } else if (v === days[days.length - 1]) setMoved({ from: v, to: null });
    }
    return null;
  };
  /* the connection is back, or the page is opened again: what is still on this device goes, each to where it was going */
  const busy_ = useRef(false);
  async function again() {
    const list = heldOf(me, enrolmentId).filter(h => !(at_.current.edit === h.form && at_.current.visit === h.visit) && !under.current.has(idOf(h.visit, h.form)) && !stuck.includes(idOf(h.visit, h.form)));
    if (busy_.current || (!list.length && !missed.current)) return; busy_.current = true;
    try {
      const fresh = await load(true); if (!fresh) { list.forEach(back); return; } if (missed.current) await readDrafts();
      for (const h of list) {
        const f = forms.find(x => x.key === h.form && x.rater === rater); if (!f || !days.includes(h.visit)) { letGo(me, enrolmentId, h.visit, h.form); off(h.visit, h.form); continue; }
        const row = got(h.visit, h.form, rater, rows_.current);
        /* it went in after all, and only the answer was lost */
        if (row && row.note === h.note && f.items.every(i => row.scores[i.k] === h.scores[i.k])) { letGo(me, enrolmentId, h.visit, h.form, h); off(h.visit, h.form); continue; }
        if (h.send && (row?.updated_at ?? '') !== h.base) { back(h); setStuck(l => [...new Set([...l, idOf(h.visit, h.form)])]); continue; }
        await (h.send ? file(h.visit, f, h) : putDraft(h.visit, f, h));
      }
    } finally { busy_.current = false; }
  }
  const again_ = useRef(again); again_.current = again;
  /* asked for from Home: that form, open and in view */
  const ready = rows !== null && forms.length > 0; const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!start || !ready) return; setVisit(start.visit); setEdit(rows!.some(r => r.visit === start.visit && r.instrument === start.form && r.rater === rater) ? null : start.form); const t = setTimeout(() => box.current?.querySelector(`[data-form="${start.form}"]`)?.scrollIntoView({ block: 'start' }), 120); return () => clearTimeout(t); }, [start, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { startKeeping(); }, []);
  /* a ticket that has ended takes no more forms: what was still here for it goes */
  useEffect(() => { if (!canWrite) for (const h of heldOf(me, enrolmentId)) letGo(me, enrolmentId, h.visit, h.form); }, [canWrite, me, enrolmentId]);
  const settled = ready && canWrite && Boolean(me) && (asked || !instruments.some(k => k.startsWith('x_')));
  useEffect(() => {
    if (!settled) return; const go = () => { if (document.visibilityState !== 'hidden') void again_.current(); }; go();
    addEventListener('online', go); document.addEventListener('visibilitychange', go); return () => { removeEventListener('online', go); document.removeEventListener('visibilitychange', go); };
  }, [settled]);
  /* not every phone says when it is connected again */
  const waits = held.some(h => !stuck.includes(idOf(h.visit, h.form))); useEffect(() => { if (!waits) return; const t = setInterval(() => void again_.current(), 30000); return () => clearInterval(t); }, [waits]);
  /* a form that closes makes the page shorter, and a phone is then looking at the next part: its card is brought back, or the line that
     says the visit is complete, or what to do about a reaction. Not while something is being typed elsewhere */
  const was = useRef<string | null>(null); const elsewhere = () => { const a = document.activeElement; return Boolean(a?.matches('input,textarea,select')) && !box.current?.contains(a); };
  useEffect(() => { const k = was.current; was.current = edit; if (k && !edit && !elsewhere()) bring(box.current?.querySelector(`[data-form="${k}"]`)); }, [edit]);
  useEffect(() => { if (moved && !elsewhere()) bring(box.current?.querySelector('[data-testid="visit-moved"]')); }, [moved]);
  useEffect(() => { if (told) bring(box.current?.querySelector('[data-testid="form-told"]'), !elsewhere()); }, [told]);
  /* a reaction that could not be sent: what to do does not wait for the connection */
  const alarm = rater === 'patient' ? held.find(h => h.send && h.visit === visit && forms.find(f => f.key === h.form)?.flag?.(h.scores))?.form : undefined; useEffect(() => { if (alarm) bring(box.current?.querySelector('[data-testid="form-told"]')); }, [alarm]);
  const trail = useTrail(enrolmentId, rows);   // the earlier values of changed forms; null where the database keeps none yet

  if (!asked && instruments.some(k => k.startsWith('x_'))) return <Spinner label={ms ? 'Memuatkan' : z('Loading')} />;
  if (!forms.length && !line) return <p className="text-sm text-ink-soft">{rater === 'patient' ? (ms ? 'Tiada borang penilaian untuk kajian ini.' : z('This study has no assessment forms.')) : ms ? 'Tiada borang penilaian ditanda untuk kajian ini. Tandakannya di bawah Sunting.' : z('No assessment forms are ticked for this study. Tick them under Edit.')}</p>;
  if (err && !rows) return <Failed what={ms ? 'Borang tidak dapat dibaca.' : z('The forms could not be read.')} why={err} again={() => { setErr(''); void load(); }} />;
  if (!rows) return <Spinner label={ms ? 'Memuatkan' : z('Loading')} />;
  /* a draft older than the form itself was overtaken by it */
  const draftOf = (v: number, f: Instrument, row?: Row) => { const d = f.rater === rater ? drafts.find(x => x.visit === v && x.instrument === f.key) : undefined; return d && !(row && row.updated_at >= d.updated_at) ? d : undefined; };
  const here = forms.filter(f => formAt(f, visit, days) || got(visit, f.key, f.rater));
  /* the answer to the same form at the last visit before this one, for reference beside it: never filled in for them */
  const before = (v: number, f: Instrument) => { for (const d of [...days].reverse()) if (d < v) { const r = got(d, f.key, f.rater); if (r) return r; } return undefined; };
  /* how many forms of a visit are in: a participant's own, or, for the clinic and the team, everybody's, as on the tracking card */
  const dueAt = (v: number) => (rater === 'patient' ? mineAt(v) : forms.filter(f => formAt(f, v, days))), isIn = (v: number) => (f: Instrument) => Boolean(got(v, f.key, f.rater));
  /* a visit whose day has not come: it can be filled in, but nobody does so by mistake */
  const day = visitOn(startedOn, visit, times), ahead = day !== null && day > today; const early = day ? (ms ? `Lawatan ini pada ${fmtDate(day)}.` : z(`This visit is on ${fmtDate(day)}.`)) : '';
  const openForm = (key: string, fresh: boolean) => { if (ahead && fresh && !confirm(ms ? `Lawatan ini pada ${fmtDate(day!)}. Isi hari ini?` : z(`This visit is on ${fmtDate(day!)}. Fill it in today?`))) return; setRefused(null); setTold(null); setEdit(key); };

  /* on the participant's own line their forms come first, and only the first one that waits has the strong button */
  const shown = line ? [...here].sort((a, b) => Number(b.rater === rater) - Number(a.rater === rater)) : here; const first = line && !ahead ? shown.find(f => f.rater === rater && !got(visit, f.key, f.rater))?.key : undefined;
  const says = (<>
      {err && <Note tone="error">{err}</Note>}
      {moved && <div className="scroll-mb-4 scroll-mt-36" data-testid="visit-moved"><Note tone="ok">{movedText(moved, moved.to === null ? null : visitOn(startedOn, moved.to, times), today, ms, !dueAt(moved.from).every(isIn(moved.from)))}</Note></div>}
      {ahead && canWrite && mineAt(visit).some(f => !isIn(visit)(f)) && <p className="text-sm text-ink-soft" data-testid="visit-ahead">{early}</p>}
  </>);
  const panel = (
      <ul className={line ? 'grid' : 'grid gap-2'}>
        {shown.map(f => { const row = got(visit, f.key, f.rater), prev = before(visit, f), id = idOf(visit, f.key), own = f.rater === rater;
          /* what a colleague of the clinic saved is theirs to change, or the study team's (migration 0035) */
          const theirs = own && rater === 'assessor' && !team && row !== undefined && row.user_id !== undefined && row.user_id !== me, may = own && canWrite && !theirs, editing = edit === f.key && !theirs;
          const kept = may ? held.find(h => h.visit === visit && h.form === f.key) : undefined; const draft = !may ? undefined : kept ? { visit, instrument: f.key, scores: kept.scores, note: kept.note, updated_at: '9999' } : draftOf(visit, f, row); const answered = draft ? f.items.filter(i => typeof draft.scores[i.k] === 'number').length : 0;
          const advise = own && rater === 'patient' && (told === id || Boolean(kept?.send && f.flag?.(kept.scores)));
          /* the whole line can be pressed: a form that is in shows its answers, one that is still to do opens to be filled in, and an open one closes */
          const reads = row !== undefined && !editing, pinned = reads && wide.includes(id), hangs = reads && !pinned && peek === id, shows = pinned || hangs, press = reads || may;
          const toggle = () => { clearTimeout(peekT.current); if (editing) setEdit(null); else if (reads) { setPeek(null); setWide(l => (shows ? l.filter(x => x !== id) : [...l, id])); } else openForm(f.key, !draft); };
          const over = (e: { pointerType: string }) => { if (e.pointerType !== 'mouse' || !reads || pinned) return; clearTimeout(peekT.current); peekT.current = setTimeout(() => setPeek(id), 160); }, away = () => { clearTimeout(peekT.current); setPeek(p => (p === id ? null : p)); };
          return (
            <li key={f.key} className={`relative ${line ? 'scroll-mb-4 scroll-mt-36 border-t border-line py-3' : 'scroll-mb-4 scroll-mt-36 rounded-xl border border-line bg-white p-3'}`} data-form={f.key} data-rater={f.rater} onPointerEnter={over} onPointerLeave={away}>
              {/* one line: the name and who filled it in, what it came to, and its buttons. Where that does not fit (a phone, a narrow column, a long name) what it came to takes a line of its own; the name is never squeezed thinner than a word */}
              <div className={`group/row relative flex flex-wrap items-center gap-x-3 gap-y-1 ${press ? '-mx-1.5 rounded-lg px-1.5 transition hover:bg-brand-soft/50' : ''}`}>
                <div className="order-1 min-w-[min(100%,10rem)] flex-1"><p className="break-words font-semibold">{press ? <button type="button" className="text-left after:absolute after:inset-0 after:rounded-lg" aria-expanded={editing || shows} onClick={toggle} data-testid="form-row">{tx(f.title)}</button> : tx(f.title)}</p>
                  <p className="truncate text-xs text-ink-mute" data-meta>{[f.rater !== 'patient' ? (ms ? 'Diisi oleh penilai' : z('Filled in by the assessor')) : line ? '' : ms ? 'Diisi oleh peserta' : z('Filled in by the participant'), f.own ? tx(OWN_NOTE) : '', row ? fmtDate(row.done_on) : ''].filter(Boolean).join(' · ')}</p></div>
                {(row || (kept && !editing) || (draft && !kept && !editing) || (!row && !(own && canWrite))) && <div className="order-3 flex w-full min-w-0 items-center gap-2 sm:order-2 sm:w-auto sm:max-w-[min(100%,26rem)]">
                  {row && <Result f={f} row={row} tx={tx} one />}
                  {kept && !editing && <span className="shrink-0" data-testid="form-unsent"><Badge tone="amber">{ms ? 'Belum dihantar' : z('Not sent yet')}</Badge></span>}
                  {draft && !kept && !editing && <span className="min-w-0 truncate" data-testid="form-draft"><Badge tone="amber">{row && rater === 'assessor' && isComplete(f, draft.scores) ? (ms ? 'Perubahan belum disimpan: tulis sebabnya' : z('Change not saved yet: write the reason')) : ms ? `Draf: ${answered} daripada ${f.items.length} dijawab` : z(`Draft: ${answered} of ${f.items.length} answered`)}</Badge></span>}
                  {!row && !(own && canWrite) && <Badge>{ms ? 'Belum diisi' : z('Not filled in yet')}</Badge>}
                </div>}
                {/* its own buttons lie above the line that can be pressed */}
                <div className="order-2 ml-auto flex shrink-0 items-center gap-1 sm:order-3 [&>button]:relative [&>button]:z-[1]">
                  {may && !editing && (row && !draft
                    ? <button type="button" className="btn-ghost !h-11 !w-11 shrink-0 !gap-0 !rounded-full !p-0 lg:!h-9 lg:!w-9" title={`${ms ? 'Ubah' : z('Change')}: ${tx(f.title)}`} onClick={() => { setWide(l => l.filter(x => x !== id)); setPeek(null); openForm(f.key, false); }} data-testid="form-open"><Pencil className="h-4 w-4" aria-hidden /><span className="sr-only">{ms ? 'Ubah' : z('Change')}</span></button>
                    : <button type="button" className={row || ahead || (line && first !== f.key) ? 'btn-ghost min-h-[2.75rem] !px-4 !py-1.5 text-sm' : 'btn min-h-[2.75rem] !px-4 !py-1.5 text-sm'} onClick={() => { setWide(l => l.filter(x => x !== id)); openForm(f.key, !row && !draft); }} data-testid="form-open">{draft ? (ms ? 'Sambung' : z('Continue')) : ahead ? (ms ? 'Isi lebih awal' : z('Fill in early')) : (ms ? 'Isi' : z('Fill in'))}</button>)}
                  {editing && <button type="button" className="grid h-11 w-11 place-items-center rounded-lg text-ink-soft hover:bg-page" aria-label={`${ms ? 'Tutup borang' : z('Close the form')}: ${tx(f.title)}`} onClick={() => setEdit(null)} data-testid="form-close"><ChevronUp className="h-5 w-5" aria-hidden /></button>}
                  {reads && <ChevronDown className={`h-5 w-5 shrink-0 text-ink-mute transition-transform group-hover/row:text-brand-deep motion-reduce:transition-none ${shows ? 'rotate-180' : ''}`} aria-hidden />}
                </div>
              </div>
              {theirs && canWrite && <p className="mt-1 text-xs text-ink-soft" data-testid="form-colleague">{colleague()}</p>}
              {kept && !editing && !advise && <p className="mt-2 text-sm text-ink-soft" data-testid="form-unsent-why">{stuck.includes(id) ? (ms ? 'Borang ini telah disimpan semula di tempat lain. Tekan Sambung untuk melihat jawapan anda.' : z('This form was saved again somewhere else. Press Continue to look at your answers.')) : keptText(ms)}</p>}
              {refused?.id === id && !editing && !theirs && <div className="mt-2" data-testid="form-refused"><Note tone="error">{ms ? 'Tidak disimpan.' : z('Not saved.')} {refused.text}</Note></div>}
              {prev && <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-soft" data-testid="previous-result"><span>{visitName(prev.visit, ms)}:</span><Result f={f} row={prev} tx={tx} /></p>}
              {editing && <Form key={`${visit}:${f.key}`} f={f} row={row} draft={draft} kept={kept} tx={tx} ms={ms} askWhy={Boolean(row) && f.rater === 'assessor' && trail !== null} careful={stuck.includes(id)} onClose={() => setEdit(e => (e === f.key ? null : e))} placed={() => place.current}
                onHold={h => { const x: Held = { visit, form: f.key, ...h }; hold(me, enrolmentId, x); return x; }} onDraft={h => putDraft(visit, f, h)} onSave={h => file(visit, f, h)} />}
              {/* a reaction was reported on this form: what to do about it is said here, where the person is looking, not only at the top of the ticket */}
              {advise && <div className="mt-3 grid scroll-mb-4 scroll-mt-36 gap-2 outline-none" tabIndex={-1} data-testid="form-told">{kept
                ? <Note tone="warn"><b>{ms ? 'Pasukan belum dimaklumkan.' : z('The team has not been told yet.')}</b> {keptText(ms)}</Note>
                : <Note tone="ok"><b>{ms ? 'Pasukan telah dimaklumkan.' : z('The team has been told.')}</b> {ms ? 'Ia berada dalam senarai mereka untuk susulan.' : z('It is on their list to follow up.')}</Note>}<Advice strong={false} /></div>}
              {pinned && <Answers f={f} row={row!} tx={tx} ms={ms} />}
              {/* the pointer goes through it: it lies over the next line, whose button has to stay in reach */}
              {hangs && <div className="pointer-events-none absolute inset-x-0 top-full z-20 -mt-1 rounded-xl bg-white p-2 shadow-[0_12px_32px_rgba(29,52,78,0.22)] ring-1 ring-line" data-testid="form-peek"><Answers f={f} row={row!} tx={tx} ms={ms} /></div>}
              {row && !editing && row.note && <p className="mt-2 whitespace-pre-wrap text-sm text-ink-soft">{row.note}</p>}
              {trail && !editing && <GradeTrail f={f} tx={tx} items={trail.filter(h => h.visit === visit && h.instrument === f.key && h.rater === f.rater)} result={h => <Result f={f} row={h} tx={tx} />} />}
            </li>); })}
      </ul>);
  const stateOf = (d: number) => { const on = visitOn(startedOn, d, times), need = dueAt(d), all = need.length, n = need.filter(isIn(d)).length;
    /* its day has passed, or this person's own forms are in, and something is still missing: marked, never ticked */
    return { on, all, n, state: all > 0 && n === all ? 'done' as const : on && on <= today ? (all > 0 && (on < today || mineAt(d).every(isIn(d))) ? 'short' as const : 'due' as const) : 'later' as const }; };
  const pick = (d: number) => { was.current = null; setVisit(d); setEdit(null); setMoved(null); setTold(null); };
  if (line) return <VisitLine {...{ line, days, visit, times, today, ms, stateOf, pick, box, says, panel }} canWrite={canWrite} rest={d => mineAt(d).filter(f => !isIn(d)(f)).length}
    answers={d => forms.flatMap(f => { const r = got(d, f.key, f.rater); return r ? [<span key={f.key}>{tx(f.title).replace(/\s*[（(].*[)）]$/, '')}<Result f={f} row={r} tx={tx} /></span>] : []; })} />;

  return (
    <div ref={box} className="grid gap-3" data-testid="assessments">
      {/* the visits, in order: where the patient is in the study */}
      <ol className="flex gap-1.5 overflow-x-auto pb-1" aria-label={ms ? 'Lawatan' : z('Visits')} data-testid="visits">
        {days.map(d => { const { on, all, n, state } = stateOf(d);
          return (
            <li key={d}><button type="button" onClick={() => pick(d)} aria-current={d === visit ? 'step' : undefined} data-visit={d} data-state={state}
              className={`flex min-w-[7.5rem] flex-col items-start rounded-xl border px-3 py-2 text-left transition ${d === visit ? 'border-brand-deep bg-brand-soft' : 'border-line bg-white hover:border-brand'}`}>
              <span className="flex items-center gap-1.5 text-sm font-semibold">{state === 'done' ? <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden /> : state === 'short' ? <Missing /> : <CircleDashed className={`h-4 w-4 ${state === 'due' ? 'text-amber-600' : 'text-ink-mute'}`} aria-hidden />}{visitName(d, ms)}</span>
              <span className="text-xs text-ink-soft">{on ? fmtDate(on) : (ms ? 'Tarikh belum ditetapkan' : z('Date not set'))}</span>
              {all > 0 && <span className="text-[0.6875rem] text-ink-mute">{n}/{all} {ms ? 'borang' : z(all === 1 ? 'form' : 'forms')}</span>}
            </button></li>); })}
      </ol>
      {says}
      {panel}
    </div>
  );
}

/** The visits on the participant's line. One is open, the visit that is due to begin with: its forms and its photograph, with a button each.
    The others are a line each: what was answered, or when it is. */
function VisitLine({ line, days, visit, times, today, ms, stateOf, pick, box, says, panel, canWrite, rest, answers }: { line: Line; days: number[]; visit: number; times: ReturnType<typeof useAppointments>; today: string; ms: boolean; stateOf: (d: number) => { on: string | null; all: number; n: number; state: 'done' | 'short' | 'due' | 'later' }; pick: (d: number) => void; box: RefObject<HTMLDivElement>; says: ReactNode; panel: ReactNode; canWrite: boolean; /** own forms still to fill in */ rest: (d: number) => number; answers: (d: number) => ReactNode[] }) {
  const slotsAt = (d: number) => (line.single ? [`before:${d}`, `after:${d}`] : [`${d === line.first ? 'before' : 'after'}:${d}`]).filter(k => line.canAdd || has(k)); const has = (k: string) => line.slots?.includes(k) ?? false;
  return (
    <div ref={box} data-testid="assessments">
      <ol data-testid="visits" aria-label={ms ? 'Lawatan' : z('Visits')}>
        {line.head}
        {days.map(d => { const { on, all, n, state } = stateOf(d), open = d === visit, appt = times.find(a => a.visit === d); const kind: DotKind = state === 'due' ? 'now' : state; const away = on ? Math.round((Date.parse(`${on}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000) : null;
          const photos = slotsAt(d), wants = line.canAdd && line.slots !== null ? photos.filter(k => !has(k)).length : 0, todo = canWrite && away !== null && away <= 0 ? rest(d) + wants : 0; const said = open ? [] : answers(d);
          return (
            <LineStep key={d} kind={kind} past={on !== null && on < today}>
              <div className={open ? '-mt-2 rounded-2xl border-2 border-brand bg-white p-3.5' : ''} data-open={open || undefined}>
                <button type="button" onClick={() => pick(d)} aria-current={open ? 'step' : undefined} aria-expanded={open} data-visit={d} data-state={state} className="flex min-h-[2.75rem] w-full items-center justify-between gap-3 text-left first:-my-2">
                  <span className={open ? 'min-w-0 break-words font-display text-xl font-semibold' : 'min-w-0 break-words font-semibold'}>{visitName(d, ms)}{away === 0 ? `, ${inDays(0, ms)}` : ''}</span>
                  <span className="flex shrink-0 items-center gap-1 text-right text-sm text-ink-soft"><span>{on ? fmtDate(on) : (ms ? 'Tarikh belum ditetapkan' : z('Date not set'))}{appt ? <b className="block text-ink">{apptTime(appt.starts_at)}</b> : null}</span>{!open && <ChevronDown className="h-4 w-4 text-ink-mute" aria-hidden />}</span></button>
                {appt?.note && <p className="mt-1 whitespace-pre-wrap break-words text-sm" data-testid="appt-note">{appt.note}</p>}
                {away !== null && away > 0 && <p className="mt-1 text-sm text-ink-soft" data-in>{inDays(away, ms)}{!open && all > 0 ? `, ${ms ? `${all} borang` : z(`${all} ${all === 1 ? 'form' : 'forms'}`)}` : ''}</p>}
                {state === 'short' && <p className="mt-1 text-sm font-semibold text-amber-800" data-testid="visit-short">{ms ? `${n} daripada ${all} borang diisi` : z(`${n} of ${all} forms in`)}</p>}
                {open && state === 'due' && todo > 0 && <p className="mt-1 text-sm text-ink-soft" data-testid="visit-todo">{ms ? `${todo} perkara perlu dibuat` : z(`${todo} ${todo === 1 ? 'thing' : 'things'} to do`)}</p>}
                {!open && (said.length > 0 || photos.some(has)) && <p className="mt-1 flex flex-wrap gap-1.5 text-sm" data-testid="visit-said">{said.slice(0, 4).map((a, i) => <span key={i} className="inline-flex min-w-0 max-w-full rounded-2xl border border-line bg-white px-2.5 py-1 [&>span]:flex [&>span]:min-w-0 [&>span]:flex-wrap [&>span]:items-center [&>span]:gap-x-1.5">{a}</span>)}
                  {said.length > 4 && <span className="px-1 py-1 text-ink-soft">{ms ? `dan ${said.length - 4} lagi` : z(`and ${said.length - 4} more`)}</span>}
                  {photos.some(has) && <span className="inline-flex items-center gap-1.5 rounded-2xl border border-line bg-white px-2.5 py-1"><Camera className="h-4 w-4 text-ink-mute" aria-hidden />{ms ? 'Gambar disimpan' : z('Photo saved')}</span>}</p>}
                {open && <div className="mt-2 grid gap-2">{says}{panel}
                  {photos.length > 0 && line.slots !== null && <ul className="-mt-2 grid" data-testid="visit-photos">{photos.map(k => (
                    <li key={k} className="flex items-center justify-between gap-3 border-t border-line pt-3 [&+li]:mt-3" data-photo={k} data-in={has(k)}>
                      <div className="min-w-0"><p className="font-semibold">{!line.single ? (ms ? 'Gambar anda' : z('Your photo')) : k.startsWith('before') ? (ms ? 'Gambar sebelum' : z('Before photo')) : (ms ? 'Gambar selepas' : z('After photo'))}</p><p className="text-xs text-ink-mute">{has(k) ? (ms ? 'Disimpan' : z('Saved')) : ms ? 'Tempat yang sama, cahaya yang sama' : z('Same place, same light')}</p></div>
                      <button type="button" className={`${!has(k) && todo > 0 && rest(d) === 0 ? 'btn' : 'btn-ghost'} min-h-[2.75rem] shrink-0 !px-4 !py-1.5 text-sm`} onClick={() => line.onPhoto(k)} data-testid="visit-photo">{has(k) ? (ms ? 'Lihat' : z('See it')) : (ms ? 'Tambah gambar' : z('Add a photo'))}</button>
                    </li>))}</ul>}</div>}
              </div>
            </LineStep>); })}
        {line.tail}
      </ol>
    </div>
  );
}
const keptText = (ms: boolean) => (ms ? 'Jawapan anda disimpan pada peranti ini dan dihantar dengan sendirinya apabila sambungan pulih.' : z('Your answers are kept on this device and go by themselves when the connection is back.'));

/** What is said when the panel moves on: which visit is complete, and when the next one is. */
function movedText(m: { from: number; to: number | null }, on: string | null, today: string, ms: boolean, /** the participant's own forms are still missing */ part: boolean): string {
  const done = part ? (ms ? `Borang penilai bagi ${visitName(m.from, true)} telah diisi.` : curLang() === 'zh' ? `${visitName(m.from)}的评估员表格已填完。` : `The assessor forms of ${visitName(m.from)} are in.`)
    : ms ? `${visitName(m.from, true)} selesai.` : curLang() === 'zh' ? `${visitName(m.from)}已完成。` : `${visitName(m.from)} is complete.`;
  if (m.to === null) return `${done} ${ms ? 'Itulah lawatan terakhir. Terima kasih.' : z('That was the last visit. Thank you.')}`;
  const when = on ? `, ${fmtDate(on)}` : '';
  const next = ms ? `Seterusnya: ${visitName(m.to, true)}${when}.` : curLang() === 'zh' ? `下一次：${visitName(m.to)}${when}。` : `Next: ${visitName(m.to)}${when}.`;
  return `${done} ${next}${on && on > today ? ` ${ms ? 'Isi borang di bawah apabila hari itu tiba.' : z('Fill in the forms below when that day comes.')}` : ''}`;
}

function Result({ f, row, tx, one: line = false }: { f: Instrument; row: Pick<Row, 'scores' | 'total'>; tx: (l: L) => string; /** on one line, cut short where it does not fit: the whole of it is in the answers */ one?: boolean }) {
  const band = row.total !== null && f.band ? f.band(Number(row.total)) : null; const flag = f.flag?.(row.scores); const says = f.says?.(row.scores);
  /* a list of things that may have happened reads as what did, never as "1 / 4" */
  const yes = f.flag && f.items.length > 1 && f.items.every(i => i.type === 'yesno') ? f.items.filter(i => row.scores[i.k] === 1) : null;
  /* a single choice reads better as its own words than as a number */
  const one = f.items.length === 1 && f.items[0].type === 'choice' ? f.items[0].options.find(o => o[0] === row.scores[f.items[0].k]) : null;
  return (
    <span className={`flex min-w-0 max-w-full items-center gap-1.5 text-sm ${line ? '[&>*]:shrink-0 [&>.cut]:min-w-0 [&>.cut]:shrink [&>.cut]:truncate' : 'flex-wrap'}`} data-result>
      {flag && <AlertTriangle className="h-4 w-4 text-rose-600" aria-label={two(['Needs attention', 'Perlu perhatian'])} />}
      {one ? <span className={line ? 'cut font-semibold' : 'min-w-0 break-words font-semibold sm:max-w-[24rem]'} title={line ? tx(one[1]) : undefined}>{tx(one[1])}</span>
        : yes ? (yes.length ? <span className={line ? 'cut font-semibold' : 'min-w-0 break-words font-semibold sm:max-w-[24rem]'} title={line ? yes.map(i => tx(i.label)).join(', ') : undefined}>{yes.map(i => tx(i.label)).join(', ')}</span> : <Badge tone="green">{two(['No reaction', 'Tiada tindak balas'])}</Badge>)
        : says ? <Badge tone={says[0]}>{tx(says[1])}</Badge>
        : row.total !== null && <span className="font-semibold tabular-nums">{Number(row.total)}{f.unit ? <span className="font-normal text-ink-mute"> {f.unit}</span> : null}{f.max ? <span className="font-normal text-ink-mute"> / {f.max}</span> : null}</span>}
      {band && <Badge tone={/severe|teruk/i.test(band[0]) ? 'red' : /moderate/i.test(band[0]) ? 'amber' : 'green'}>{tx(band)}</Badge>}
    </span>
  );
}

/** Every question of a form with the answer that is in the record, to read. */
function Answers({ f, row, tx, ms }: { f: Instrument; row: Pick<Row, 'scores'>; tx: (l: L) => string; ms: boolean }) {
  return <dl className="mt-2 grid gap-px overflow-hidden rounded-xl border border-line bg-line text-sm [[data-testid=form-peek]>&]:mt-0" data-testid="form-answers">{f.items.map(i => { const v = row.scores[i.k]; return (
    <div key={i.k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 bg-white px-3 py-2"><dt className="min-w-0 break-words text-ink-soft">{tx(i.label)}</dt><dd className="min-w-0 break-words font-semibold">{typeof v === 'number' ? answerText(f, i, v, tx, ms) : <span className="font-normal text-ink-mute">{ms ? 'Tidak dijawab' : z('Not answered')}</span>}</dd></div>); })}</dl>;
}

/** A figure as it is typed: with a point or a comma, cut to the decimals the form keeps. Empty is "not measured", never 0. Where a
    reading may be below zero (the colour of darker skin, as ITA°) it takes a minus; the number keys of many phones have none, so there
    is a button for it, and the field asks for the full keyboard. */
function Figure({ id, value, dp, min, required, onChange }: { id: string; value?: number; dp: number; min: number; required: boolean; onChange: (n: number | undefined) => void }) {
  const [t, setT] = useState(value === undefined ? '' : String(value)); const below = min < 0;
  const put = (raw: string) => { const minus = below && /^\s*[-\u2212]/.test(raw), v = (minus ? '-' : '') + raw.replace(',', '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'); setT(v); const n = /\d/.test(v) ? Number(Number(v).toFixed(dp)) || 0 : NaN; onChange(Number.isFinite(n) ? n : undefined); };
  return <span className="inline-flex max-w-full items-center gap-1.5">
    {below && <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-white text-lg font-bold hover:border-brand" aria-label={two(['Above or below zero', 'Di atas atau di bawah sifar'])} onClick={() => put(t.startsWith('-') ? t.slice(1) : `-${t}`)} data-testid="figure-sign">±</button>}
    <input id={id} className="field !w-32 !py-2 tabular-nums" inputMode={below ? 'text' : dp ? 'decimal' : 'numeric'} autoComplete="off" maxLength={9} data-required={required || undefined} data-figure value={t}
      onChange={e => put(e.target.value)} onBlur={() => { if (value !== undefined) setT(String(value)); }} /></span>;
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

/** One form. It saves by itself: what is answered so far is kept as a draft a moment after each answer, and once everything is
    answered it goes into the record a few seconds after the last touch, or at once with Done, or when the form or the page around it
    is closed. A note that is being typed is waited for, and one that an answer asks for (`tell`);
    a figure until its field is left, and a form with readings still empty until Done or until it is closed. A saved grade that an assessor changes waits for the reason.
    Each time it is written to this device first (`onHold`), so that no answer is lost with the connection; it leaves the device once the database has it. */
const REST = 3000, TYPING = 10000;
type Hold = Omit<Held, 'visit' | 'form'>;
function Form({ f, row, draft, kept: unsent, tx, ms, askWhy, careful, placed, onHold, onSave, onDraft, onClose }: { f: Instrument; row?: Row; draft?: Draft; /** the answers it opens with never reached the database */ kept?: Held; tx: (l: L) => string; ms: boolean; askWhy: boolean; /** the form was saved again somewhere else since: nothing goes by itself until something is touched */ careful: boolean; /** the database keeps drafts */ placed: () => boolean; onHold: (h: Hold) => Held; onSave: (h: Held) => Promise<Trouble | null>; onDraft: (h: Held | null) => Promise<Trouble | null>; onClose: () => void }) {
  const from = useRef(draft ?? row).current, base = useRef(row?.updated_at ?? '').current; const [s, setS] = useState<Scores>(from?.scores ?? {}); const [note, setNote] = useState(from?.note ?? ''); const mine = f.rater === 'patient';
  const [noteOpen, setNoteOpen] = useState(Boolean(from?.note)); const left = f.items.filter(i => typeof s[i.k] !== 'number' && !(i.type === 'number' && i.optional)).length; const [busy, setBusy] = useState(false); const [err, setErr] = useState<Trouble | null>(null);
  const total = f.total ? f.total(s) : null; const band = total !== null && f.band ? f.band(total) : null;
  const wrong = f.items.find(i => i.type === 'number' && typeof s[i.k] === 'number' && (s[i.k] < i.min || s[i.k] > i.max));
  const differs = (a?: { scores: Scores; note: string }) => !a || note.trim() !== a.note || f.items.some(i => s[i.k] !== a.scores[i.k]);
  /* a saved grade that is really being changed: why */
  const [why, setWhy] = useState(unsent?.why ?? ''); const changed = row === undefined || differs(row); const asks = askWhy && row !== undefined && changed;
  const complete = isComplete(f, s) && !wrong, ready = complete && changed && (!asks || why.trim() !== ''), empty = !note.trim() && f.items.every(i => typeof s[i.k] !== 'number');
  const [typing, setTyping] = useState<'' | 'words' | 'figure'>('');
  /* readings are taken one by one, and some may be left out: only the person knows when the last one is in. The same goes for a note an answer asks for */
  const hold_ = f.items.some(i => i.type === 'number' && i.optional && typeof s[i.k] !== 'number'); const tell = f.tell?.(s) ?? null, untold = tell !== null && !note.trim(); useEffect(() => { if (!tell) return; setNoteOpen(true); setTimeout(() => bring(box.current?.querySelector('textarea')?.parentElement), 60); }, [tell !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  const still = careful && !differs(from && { scores: from.scores, note: from.note }), auto = ready && !hold_ && !untold && !still;
  const [kept, setKept] = useState<{ scores: Scores; note: string } | undefined>(!unsent && from ? { scores: from.scores, note: from.note } : undefined); const [at, setAt] = useState('');
  const line = useRef<Promise<unknown>>(Promise.resolve()); const gone = useRef(false); const alive = useRef(true);
  /* one request after another, so that a draft can never arrive after the form it became */
  const next = (job: () => Promise<Trouble | null>) => { const p = line.current.then(job, job); line.current = p; return p; };
  const clock = () => new Date().toLocaleTimeString(ms ? 'ms-MY' : curLang() === 'zh' ? 'zh-CN' : 'en-MY', { hour: 'numeric', minute: '2-digit' });
  const unsaved = differs(kept) && !(empty && !kept);
  const held = (send: boolean) => onHold({ scores: s, note: note.trim(), why: send && asks ? why.trim() : '', send, base });
  async function keep(): Promise<boolean> {
    if (gone.current) return true; const nothing = row ? !changed : empty, h = nothing ? null : held(auto); const m = await next(() => (gone.current ? Promise.resolve(null) : onDraft(h)));
    if (alive.current) { setErr(m); if (!m) { setKept({ scores: s, note: note.trim() }); if (placed()) setAt(clock()); } } return !m;
  }
  async function file() {
    if (gone.current || busy) return; const h = held(true); gone.current = true; setBusy(true); setErr(null); const m = await next(() => onSave(h));
    if (m && !m.over) gone.current = false; if (alive.current) { setBusy(false); setErr(m); }
  }
  const now_ = useRef({ keep, file, ready, auto, unsaved, still, safe: false }); now_.current = { keep, file, ready, auto, unsaved, still, safe: err?.kept === true };
  useEffect(() => { if (!unsaved || busy || still) return; const t = setTimeout(() => void now_.current.keep(), 700); return () => clearTimeout(t); }, [s, note, unsaved, busy, still]);
  useEffect(() => { if (!auto || err || typing === 'figure') return; const t = setTimeout(() => void now_.current.file(), typing ? TYPING : REST); return () => clearTimeout(t); }, [s, note, why, auto, typing, err]);
  /* there was no connection: once there is one, what is here goes without being asked */
  useEffect(() => { if (!err?.wait) return; const go = () => { const x = now_.current; if (document.visibilityState !== 'hidden') void (x.auto ? x.file() : x.keep()); }; addEventListener('online', go); const t = setInterval(go, 20000); return () => { removeEventListener('online', go); clearInterval(t); }; }, [err]);
  useEffect(() => {
    alive.current = true; const hide = () => { if (document.visibilityState === 'hidden' && now_.current.unsaved && !now_.current.still) void now_.current.keep(); }, stay = (e: BeforeUnloadEvent) => { const x = now_.current; if (x.unsaved && !x.still && !x.safe && !leavingNow()) e.preventDefault(); };
    document.addEventListener('visibilitychange', hide); addEventListener('beforeunload', stay);
    return () => { alive.current = false; document.removeEventListener('visibilitychange', hide); removeEventListener('beforeunload', stay); const x = now_.current; if (x.still) return; if (x.ready) void x.file(); else if (x.unsaved) void x.keep(); };
  }, []);
  const says = busy ? (ms ? 'Menyimpan' : z('Saving')) : still ? (ms ? 'Tekan Selesai untuk menyimpan jawapan ini.' : z('Press Done to save these answers.')) : ready ? (untold ? (ms ? 'Tulis namanya di atas, atau tekan Selesai.' : z('Write its name above, or press Done.')) : hold_ ? (ms ? 'Yang lain pilihan. Tekan Selesai apabila siap.' : z('The rest is optional. Press Done when you have finished.')) : typing ? '' : (ms ? 'Menyimpan ke dalam rekod' : z('Saving to the record')))
    : asks && complete ? (ms ? 'Tulis sebabnya, kemudian ia disimpan.' : z('Write the reason, then it is saved.')) : at && !unsaved ? (ms ? `Draf disimpan ${at}` : curLang() === 'zh' ? `草稿已保存 ${at}` : `Draft saved ${at}`) : (ms ? 'Disimpan dengan sendirinya' : z('Saves by itself'));
  /* a question that is answered folds into one line and the next one opens; pressing the line opens it again. Figures that are
     typed stay as they are. "Show every question" turns the folding off. */
  const many = f.items.length > 1; const [every, setEvery] = useState(allOpen); const [again, setAgain] = useState<string | null>(null); const box = useRef<HTMLFormElement>(null);
  const has = (i: Item) => typeof s[i.k] === 'number'; const now = !many || every ? null : again ?? f.items.find(i => i.type !== 'number' && !has(i))?.k ?? '';
  const shows = (i: Item) => now === null || i.type === 'number' || now === i.k;
  const answer = (k: string, n: number) => { setS(v => ({ ...v, [k]: n })); setAgain(null); if (many && !every) setTimeout(() => { if (document.activeElement && document.activeElement !== document.body) return; (box.current?.querySelector<HTMLElement>('[data-now]') ?? box.current?.querySelector<HTMLElement>('button.btn'))?.focus({ preventScroll: true }); }, 30); };
  const flip = () => { const v = !every; setEvery(v); setAgain(null); try { localStorage.setItem(FOLD, v ? '1' : '0'); } catch { /* not kept */ } };
  const buttons = complete && changed ? <div className="flex shrink-0 gap-2" data-testid="form-buttons"><button type="button" className="btn !py-2" disabled={busy || !ready} onClick={() => void file()} data-testid="form-done">{ms ? 'Selesai' : z('Done')}</button></div>
    : many ? <div className="flex shrink-0 gap-2" data-testid="form-buttons"><button type="button" className="btn-ghost !py-2" disabled={busy || empty || !changed} onClick={() => void keep().then(ok => { if (ok) onClose(); })} data-testid="form-keep">{ms ? 'Simpan draf' : z('Save draft')}</button></div> : null;
  const ask = (i: Item) => { const id = `as-${f.key}-${i.k}`, side = many ? undefined : buttons ?? undefined;
    if (i.type === 'scale' || i.type === 'choice') return <Rating id={id} f={f} i={i} value={s[i.k]} tx={tx} side={side} onPick={n => answer(i.k, n)} />;
    if (i.type === 'number') return <Beside side={side}><div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"><Figure id={id} value={s[i.k]} dp={i.dp} min={i.min} required={!i.optional} onChange={n => setS(v => { const x = { ...v }; if (n === undefined) delete x[i.k]; else x[i.k] = n; return x; })} />
      <span className="text-sm text-ink-soft">{i.unit}{i.optional ? `${i.unit ? ' ' : ''}(${ms ? 'pilihan' : z('optional')})` : ''}</span></div></Beside>;
    return <Beside side={side}><div className="flex gap-2" role="radiogroup" aria-label={tx(i.label)} id={id}>
      {([[0, ms ? 'Tidak' : z('No')], [1, ms ? 'Ya' : z('Yes')]] as const).map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={s[i.k] === v} onClick={() => answer(i.k, v)} data-value={v}
          className={`min-h-[2.75rem] min-w-[4.5rem] rounded-full border px-4 py-1.5 text-sm font-semibold ${s[i.k] === v ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white'}`}>{l}</button>))}</div></Beside>; };
  const typed = f.items.every(i => i.type === 'number');
  return (
    <form ref={box} data-nosave={err && !err.kept ? undefined : true} onSubmit={e => { e.preventDefault(); if (ready) void file(); }} onKeyDown={e => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement && ready) { e.preventDefault(); void file(); } }}
      onFocus={e => setTyping(e.target.hasAttribute('data-figure') ? 'figure' : e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement ? 'words' : '')} onBlur={() => setTyping('')} className="mt-3 grid gap-3 border-t border-line pt-3">
      {mine && <Guide>{ms ? `Kurang seminit: ${f.items.length} soalan, setiap satu hanya perlu ditekan. Tiada jawapan yang salah. Ia disimpan dengan sendirinya. Untuk mengubah jawapan kemudian, tekan Ubah.` : z(`Under a minute: ${f.items.length} ${f.items.length === 1 ? 'question' : 'questions'}, each one a tap. There are no wrong answers. It saves by itself. To change an answer later, press Change.`)}</Guide>}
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
      <div className="max-w-3xl scroll-mb-32"><label className="label" htmlFor={`as-${f.key}-note`}>{tell ? tx(tell) : ms ? 'Catatan (pilihan)' : z('Note (optional)')}</label>
        <textarea id={`as-${f.key}-note`} className="field !py-2" rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} placeholder={tell ? (ms ? 'cth. Krim herba, dua kali sehari' : z('e.g. A herbal cream, twice a day')) : f.rater === 'patient' ? (ms ? 'cth. Lebih gatal pada waktu malam' : z('e.g. Itchier at night')) : ms ? 'cth. Dinilai di bawah cahaya yang sama seperti Hari 0' : z('e.g. Assessed under the same light as Day 0')} /></div>}
      {/* where the scale comes from is for whoever grades: in English, and not shown to a participant */}
      {(f.own || !mine) && <p className="text-[0.6875rem] leading-snug text-ink-mute">{f.own ? tx(OWN_NOTE) : f.source}</p>}
      {asks && <ReasonField id={`as-${f.key}-why`} value={why} onChange={setWhy} />}
      {wrong && wrong.type === 'number' && (!typing || s[wrong.k] > wrong.max) && <Note tone="error">{`${tx(wrong.label)}: ${ms ? `antara ${wrong.min} dan ${wrong.max}` : z(`between ${wrong.min} and ${wrong.max}`)}.`}</Note>}
      {err && <Note tone={err.kept ? 'warn' : 'error'}>{err.kept ? <><b>{ms ? 'Belum dihantar.' : z('Not sent yet.')}</b> {keptText(ms)}</> : <>{ms ? 'Belum disimpan.' : z('Not saved yet.')} {err.text}</>}{!err.over && <> <button type="button" className="font-semibold underline" onClick={() => { setErr(null); void (ready ? file() : keep()); }} data-testid="form-again">{ms ? 'Cuba lagi' : z('Try again')}</button></>}</Note>}
      <div className={many ? 'sticky bottom-0 z-10 [.fx-win_&]:-bottom-4 sm:[.fx-win_&]:-bottom-5 -mx-3 -mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-b-xl border-t border-line bg-white px-3 py-2' : 'flex flex-wrap items-center gap-x-4 gap-y-1'}>
        {many && total !== null && !(f.flag && f.items.every(i => i.type === 'yesno')) && <p className="text-sm" data-testid="form-total"><span className="text-ink-soft">{f.kind === 'measure' && f.key !== 'acne_count' ? (ms ? 'Min' : z('Mean')) : (ms ? 'Skor' : z('Score'))}: </span><b className="tabular-nums">{total}</b>{f.unit ? ` ${f.unit}` : ''}{f.max ? <span className="text-ink-mute"> / {f.max}</span> : null}{band ? ` · ${tx(band)}` : ''}</p>}
        {left > 0 && many && <p className="text-sm text-ink-soft" aria-live="polite" data-testid="form-left">{ms ? `${left} soalan lagi.` : z(`${left} ${left === 1 ? 'question' : 'questions'} left.`)}</p>}
        {!err && says && <p className="text-xs text-ink-mute" role="status" data-testid="form-says">{says}</p>}
        {!noteOpen && <button type="button" className="min-h-[2.75rem] text-sm font-semibold text-brand-deep underline-offset-2 hover:underline" onClick={() => setNoteOpen(true)} data-testid="note-open">{ms ? 'Tambah catatan (pilihan)' : z('Add a note (optional)')}</button>}
        {row && draft && <button type="button" className="min-h-[2.75rem] text-sm font-semibold text-rose-700 underline-offset-2 hover:underline" disabled={busy} onClick={() => { /* back to what is in the record, so that a try after a lost connection throws them away too */ setS(row.scores); setNote(row.note); setWhy(''); gone.current = true; void next(() => onDraft(null)).then(m => { if (m) { gone.current = false; if (alive.current) setErr(m); } else onClose(); }); }} data-testid="form-undo">{ms ? 'Buang perubahan ini' : z('Discard these changes')}</button>}
        {many && <div className="ml-auto">{buttons}</div>}
      </div>
    </form>
  );
}
