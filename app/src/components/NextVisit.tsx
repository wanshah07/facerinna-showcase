import { useState, type FormEvent } from 'react';
import { CalendarClock, CheckCircle2 } from 'lucide-react';
import { message } from '../lib/supabase';
import { two, useLang, z } from '../lib/i18n';
import { formAt, visitName } from '../lib/instruments';
import { useForms } from '../lib/forms';
import { useMarks } from '../lib/formMarks';
import { nextVisit, todayHere, visitOn } from '../lib/visits';
import { apptTime, fromField, setAppointment, toField, useAppointments, type Appointment } from '../lib/clinicDay';
import { Note, fmtDate } from './ui';
import { saidSaved } from '../lib/toast';

/** "today", "tomorrow", "in 14 days" */
export function inDays(n: number, ms: boolean): string {
  if (n <= 0) return ms ? 'hari ini' : z('today');
  if (n === 1) return ms ? 'esok' : z('tomorrow');
  return ms ? `${n} hari lagi` : z(`in ${n} days`);
}

/** the mark of a visit with a form missing, as on the tracking card */
export const Missing = () => <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full border-2 border-amber-500 text-[0.625rem] font-bold leading-none text-amber-700" role="img" aria-label={two(['a form is missing', 'ada borang yang belum diisi'])}>!</span>;

/** The next visit of one ticket, where it cannot be missed: the day, the date, how far away it is, and every visit in
    order. It works itself out from the days of the study and Day 0 of the ticket, so nobody has to add it; a time the clinic or
    the team agreed with the participant takes the place of the worked-out date. When a study has a single visit there is no
    next one, and the team is told how to add more. With `enrolmentId` the times are read; `canSet` lets the clinic and the team set one.
    With `instruments` a visit behind is ticked when its forms are in (a participant: their own) and marked when one is missing; without them
    nothing is claimed about it. */
