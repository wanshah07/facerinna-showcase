import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, HeartPulse, PhoneCall } from 'lucide-react';
import { message } from '../lib/supabase';
import { bring } from '../lib/inView';
import { useLang, z } from '../lib/i18n';
import { ACTION, OUTCOME, SEVERITY, STATUS, URGENT, WHAT, byNeed, clinicReactions, clinicTodo, followReaction, myReactions, onReaction, reportReaction, sourceText, staffReactions, urgent, whatText, word,
  type MyReaction, type Reaction, type ReactionStatus } from '../lib/reactions';
import { Badge, Note, fmtDate } from './ui';
import { Chips } from './ui/choices';

/* Reactions to the product, wherever somebody reports or follows one up: on a participant's ticket, in the doctor's record
   of a patient, and in the admin's. The list across studies is admin/ReactionsCard.tsx. */

function useTt() { const { lang } = useLang(); const ms = lang === 'ms'; return { ms, tt: (en: string, my: string) => (ms ? my : z(en)) }; }
export const STATUS_COLOUR: Record<ReactionStatus, 'red' | 'amber' | 'green'> = { open: 'red', following: 'amber', closed: 'green' };

/** What to do now, before anybody answers. `strong` when something was chosen that cannot wait. `again`: the same words a second time,
    where the thumb is, since the first ones have scrolled away by then. */
export function Advice({ strong, again = false }: { strong: boolean; again?: boolean }) {
  const { tt } = useTt();
  return (
    <div className="grid gap-2 text-sm" data-testid={again ? 'reaction-advice-again' : 'reaction-advice'} data-strong={strong}>
      <p className="font-semibold">{tt('Stop using the product.', 'Berhenti menggunakan produk itu.')}</p>
      <div className={`flex items-start gap-2 rounded-xl border p-3 ${strong ? 'border-rose-600 bg-rose-700 text-white' : 'border-rose-200 bg-rose-50 text-rose-900'}`} role={strong && again ? 'alert' : undefined}>
        <PhoneCall className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        <p className="min-w-0"><b>{tt('Swelling of the face, trouble breathing or a severe reaction?', 'Muka bengkak, sukar bernafas atau tindak balas yang teruk?')}</b>{' '}
          {tt('Go to the nearest emergency department or call 999 at once. Do not wait for the team to answer.', 'Pergi ke jabatan kecemasan terdekat atau hubungi 999 dengan segera. Jangan tunggu jawapan daripada pasukan.')}{' '}
          <a href="tel:999" className={`font-bold underline underline-offset-2 ${strong ? '' : 'text-rose-800'}`}>{tt('Call 999', 'Hubungi 999')}</a></p>
      </div>
    </div>
  );
}

/** The report itself: tap what happened, add a note, send. The same for a participant, a doctor and the team. */
function ReportForm({ enrolmentId, own, onDone, onCancel }: { enrolmentId: string; own: boolean; onDone: (what: string[]) => void; onCancel: () => void }) {
  const { ms, tt } = useTt(); const [what, setWhat] = useState<string[]>([]); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const strong = what.some(w => URGENT.includes(w)); const again = useRef<HTMLDivElement>(null);
  /* something that cannot wait was tapped: 999 comes into view beside the thumb, wherever on the page the form stands */
  useEffect(() => { if (own && strong) bring(again.current); }, [own, strong]);
  async function send(e: FormEvent) {
    e.preventDefault(); if (busy) return;
    if (!what.length) { setErr(tt('Tap what happened first.', 'Tekan apa yang berlaku dahulu.')); return; }
    setBusy(true); setErr('');
    try { await reportReaction(enrolmentId, what, note.trim()); onDone(what); } catch (x) { setErr(message(x)); setBusy(false); }
  }
  return (
    <form onSubmit={send} tabIndex={-1} className="mt-2 grid scroll-mt-36 gap-3 rounded-xl border border-line bg-white p-3 outline-none" data-testid="reaction-form">
      {own && <Advice strong={strong} />}
      <Chips multi required ms={ms} legend={own ? tt('What happened? Tap everything that fits.', 'Apa yang berlaku? Tekan semua yang berkenaan.') : tt('What happened to the patient? Tap everything that fits.', 'Apa yang berlaku kepada pesakit? Tekan semua yang berkenaan.')} options={own ? WHAT : WHAT.map(w => (w[0] === 'swelling' ? ['swelling', 'Swelling where the product was used', 'Bengkak di tempat produk digunakan'] as const : w))} value={what} onChange={v => { setWhat(v); setErr(''); }} testid="reaction-what" />
      <div><label className="label" htmlFor={`rn-${enrolmentId}`}>{own ? tt('Anything else we should know? (optional)', 'Ada perkara lain yang perlu kami tahu? (pilihan)') : tt('Note (optional)', 'Catatan (pilihan)')}</label>
        <textarea id={`rn-${enrolmentId}`} className="field" rows={3} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} placeholder={own ? tt('e.g. It started last night, on my left cheek', 'cth. Ia bermula malam tadi, di pipi kiri saya') : tt('e.g. Told us by phone. It started last night.', 'cth. Memberitahu kami melalui telefon. Ia bermula malam tadi.')} /></div>
      {err && <Note tone="error">{err}</Note>}
      {own && strong && <div ref={again} className="scroll-mb-4"><Advice strong again /></div>}
      <div className="flex flex-wrap gap-2"><button className="btn min-h-[2.75rem] !py-2" disabled={busy} data-testid="reaction-send">{own ? tt('Tell the team', 'Beritahu pasukan') : tt('Save the report', 'Simpan laporan')}</button>
        <button type="button" className="btn-ghost min-h-[2.75rem] !py-2" onClick={onCancel}>{tt('Cancel', 'Batal')}</button></div>
    </form>
  );
}

