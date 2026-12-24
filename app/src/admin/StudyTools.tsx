import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Archive, ArchiveRestore, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { pick, two } from '../lib/i18n';
import type { Study } from '../lib/types';
import { useDirectory } from '../lib/doctor';
import { studyClinics } from '../lib/forms';
import type { Instrument } from '../lib/instruments';
import { BLOCKS, CONCERNS, FOCI, isFocus, joinFormOf, VISIT_PLANS, type Block, type Focus, type JoinForm, type QType, type Question } from '../lib/joinForm';
import { Note } from '../components/ui';
import { refreshInbox } from '../lib/inbox';
import { NO_WORDS, trimWords, useTt, Words3 } from './words';

/** Around the study form: it is brought into view and its heading takes the focus, wherever Edit was pressed. */
export function FormFrame({ title, children }: { title: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement | null>(null); const head = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
    head.current?.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'start', behavior: quiet ? 'auto' : 'smooth' });
  }, []);
  return <div ref={box} className="scroll-mt-20" data-testid="study-form-frame"><h3 ref={head} tabIndex={-1} className="mb-2 font-semibold outline-none">{title}</h3>{children}</div>;
}

/** Ready visit plans: choosing one fills the days, which can still be typed by hand. */
export function VisitPlan({ value, onPick }: { value: string; onPick: (days: string) => void }) {
  const { tt } = useTt(); const flat = value.split(/[\s,;]+/).filter(Boolean).join(',');
  const name = (d: number[]) => pick(`Day ${d.join(', ')}`, `Hari ${d.join(', ')}`, `第 ${d.join('、')} 天`);
  return (
    <div className="mb-2"><label className="label" htmlFor="st-plan">{tt('Visit template', 'Templat lawatan')}</label>
      <select id="st-plan" className="field !py-2" value={VISIT_PLANS.some(p => p.key === flat) ? flat : ''} onChange={e => { if (e.target.value) onPick(e.target.value.split(',').join(', ')); }}>
        <option value="">{tt('My own days (type them below)', 'Hari saya sendiri (taip di bawah)')}</option>
        {VISIT_PLANS.map(p => <option key={p.key} value={p.key}>{name(p.days)}</option>)}
      </select></div>
  );
}

/* ── the join form, by what the study is about ── */
export interface JoinDraft { focus: Focus | ''; concerns: string[]; blocks: Block[]; questions: Question[] }
export function joinDraft(s: Study | null): JoinDraft { const j = joinFormOf(s); return { focus: isFocus(s?.focus) ? s.focus : '', ...j }; }
export function joinRow(d: JoinDraft): { focus: Focus | null; join_form: JoinForm } {
  if (!d.focus) return { focus: null, join_form: {} };
  return { focus: d.focus, join_form: { concerns: d.concerns, blocks: d.blocks, questions: d.questions.map(q => ({ k: q.k, type: q.type, label: trimWords(q.label), ...(q.type === 'one' || q.type === 'many' ? { options: (q.options ?? []).map(trimWords) } : {}), required: q.required })) } };
}

function Ticks({ legend, all, value, onChange, testid }: { legend: string; all: [string, string][]; value: string[]; onChange: (v: string[]) => void; testid: string }) {
  return (
    <fieldset data-testid={testid} className="ask"><legend className="label">{legend}</legend>
      <div className="picks">{all.map(([k, name]) => { const on = value.includes(k); return (
        <label key={k} data-value={k} className="pick">
          <input type="checkbox" className="sr-only" checked={on} onChange={() => onChange(on ? value.filter(x => x !== k) : all.map(a => a[0]).filter(x => x === k || value.includes(x)))} />{name}</label>); })}</div>
    </fieldset>
  );
}