export default function NextVisit({ visits, startedOn, status, who, jump, enrolmentId, instruments, canSet = false }: { /** the forms of the study */ instruments?: string[]; visits: number[] | null | undefined; startedOn: string; status: string; who: 'participant' | 'clinic' | 'team'; jump?: string; enrolmentId?: string; canSet?: boolean }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en)); const times = useAppointments(enrolmentId, Boolean(enrolmentId)); const [edit, setEdit] = useState(false); const { forms } = useForms(); const marks = useMarks(instruments ? enrolmentId : undefined);
  if (status === 'withdrawn' || status === 'declined' || status === 'completed') return null;
  const days = [...new Set(visits?.length ? visits : [0])].sort((a, b) => a - b); const today = todayHere(); const nv = nextVisit(days, startedOn, today, times); const last = days[days.length - 1];
  const allIn = (d: number): boolean | null => (instruments && marks ? forms.filter(f => instruments.includes(f.key) && formAt(f, d, days) && (who !== 'participant' || f.rater === 'patient')).every(f => marks.some(m => m.visit === d && m.instrument === f.key && m.rater === f.rater)) : null);
  return (
    <section className={`min-w-0 rounded-2xl border-2 p-4 ${nv ? 'border-brand bg-brand-soft' : 'border-line bg-page'}`} data-testid="next-visit" data-day={nv ? nv.day : ''} data-at={nv?.at ?? ''} aria-label={tt('Next visit', 'Lawatan seterusnya')}>
      <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-brand-deep"><CalendarClock className="h-5 w-5 shrink-0" aria-hidden />{nv?.at ? tt('Appointment', 'Temu janji') : tt('Next visit', 'Lawatan seterusnya')}</p>
      {nv ? <>
        <p className="mt-1 break-words font-display text-2xl font-semibold text-ink">{visitName(nv.day, ms)} · {fmtDate(nv.on)}{nv.at ? `, ${apptTime(nv.at)}` : ''}</p>
        <p className="mt-0.5 font-semibold text-ink" data-in>{inDays(nv.days, ms)}</p>
        {nv.note && <p className="mt-1 whitespace-pre-wrap break-words text-ink" data-testid="appt-note">{nv.note}</p>}
        <p className="mt-1 text-sm text-ink-soft">{nv.days === 0 ? (who === 'participant' ? tt('Fill in your forms and add your photo on this ticket today.', 'Isi borang anda dan tambah gambar anda pada tiket ini hari ini.') : tt('Fill in the assessor forms on this record today.', 'Isi borang penilai pada rekod ini hari ini.')) : who === 'participant' ? tt('On that day, fill in your forms and add your photo on this ticket.', 'Pada hari itu, isi borang anda dan tambah gambar anda pada tiket ini.') : tt('On that day, fill in the assessor forms on this record.', 'Pada hari itu, isi borang penilai pada rekod ini.')}</p>
      </> : <p className="mt-1 text-ink" data-none>{days.length === 1
        ? tt('This study has one visit only, so there is no next one.', 'Kajian ini mempunyai satu lawatan sahaja, jadi tiada lawatan seterusnya.')
        : `${tt('The last visit day has passed', 'Hari lawatan terakhir telah berlalu')}: ${visitName(last, ms)}, ${fmtDate(visitOn(startedOn, last, times) ?? startedOn)}.`}</p>}
      {days.length === 1 && who === 'team' && <p className="mt-1 text-sm text-ink-soft" data-testid="one-visit-help">{tt('To have one, press Edit on the case study and choose a visit template such as Day 0, 14, 28.', 'Untuk menambahnya, tekan Sunting pada kajian kes dan pilih templat lawatan seperti Hari 0, 14, 28.')}</p>}
      {days.length > 1 && <ol className="mt-3 flex flex-wrap gap-1.5 text-sm" aria-label={tt('Visits', 'Lawatan')}>{days.map(d => { const on = visitOn(startedOn, d, times); const past = Boolean(on && on < today), now = d === nv?.day, full = past ? allIn(d) : null; return (
        <li key={d} aria-current={now ? 'step' : undefined} data-full={full ?? undefined} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-semibold ${now ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white text-ink-soft'}`}>{full === true && <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-label={tt('every form is in', 'semua borang telah diisi')} />}{full === false && <Missing />}{visitName(d, ms)}</li>); })}</ol>}
      <div className="flex flex-wrap gap-x-5">
        {jump && <button type="button" className="mt-2 min-h-[2.75rem] font-semibold text-brand-deep underline-offset-2 hover:underline" onClick={() => document.getElementById(jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{tt('Go to the visits and forms', 'Pergi ke lawatan dan borang')}</button>}
        {canSet && enrolmentId && !edit && <button type="button" className="mt-2 min-h-[2.75rem] font-semibold text-brand-deep underline-offset-2 hover:underline" onClick={() => setEdit(true)} data-testid="appt-edit">{nv?.at ? tt('Change the time', 'Ubah masa') : tt('Set a time', 'Tetapkan masa')}</button>}
      </div>
      {canSet && enrolmentId && edit && <TimeForm enrolmentId={enrolmentId} days={days} first={nv?.day ?? last} startedOn={startedOn} times={times} onDone={() => setEdit(false)} />}
    </section>
  );
}

/** The date and time of one visit, agreed with the participant, who then sees it on Home and on the ticket. */
function TimeForm({ enrolmentId, days, first, startedOn, times, onDone }: { enrolmentId: string; days: number[]; first: number; startedOn: string; times: Appointment[]; onDone: () => void }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const had = (d: number) => times.find(t => t.visit === d); const start = (d: number) => { const a = had(d), on = visitOn(startedOn, d); return a ? toField(a.starts_at) : on && on >= todayHere() ? `${on}T10:00` : ''; };
  const [day, setDay] = useState(first); const [at, setAt] = useState(() => start(first)); const [note, setNote] = useState(had(first)?.note ?? ''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function put(v: string | null) { setBusy(true); setErr(''); try { await setAppointment(enrolmentId, day, v, note.trim()); saidSaved(visitName(day, ms)); onDone(); } catch (e) { setErr(message(e)); setBusy(false); } }
  const save = (e: FormEvent) => { e.preventDefault(); const v = fromField(at); if (v) void put(v); };
  return (
    <form onSubmit={save} className="mt-3 grid gap-3 rounded-xl border border-line bg-white p-3 sm:grid-cols-2" data-testid="appt-form">
      <div><label className="label" htmlFor={`ap-day-${enrolmentId}`}>{tt('Visit', 'Lawatan')}</label><select id={`ap-day-${enrolmentId}`} className="field" value={day} onChange={e => { const d = Number(e.target.value); setDay(d); setAt(start(d)); setNote(had(d)?.note ?? ''); }}>{days.map(d => <option key={d} value={d}>{visitName(d, ms)}{visitOn(startedOn, d, times) ? ` · ${fmtDate(visitOn(startedOn, d, times)!)}` : ''}</option>)}</select></div>
      <div><label className="label" htmlFor={`ap-at-${enrolmentId}`}>{tt('Date and time (Malaysia)', 'Tarikh dan masa (Malaysia)')}</label><input id={`ap-at-${enrolmentId}`} type="datetime-local" className="field" required value={at} onChange={e => setAt(e.target.value)} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor={`ap-note-${enrolmentId}`}>{tt('Note the participant sees (optional)', 'Nota yang dilihat oleh peserta (pilihan)')}</label><input id={`ap-note-${enrolmentId}`} className="field" maxLength={200} placeholder={tt('e.g. Come with a clean face and bring the product', 'cth. Datang dengan muka yang bersih dan bawa produk')} value={note} onChange={e => setNote(e.target.value)} /></div>
      {err && <div className="sm:col-span-2"><Note tone="error">{err}</Note></div>}
      <div className="flex flex-wrap gap-2 sm:col-span-2"><button className="btn" disabled={busy || !fromField(at)} data-testid="appt-save">{tt('Save the time', 'Simpan masa')}</button><button type="button" className="btn-ghost" disabled={busy} onClick={onDone}>{tt('Cancel', 'Batal')}</button>
        {had(day) && <button type="button" className="link ml-auto text-sm text-rose-700" disabled={busy} onClick={() => void put(null)} data-testid="appt-remove">{tt('Remove this appointment', 'Buang temu janji ini')}</button>}</div>
    </form>
  );
}