/* "Report the reaction", pressed somewhere else on the ticket: the form opens here, in view */
const OPEN = 'fx-reaction-open'; export const openReport = (enrolment: string) => { window.dispatchEvent(new CustomEvent(OPEN, { detail: enrolment })); };

/** On a participant's ticket, all the time, not only at a visit. Shows nothing until the database can take a report. */
export function MyReactions({ enrolmentId, canReport }: { enrolmentId: string; canReport: boolean }) {
  const { tt } = useTt(); const [rows, setRows] = useState<MyReaction[] | null>(null); const [open, setOpen] = useState(false); const [told, setTold] = useState(false); const [strong, setStrong] = useState(false); const box = useRef<HTMLDivElement>(null);
  /* the form is long and closes when it is sent: what was said, and what to do, is brought to where the person is looking */
  const show = (sel: string) => setTimeout(() => bring(box.current?.querySelector(sel), true), 30);
  useEffect(() => { const f = (e: Event) => { if ((e as CustomEvent<string>).detail !== enrolmentId || !canReport) return; setOpen(true); setTold(false); setStrong(false); show('[data-testid="reaction-form"]'); }; window.addEventListener(OPEN, f); return () => window.removeEventListener(OPEN, f); }, [enrolmentId, canReport]);
  const load = useCallback(() => myReactions(enrolmentId).then(setRows), [enrolmentId]);
  useEffect(() => { void load(); return onReaction(s => { if (s.enrolment === enrolmentId) { if (s.fresh) setTold(true); void load(); } }); }, [load, enrolmentId]);
  if (!rows || (!canReport && !rows.length)) return null;
  const said: Record<ReactionStatus, string> = { open: tt('With the team', 'Dengan pasukan'), following: tt('The team is following up', 'Pasukan sedang membuat susulan'), closed: tt('Closed', 'Ditutup') };
  return (
    <div ref={box} className={open || told ? 'seg !mt-0' : 'min-w-0'} data-testid="my-reactions">
      {(open || told) && <h3 className="mb-1 flex items-center gap-2 font-semibold"><HeartPulse className="h-5 w-5 shrink-0 text-rose-700" aria-hidden />{tt('A reaction to the product?', 'Tindak balas terhadap produk?')}</h3>}
      {told && !open && <div className="mb-3 grid scroll-mb-4 scroll-mt-36 gap-2 outline-none" tabIndex={-1} data-testid="reaction-told"><Note tone="ok"><b>{tt('The team has been told.', 'Pasukan telah dimaklumkan.')}</b> {tt('It is on their list to follow up.', 'Ia berada dalam senarai mereka untuk susulan.')}</Note><Advice strong={strong} /></div>}
      {canReport && !open && <>
        <button type="button" className={told ? 'btn-ghost min-h-[2.75rem] !py-2' : 'flex min-h-[3rem] w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 font-semibold text-rose-800 transition hover:border-rose-400'} onClick={() => { setOpen(true); setTold(false); setStrong(false); }} data-testid="reaction-report"><AlertTriangle className="h-4 w-4" aria-hidden />{told ? tt('Report something else', 'Laporkan perkara lain') : tt('Report a reaction', 'Laporkan tindak balas')}</button>
        {!told && <p className="mt-1.5 text-sm text-ink-soft">{tt('Tell us at once if your skin or your body reacts. You do not need to wait for your next visit.', 'Beritahu kami dengan segera jika kulit atau badan anda bertindak balas. Anda tidak perlu menunggu lawatan seterusnya.')}</p>}</>}
      {open && <ReportForm enrolmentId={enrolmentId} own onCancel={() => setOpen(false)} onDone={w => { setOpen(false); setStrong(w.some(x => URGENT.includes(x))); setTold(true); show('[data-testid="reaction-told"]'); }} />}
      {rows.length > 0 && <ul className="mt-3 grid gap-1.5" data-testid="my-reaction-list">{rows.map((r, i) => (
        <li key={`${r.at}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line px-3 py-2 text-sm" data-status={r.status}><span className="text-ink-mute">{fmtDate(r.at)}</span><span className="min-w-0 flex-1 break-words font-semibold">{whatText(r.what)}</span><Badge tone={r.status === 'closed' ? 'green' : 'blue'}>{said[r.status]}</Badge></li>))}</ul>}
    </div>
  );
}

/** What was reported, with its marks: the words, where it came from, the note, and what was changed later. */
export function ReactionLine({ r }: { r: Reaction }) {
  const { ms, tt } = useTt();
  return (
    <div className="min-w-0">
      <p className="flex flex-wrap items-center gap-1.5">{urgent(r) && <AlertTriangle className="h-4 w-4 shrink-0 text-rose-700" aria-label={tt('Needs care at once', 'Perlu perhatian segera')} />}<span className="break-words font-semibold" data-what>{whatText(r.what)}</span>
        <Badge tone={STATUS_COLOUR[r.status]}>{word(STATUS, r.status)}</Badge>{r.severity && <Badge tone={r.severity === 'serious' || r.severity === 'severe' ? 'red' : 'slate'}>{word(SEVERITY, r.severity)}</Badge>}
        {r.corrected_at && <Badge tone="blue">{tt('Answers changed to clear', 'Jawapan diubah kepada tiada')}</Badge>}{r.known && <Badge>{tt('From before the alerts', 'Dari sebelum amaran')}</Badge>}</p>
      <p className="text-xs text-ink-mute">{sourceText(r, ms)} · {fmtDate(r.opened_at)}{r.outcome ? ` · ${word(OUTCOME, r.outcome)}` : ''}</p>
      {r.note && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-soft">{r.note}</p>}
    </div>
  );
}

/** Following one up. The team grades it, says what was done and how it ended, and closes it; a clinic grades it and adds a note. */
export function FollowForm({ r, team, onDone, onCancel }: { r: Reaction; team: boolean; onDone: () => void; onCancel: () => void }) {
  const { ms, tt } = useTt(); const [sev, setSev] = useState<string[]>(r.severity ? [r.severity] : []); const [act, setAct] = useState<string[]>(r.action); const [out, setOut] = useState(r.outcome ?? '');
  const [st, setSt] = useState<string[]>([team && r.status === 'open' ? 'following' : r.status]); const [note, setNote] = useState((team ? r.staff_note : r.clinic_note) ?? ''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function save(e: FormEvent) {
    e.preventDefault(); if (busy) return;
    if (team && st[0] === 'closed' && !out) { setErr(tt('Say how it ended before closing it.', 'Nyatakan bagaimana ia berakhir sebelum menutupnya.')); return; }
    setBusy(true); setErr('');
    try { await followReaction(r, team ? { severity: sev[0] ?? null, action: act, outcome: out || null, status: st[0] as ReactionStatus, note } : { severity: sev[0] ?? null, note }); onDone(); } catch (x) { setErr(message(x)); setBusy(false); }
  }
  return (
    <form onSubmit={save} className="mt-3 grid gap-3 border-t border-line pt-3" data-testid="reaction-follow">
      <Chips ms={ms} legend={tt('How bad is it?', 'Seteruk manakah ia?')} options={SEVERITY} value={sev} onChange={setSev} clearable={false} testid="follow-severity" />
      <p className="-mt-1 text-xs text-ink-mute">{tt('Serious means a hospital stay, a danger to life, a lasting disability, or harm to an unborn child.', 'Serius bermaksud kemasukan ke hospital, ancaman kepada nyawa, hilang upaya yang kekal, atau kemudaratan kepada bayi dalam kandungan.')}</p>
      {sev[0] === 'serious' && <div data-testid="npra-note"><Note tone="warn">{tt('A serious adverse event with a notified cosmetic may have to be reported to NPRA. Check the current NPRA rule and its deadline today, with whoever is responsible for the product notification.', 'Kejadian advers yang serius dengan kosmetik bernotifikasi mungkin perlu dilaporkan kepada NPRA. Semak peraturan semasa NPRA dan tarikh akhirnya hari ini, bersama orang yang bertanggungjawab atas notifikasi produk.')}</Note></div>}
      {team && <>
        <Chips multi ms={ms} legend={tt('What was done?', 'Apa yang telah dibuat?')} options={ACTION} value={act} onChange={setAct} testid="follow-action" />
        <div><label className="label" htmlFor={`ro-${r.id}`}>{tt('How did it end?', 'Bagaimana ia berakhir?')}</label>
          <select id={`ro-${r.id}`} className="field" value={out} onChange={e => { setOut(e.target.value); setErr(''); }} data-required={st[0] === 'closed' || undefined}><option value="">{tt('Not ended yet', 'Belum berakhir')}</option>{OUTCOME.map(o => <option key={o[0]} value={o[0]}>{ms ? o[2] : z(o[1])}</option>)}</select></div>
        <Chips ms={ms} legend={tt('Where it stands', 'Statusnya')} options={STATUS} value={st} onChange={v => { setSt(v); setErr(''); }} clearable={false} testid="follow-status" />
        {r.clinic_note && <p className="whitespace-pre-wrap break-words rounded-xl bg-page p-2 text-sm"><b>{tt('Note from the clinic', 'Catatan daripada klinik')}:</b> {r.clinic_note}</p>}</>}
      <div><label className="label" htmlFor={`rf-${r.id}`}>{team ? tt('Team note (the participant and the clinic do not see it)', 'Nota pasukan (peserta dan klinik tidak melihatnya)') : tt('Note for the FACERINNA team', 'Nota untuk pasukan FACERINNA')}</label>
        <textarea id={`rf-${r.id}`} className="field" rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} placeholder={tt('e.g. Called today. Redness is fading since they stopped.', 'cth. Telah dihubungi hari ini. Kemerahan semakin pudar sejak dihentikan.')} /></div>
      {!team && <p className="text-xs text-ink-mute">{tt('The FACERINNA team records what was done and closes it.', 'Pasukan FACERINNA merekodkan apa yang dibuat dan menutupnya.')}</p>}
      {err && <Note tone="error">{err}</Note>}
      <div className="flex flex-wrap gap-2"><button className="btn min-h-[2.75rem] !py-2" disabled={busy} data-testid="follow-save">{tt('Save', 'Simpan')}</button><button type="button" className="btn-ghost min-h-[2.75rem] !py-2" onClick={onCancel}>{tt('Cancel', 'Batal')}</button></div>
    </form>
  );
}

/** In a patient's record: the reactions on this ticket, reporting one, and following each up. */
export function PatientReactions({ enrolmentId, canReport, team = false }: { enrolmentId: string; canReport: boolean; team?: boolean }) {
  const { tt } = useTt(); const [rows, setRows] = useState<Reaction[] | null>(null); const [adding, setAdding] = useState(false); const [saved, setSaved] = useState(false); const [edit, setEdit] = useState(''); const root = useRef<HTMLDivElement>(null);
  const done = () => { setSaved(true); setTimeout(() => bring(root.current?.querySelector('[data-testid="reaction-saved"]'), true), 30); };
  const load = useCallback(() => (team ? staffReactions : clinicReactions)(enrolmentId).then(setRows), [enrolmentId, team]);
  useEffect(() => { void load(); return onReaction(s => { if (s.enrolment === enrolmentId) void load(); }); }, [load, enrolmentId]);
  if (!rows) return null;
  return (
    <div ref={root} className="seg" data-jump={tt('Reactions', 'Tindak balas')} data-testid="patient-reactions">
      <h3 className="mb-2 flex items-center gap-2 font-semibold"><HeartPulse className="h-5 w-5 shrink-0 text-rose-700" aria-hidden />{tt('Reactions to the product', 'Tindak balas terhadap produk')}</h3>
      {rows.length === 0 && <p className="mb-2 text-sm text-ink-soft">{tt('None reported.', 'Tiada yang dilaporkan.')}</p>}
      <ul className="grid gap-2">{[...rows].sort(byNeed).map(r => (
        <li key={r.id} className="rounded-xl border border-line p-3" data-reaction={r.id}>
          <div className="flex flex-wrap items-start justify-between gap-2"><ReactionLine r={r} />
            {edit !== r.id && <button type="button" className="btn-ghost min-h-[2.75rem] !py-1.5 text-sm" onClick={() => { setEdit(r.id); setSaved(false); }} data-testid="reaction-edit">{tt('Follow up', 'Susulan')}</button>}</div>
          {edit === r.id && <FollowForm r={r} team={team} onDone={() => { setEdit(''); done(); }} onCancel={() => setEdit('')} />}
        </li>))}</ul>
      {saved && <div className="mt-2 scroll-mb-4 scroll-mt-36 outline-none" tabIndex={-1} data-testid="reaction-saved"><Note tone="ok">{tt('Saved. The FACERINNA team sees it on their list.', 'Disimpan. Pasukan FACERINNA melihatnya dalam senarai mereka.')}</Note></div>}
      {canReport && !adding && <button type="button" className="btn-ghost mt-2 min-h-[2.75rem] !py-1.5 text-sm" onClick={() => { setAdding(true); setSaved(false); }} data-testid="reaction-report"><AlertTriangle className="h-4 w-4" aria-hidden />{tt('Report a reaction', 'Laporkan tindak balas')}</button>}
      {adding && <ReportForm enrolmentId={enrolmentId} own={false} onCancel={() => setAdding(false)} onDone={() => { setAdding(false); done(); }} />}
    </div>
  );
}

/** At the top of a doctor's or assessor's patients: every reaction that is not closed, what waits for them first. It stays
    there until it has been looked at, so it is also the reminder. */
export function ClinicReactionList({ rows, names, onOpen }: { rows: Reaction[]; names: Record<string, string>; onOpen: (enrolment: string) => void }) {
  const { tt } = useTt(); const live = rows.filter(r => r.status !== 'closed' && names[r.enrolment_id]); if (!live.length) return null;
  const todo = live.filter(clinicTodo); const list = [...live].sort((a, b) => Number(clinicTodo(b)) - Number(clinicTodo(a)) || byNeed(a, b));
  return (
    <section className="sect mb-5" data-testid="clinic-reactions" data-todo={todo.length}>
      <h2 className="sect-head flex flex-wrap items-center gap-2"><HeartPulse className="h-5 w-5 shrink-0 text-rose-700" aria-hidden />{tt('Reactions to the product', 'Tindak balas terhadap produk')}{todo.length > 0 && <Badge tone="red">{todo.length} {tt('to look at', 'perlu dilihat')}</Badge>}</h2>
      <p className="mb-3 text-sm text-ink-soft">{todo.length > 0
        ? tt('Open the patient, press "Follow up", say how bad it is and leave a note. A severe or serious one stays marked until it has your note.', 'Buka rekod pesakit, tekan "Susulan", nyatakan seteruk manakah ia dan tinggalkan catatan. Tindak balas yang teruk atau serius kekal bertanda sehingga ada catatan anda.')
        : tt('None of these waits for you now. Each stays here until the FACERINNA team closes it.', 'Tiada yang menunggu anda sekarang. Setiap satu kekal di sini sehingga pasukan FACERINNA menutupnya.')}</p>
      <ul className="grid grid-cols-1 gap-2 [&>*]:min-w-0">{list.map(r => (
        <li key={r.id} className={`grid grid-cols-1 gap-2 rounded-xl border bg-white p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center ${clinicTodo(r) ? 'border-rose-300' : 'border-line'}`} data-reaction={r.id} data-todo={clinicTodo(r)}>
          <div className="min-w-0"><p className="break-words text-sm font-semibold text-brand-deep">{names[r.enrolment_id]}</p><ReactionLine r={r} /></div>
          <button type="button" className={`${clinicTodo(r) ? 'btn' : 'btn-ghost'} min-h-[2.75rem] justify-self-start !py-1.5 text-sm`} onClick={() => onOpen(r.enrolment_id)}>{tt('Open the patient', 'Buka rekod pesakit')}</button>
        </li>))}</ul>
    </section>
  );
}
export function ReactionBadge({ rows, id }: { rows: Reaction[]; id: string }) {
  const { tt } = useTt(); const mine = rows.filter(r => r.enrolment_id === id && r.status !== 'closed');
  return mine.length ? <span data-testid="reaction-badge" data-count={mine.length}><Badge tone={mine.some(r => r.status === 'open') ? 'red' : 'amber'}>{mine.length === 1 ? tt('Reaction', 'Tindak balas') : `${mine.length} ${tt('reactions', 'tindak balas')}`}</Badge></span> : null;
}