function QuestionEditor({ q, n, onChange, onRemove }: { q: Question; n: number; onChange: (q: Question) => void; onRemove: () => void }) {
  const { tt } = useTt(); const choices = q.type === 'one' || q.type === 'many'; const opts = q.options ?? [];
  return (
    <li className="grid gap-3 rounded-xl border border-line bg-white p-3" data-question={q.k}>
      <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{tt('Question', 'Soalan')} {n}</span>
        <select className="field !w-auto !py-1.5 text-sm" aria-label={tt(`Kind of answer ${n}`, `Jenis jawapan ${n}`)} value={q.type} onChange={e => { const type = e.target.value as QType; onChange({ ...q, type, options: type === 'one' || type === 'many' ? (opts.length ? opts : [NO_WORDS, NO_WORDS]) : undefined }); }}>
          <option value="one">{tt('One choice', 'Satu pilihan')}</option><option value="many">{tt('Several choices', 'Beberapa pilihan')}</option><option value="yesno">{tt('Yes or no', 'Ya atau tidak')}</option><option value="text">{tt('Short text', 'Teks ringkas')}</option><option value="number">{tt('A number', 'Satu nombor')}</option></select>
        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#276AA5]" checked={q.required} onChange={e => onChange({ ...q, required: e.target.checked })} />{tt('Must be answered', 'Mesti dijawab')}</label>
        <button type="button" className="ml-auto rounded-lg p-1.5 text-ink-soft hover:bg-rose-50 hover:text-rose-700" aria-label={tt(`Remove question ${n}`, `Buang soalan ${n}`)} onClick={onRemove}><Trash2 className="h-4 w-4" /></button></div>
      <Words3 id={`jq-${q.k}`} label={tt('The question', 'Soalan itu')} max={300} value={q.label} onChange={label => onChange({ ...q, label })} />
      {choices && opts.map((o, i) => (
        <div key={i} className="flex items-end gap-2"><div className="min-w-0 flex-1"><Words3 id={`jq-${q.k}-${i}`} label={tt(`Choice ${i + 1}`, `Pilihan ${i + 1}`)} max={160} value={o} onChange={w => onChange({ ...q, options: opts.map((x, j) => j === i ? w : x) })} /></div>
          <button type="button" disabled={opts.length <= 2} className="mb-1 rounded-lg p-2 text-ink-soft hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30" aria-label={tt(`Remove choice ${i + 1}`, `Buang pilihan ${i + 1}`)} onClick={() => onChange({ ...q, options: opts.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></button></div>))}
      {choices && opts.length < 15 && <button type="button" className="btn-ghost justify-self-start !py-1.5 text-sm" onClick={() => onChange({ ...q, options: [...opts, NO_WORDS] })}><Plus className="h-4 w-4" aria-hidden />{tt('Add a choice', 'Tambah pilihan')}</button>}
    </li>
  );
}

/** What the study is about, and the join form that goes with it: the concerns offered, the groups of questions shown,
    the admin's own questions, and the assessment forms that suit it (a button, never ticked by itself). */
export function JoinFormEditor({ value, onChange, forms, ticked, onTick }: { value: JoinDraft; onChange: (d: JoinDraft) => void; forms: Instrument[]; ticked: string[]; onTick: (keys: string[]) => void }) {
  const { tt } = useTt(); const d = value;
  const suggested = d.focus ? FOCI[d.focus].forms.filter(k => forms.some(f => f.key === k)) : []; const missing = suggested.filter(k => !ticked.includes(k));
  const next = () => { let n = 1; while (d.questions.some(q => q.k === `q${n}`)) n++; return `q${n}`; };
  return (
    <fieldset className="seg" data-testid="join-form-editor"><legend>{tt('The join form', 'Borang penyertaan')}</legend>
      <div className="grid gap-4">
      <div><label className="label" htmlFor="st-focus">{tt('What the study is about', 'Kajian ini tentang apa')}</label>
        <select id="st-focus" className="field" value={d.focus} onChange={e => { const k = e.target.value; onChange(isFocus(k) ? { ...d, focus: k, concerns: FOCI[k].concerns, blocks: FOCI[k].blocks } : { ...joinDraft(null) }); }}>
          <option value="">{tt('Not set: the usual join form', 'Tidak ditetapkan: borang penyertaan biasa')}</option>
          {(Object.keys(FOCI) as Focus[]).map(k => <option key={k} value={k}>{two(FOCI[k].name)}</option>)}
        </select>
        <p className="mt-1 text-xs text-ink-mute">{tt('It sets the concerns and questions on the join form. You can change each one below.', 'Ia menetapkan masalah kulit dan soalan pada borang penyertaan. Anda boleh mengubah setiap satu di bawah.')}</p></div>
      {d.focus && <>
        {suggested.length > 0 && <div className="rounded-xl bg-brand-soft/60 p-3 text-sm" data-testid="suggested-forms">
          <p>{tt('Forms that suit this study:', 'Borang yang sesuai dengan kajian ini:')} <b>{suggested.map(k => two(forms.find(f => f.key === k)!.title)).join(', ')}</b></p>
          {missing.length > 0 && <button type="button" className="btn-ghost mt-2 !py-1.5 text-sm" onClick={() => onTick(missing)}>{tt('Tick these forms', 'Tandakan borang ini')}</button>}</div>}
        <Ticks testid="join-concerns" legend={tt('Skin concerns offered', 'Masalah kulit yang ditawarkan')} all={Object.keys(CONCERNS).map(k => [k, two(CONCERNS[k])])} value={d.concerns} onChange={concerns => onChange({ ...d, concerns })} />
        <Ticks testid="join-blocks" legend={tt('Questions about the skin', 'Soalan tentang kulit')} all={(Object.keys(BLOCKS) as Block[]).map(k => [k, two(BLOCKS[k])])} value={d.blocks} onChange={b => onChange({ ...d, blocks: b as Block[] })} />
        <p className="-mt-2 text-xs text-ink-mute">{tt('Skin type, pregnancy and allergies are always asked.', 'Jenis kulit, kehamilan dan alahan sentiasa ditanya.')}</p>
        <div className="grid gap-3" data-testid="own-questions"><span className="text-sm font-semibold">{tt('Your own questions', 'Soalan anda sendiri')} ({d.questions.length}/10)</span>
          {d.questions.length > 0 && <ol className="grid gap-3">{d.questions.map((q, i) => <QuestionEditor key={q.k} q={q} n={i + 1} onChange={x => onChange({ ...d, questions: d.questions.map(y => y.k === q.k ? x : y) })} onRemove={() => onChange({ ...d, questions: d.questions.filter(y => y.k !== q.k) })} />)}</ol>}
          {d.questions.length < 10 && <button type="button" className="btn-ghost justify-self-start !py-2 text-sm" data-testid="add-question" onClick={() => onChange({ ...d, questions: [...d.questions, { k: next(), type: 'one', label: NO_WORDS, options: [NO_WORDS, NO_WORDS], required: false }] })}><Plus className="h-4 w-4" aria-hidden />{tt('Add a question', 'Tambah soalan')}</button>}
          <p className="text-xs text-ink-mute">{tt('Ask only what the study needs. An answer cannot be changed after joining, and it keeps the words of the question as they were asked.', 'Tanya hanya apa yang diperlukan oleh kajian. Jawapan tidak boleh diubah selepas menyertai, dan ia mengekalkan perkataan soalan seperti yang ditanya.')}</p></div>
      </>}
      </div>
    </fieldset>
  );
}

/* ── the clinics of a study ── */
export function ClinicTicks({ studyId, value, onChange }: { studyId?: string; value: string[] | null; onChange: (v: string[], first?: boolean) => void }) {
  const { tt } = useTt(); const dir = useDirectory();
  useEffect(() => { let live = true; if (value === null) { if (studyId) void studyClinics(studyId).then(v => { if (live) onChange(v, true); }); else onChange([], true); } return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studyId]);
  if (!dir || value === null) return null;
  return (
    <fieldset className="seg" data-testid="study-clinics"><legend>{tt('Clinics that run this study', 'Klinik yang menjalankan kajian ini')}</legend>
      {dir.clinics.length === 0 ? <p className="text-sm text-ink-soft">{tt('No clinic is listed yet. Add one under Members, Doctors, assessors and clinics.', 'Belum ada klinik disenaraikan. Tambah di bawah Ahli, Doktor, penilai dan klinik.')}</p>
        : <div className="grid gap-1.5 sm:grid-cols-2">{dir.clinics.map(c => { const on = value.includes(c.id); return (
          <label key={c.id} className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-sm ${on ? 'border-brand bg-brand-soft/50' : 'border-line bg-white'}`}>
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#276AA5]" checked={on} data-clinic={c.id} onChange={() => onChange(on ? value.filter(x => x !== c.id) : [...value, c.id])} />
            <span className="min-w-0"><span className="block break-words font-semibold">{c.name}</span><span className="block text-xs text-ink-soft">{[c.state, c.phone].filter(Boolean).join(' · ')}</span></span></label>); })}</div>}
      <p className="mt-1 text-xs text-ink-mute">{value.length ? tt('Participants can choose only these clinics. Their doctors and assessors see this study in My patients once it is open.', 'Peserta hanya boleh memilih klinik ini. Doktor dan penilainya melihat kajian ini di Pesakit saya setelah ia dibuka.') : tt('None ticked: participants can choose any listed clinic.', 'Tiada ditandakan: peserta boleh memilih mana-mana klinik yang disenaraikan.')}</p>
    </fieldset>
  );
}
/** Keep the study's clinics as ticked. Answers with what went wrong, or ''. */
export async function saveClinics(study: string, before: string[], after: string[]): Promise<string> {
  const add = after.filter(x => !before.includes(x)), gone = before.filter(x => !after.includes(x));
  if (gone.length) { const { error } = await supabase.from('fx_study_clinics').delete().eq('study_id', study).in('clinic_id', gone); if (error) return message(error); }
  if (add.length) { const { error } = await supabase.from('fx_study_clinics').insert(add.map(clinic_id => ({ study_id: study, clinic_id }))); if (error) return message(error); }
  return '';
}

/* ── putting a study away, and removing it for good ── */
/** `back`: the one press that returns an archived study, among its everyday buttons. `away`: archiving it, and removing it for good,
    behind a line of their own at the end of the study. */
export function PutAway({ study, part, onDone }: { study: Study; part: 'back' | 'away'; onDone: () => void }) {
  const { tt } = useTt(); const { isAdmin } = useAuth(); const [ask, setAsk] = useState(false); const [code, setCode] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function put(status: Study['status']) {
    if (status === 'archived' && !confirm(tt('Archive this case study? It leaves the list, the members\' cards, the reminders and the join form, and anyone still asking for access is cleared. Nothing is deleted, participants keep their tickets, and you can bring it back.', 'Arkibkan kajian kes ini? Ia keluar daripada senarai, kad ahli, peringatan dan borang penyertaan, dan sesiapa yang masih meminta akses dikosongkan. Tiada apa-apa dipadam, peserta mengekalkan tiket mereka, dan anda boleh mengembalikannya.'))) return;
    setBusy(true); setErr('');
    const { error } = await supabase.from('fx_studies').update({ status }).eq('id', study.id);
    setBusy(false); if (error) setErr(message(error)); else { refreshInbox(); onDone(); }
  }
  async function remove(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const { data, error } = await supabase.rpc('fx_remove_study', { p_study: study.id, p_code: code.trim() });
    if (error) {
      setBusy(false);
      setErr(message(error)); return;
    }
    /* the rows are gone; its stored attachments go next. A file that stays behind is unreachable, so it is said, not hidden. */
    const files = ((data as { files?: unknown } | null)?.files ?? []) as string[];
    const left = Array.isArray(files) && files.length ? (await supabase.storage.from('fx-study').remove(files).then(r => r.error, x => x)) : null;
    setBusy(false);
    if (left) alert(tt('The case study is removed, but its attachments could not be deleted. Tell whoever looks after the storage.', 'Kajian kes telah dibuang, tetapi lampirannya tidak dapat dipadam. Beritahu orang yang menjaga storan.'));
    refreshInbox(); onDone();
  }
  const old = study.status === 'archived', gone = isAdmin && study.status !== 'open';
  if (part === 'back') return old ? <><button type="button" className="btn-ghost !py-1.5 text-sm" disabled={busy} onClick={() => void put('closed')} data-testid="study-restore"><ArchiveRestore className="h-4 w-4" aria-hidden />{tt('Bring back', 'Kembalikan')}</button>{err && <div className="w-full"><Note tone="error">{err}</Note></div>}</> : null;
  if (old && !gone) return null;
  return (
    <details className="group/away mt-4 border-t border-line pt-1" data-testid="study-away"><summary className="flex min-h-[2.75rem] cursor-pointer list-none items-center gap-1 text-sm font-semibold text-ink-soft [&::-webkit-details-marker]:hidden"><ChevronDown className="h-4 w-4 -rotate-90 transition-transform group-open/away:rotate-0" aria-hidden />{old ? tt('Remove this study', 'Buang kajian ini') : gone ? tt('Archive or remove this study', 'Arkibkan atau buang kajian ini') : tt('Archive this study', 'Arkibkan kajian ini')}</summary>
      <div className="flex flex-wrap gap-2 pb-1">
      {!old && <button type="button" className="btn-ghost !py-1.5 text-sm" disabled={busy} onClick={() => void put('archived')} data-testid="study-archive"><Archive className="h-4 w-4" aria-hidden />{tt('Archive', 'Arkibkan')}</button>}
      {gone && !ask && <button type="button" className="btn-ghost !py-1.5 text-sm text-rose-700" onClick={() => { setAsk(true); setErr(''); }} data-testid="study-remove"><Trash2 className="h-4 w-4" aria-hidden />{tt('Remove permanently', 'Buang selama-lamanya')}</button>}
      {ask && <form onSubmit={remove} className="grid w-full gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm" data-testid="study-remove-form">
        <p className="font-semibold text-rose-900">{tt('Remove this case study for good?', 'Buang kajian kes ini selama-lamanya?')}</p>
        <p className="text-rose-900">{tt('Its protocol, invitations, requests and attachments are deleted and cannot be brought back. Only a study nobody has joined can be removed: with tickets, archive it, or erase each ticket under Personal data rights first.', 'Protokol, jemputan, permintaan dan lampirannya dipadam dan tidak boleh dikembalikan. Hanya kajian yang belum disertai sesiapa boleh dibuang: jika ada tiket, arkibkan, atau padam setiap tiket di bawah Hak data peribadi dahulu.')}</p>
        <label className="label !mb-0" htmlFor={`rm-${study.code}`}>{tt('Type the ticket code to confirm:', 'Taip kod tiket untuk mengesahkan:')} <b>{study.code}</b></label>
        <input id={`rm-${study.code}`} className="field !py-2 uppercase sm:max-w-[12rem]" autoComplete="off" value={code} onChange={e => setCode(e.target.value)} />
        <div className="flex flex-wrap gap-2"><button className="btn !bg-rose-700 !text-white !py-2 text-sm" disabled={busy || code.trim().toUpperCase() !== study.code}>{tt('Remove for good', 'Buang selama-lamanya')}</button><button type="button" className="btn-ghost !py-2 text-sm" onClick={() => { setAsk(false); setCode(''); setErr(''); }}>{tt('Cancel', 'Batal')}</button></div>
      </form>}
      {err && <div className="w-full"><Note tone="error">{err}</Note></div>}
      </div>
    </details>
  );
}
