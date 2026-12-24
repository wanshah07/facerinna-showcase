import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, HeartPulse, Phone } from 'lucide-react';
import { message } from '../lib/supabase';
import { z } from '../lib/i18n';
import { useAuth } from '../auth/AuthProvider';
import { refreshInbox } from '../lib/inbox';
import { ACTION, SEVERITY, byNeed, onReaction, reactionsCsv, readReactions, safetyMailOn, sendSafetyTest, setSafetyMail, word, type Reaction } from '../lib/reactions';
import { everyOf } from '../lib/every';
import { FollowForm, ReactionLine } from '../components/Reactions';
import { Badge, Note, fmtDate } from '../components/ui';
import { Unread, useTt } from './words';

/* Admin > Case studies: every reaction, across the studies, what is not dealt with first. `onOpen` opens the patient.
   Draws nothing before migration 0055, or for somebody who may not read the case studies. A read that failed is said, here and to
   the page (`onCount(null)`). Beside each one stands who to call: only case study staff read this list, and the name and the number
   come from the ticket under the same rules as the patients' list. */
export default function ReactionsCard({ onOpen, onCount }: { onOpen: (enrolment: string, study: string) => Promise<void>; onCount?: (n: number | null) => void }) {
  const { ms, tt } = useTt(); const { isAdmin } = useAuth();
  const [rows, setRows] = useState<Reaction[] | null>(null); const [show, setShow] = useState<'todo' | 'open' | 'following' | 'closed' | 'all'>('todo'); const [study, setStudy] = useState(''); const [sev, setSev] = useState('');
  const [edit, setEdit] = useState(''); const [err, setErr] = useState(''); const [more, setMore] = useState(false); const [lost, setLost] = useState(''); const [who, setWho] = useState<Map<string, { full_name: string; phone: string }>>(new Map());
  const load = useCallback(() => readReactions().then(l => { setLost(''); setRows(l); }, e => setLost(message(e))), []);
  const ids = [...new Set((rows ?? []).filter(r => r.status !== 'closed').map(r => r.enrolment_id))].sort().join();
  useEffect(() => { if (!ids) return; let live = true; everyOf<{ id: string; full_name: string; phone: string }>('fx_enrolments', 'id,full_name,phone', 'id', 'id', ids.split(',')).then(l => { if (live) setWho(new Map(l.map(x => [x.id, x]))); }, () => undefined); return () => { live = false; }; }, [ids]);
  useEffect(() => { void load(); return onReaction(() => { void load(); refreshInbox(); }); }, [load]);
  const studies = useMemo(() => [...new Map((rows ?? []).filter(r => r.study_id).map(r => [r.study_id!, r.study_code ?? ''])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [rows]);
  useEffect(() => { onCount?.(lost ? null : (rows ?? []).filter(r => r.status === 'open').length); }, [rows, lost, onCount]);
  const unread = lost && <Unread what={tt('The reactions could not be read, so nobody can say here that there are none.', 'Tindak balas tidak dapat dibaca, jadi tidak boleh dikatakan di sini bahawa tiada langsung.')} why={lost} again={() => void load()} />;
  if (!rows) return unread || null;
  const list = rows.filter(r => (show === 'all' || (show === 'todo' ? r.status !== 'closed' : r.status === show)) && (!study || r.study_id === study) && (!sev || (sev === 'none' ? !r.severity : r.severity === sev))).sort(byNeed);
  const open = rows.filter(r => r.status === 'open').length; const seen = more ? list : list.slice(0, 20);
  function csv() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([reactionsCsv(list)], { type: 'text/csv;charset=utf-8' }));
    a.download = `reactions-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const step = (label: string, by?: string | null, at?: string | null) => (at ? <span key={label}>{label}: {[by, fmtDate(at)].filter(Boolean).join(', ')}</span> : null);
  return (
    <section className="card grid grid-cols-1 gap-3 p-4 [&>*]:min-w-0" data-testid="reactions" data-open={open} id="reactions">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0"><h2 className="flex flex-wrap items-center gap-2 font-semibold"><HeartPulse className="h-5 w-5 shrink-0 text-rose-700" aria-hidden />{tt('Reactions', 'Tindak balas')}{open > 0 && <Badge tone="red">{open} {tt('to do', 'belum')}</Badge>}</h2>
          <p className="mt-0.5 text-sm text-ink-soft">{tt('What participants, clinics and the visit forms reported, in every study. Call the participant first, then record it here.', 'Apa yang dilaporkan oleh peserta, klinik dan borang lawatan, dalam semua kajian. Hubungi peserta dahulu, kemudian rekodkan di sini.')}</p></div>
        {rows.length > 0 && <button type="button" className="btn-ghost min-h-[2.75rem] !py-1.5 text-sm" disabled={!list.length} onClick={csv} data-testid="reactions-csv"><Download className="h-4 w-4" aria-hidden />CSV</button>}
      </div>
      {unread}
      {rows.length === 0 ? <p className="text-sm text-ink-soft" data-testid="reactions-none">{tt('No reaction has been reported.', 'Tiada tindak balas dilaporkan.')}</p> : <>
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          <select className="field max-w-full !py-2 sm:!w-auto" aria-label={tt('Show', 'Tunjukkan')} value={show} onChange={e => setShow(e.target.value as typeof show)} data-testid="reactions-show">
            <option value="todo">{tt('Not closed', 'Belum ditutup')}</option><option value="open">{tt('To do', 'Belum dibuat')}</option><option value="following">{tt('Being followed up', 'Sedang disusuli')}</option><option value="closed">{tt('Closed', 'Ditutup')}</option><option value="all">{tt('All of them', 'Semuanya')}</option></select>
          {studies.length > 1 && <select className="field max-w-full !py-2 sm:!w-auto" aria-label={tt('Study', 'Kajian')} value={study} onChange={e => setStudy(e.target.value)} data-testid="reactions-study"><option value="">{tt('Every study', 'Semua kajian')}</option>{studies.map(([id, code]) => <option key={id} value={id}>{code}</option>)}</select>}
          <select className="field max-w-full !py-2 sm:!w-auto" aria-label={tt('How bad', 'Tahap')} value={sev} onChange={e => setSev(e.target.value)} data-testid="reactions-severity"><option value="">{tt('Mild to serious', 'Ringan hingga serius')}</option>{SEVERITY.map(s => <option key={s[0]} value={s[0]}>{ms ? s[2] : z(s[1])}</option>)}<option value="none">{tt('Not graded yet', 'Belum digredkan')}</option></select>
        </div>
        {err && <Note tone="error">{err}</Note>}
        {list.length === 0 && <p className="text-sm text-ink-soft" data-testid="reactions-empty">{tt('None in this view.', 'Tiada dalam paparan ini.')}</p>}
        <ul className="fill [--least:34rem] [&>*]:min-w-0">{seen.map(r => (
          <li key={r.id} className={`rounded-xl border border-line p-3 ${edit === r.id ? 'col-span-full' : ''}`} data-reaction={r.id} data-status={r.status}>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] sm:items-start sm:gap-4">
              <div className="min-w-0"><ReactionLine r={r} />
                {r.action.length > 0 && <p className="mt-1 break-words text-sm">{r.action.map(a => word(ACTION, a)).join(', ')}</p>}
                {r.clinic_note && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-soft">{tt('Clinic', 'Klinik')}: {r.clinic_note}</p>}{r.staff_note && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-soft">{tt('Team', 'Pasukan')}: {r.staff_note}</p>}
                <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-ink-mute" data-steps>{step(tt('Graded', 'Digredkan'), r.severity_by, r.severity_at)}{step(tt('Followed up', 'Disusuli'), r.followed_by, r.followed_at)}{step(tt('Closed', 'Ditutup'), r.closed_by, r.closed_at)}{step(tt('Mailed', 'E-mel dihantar'), '', r.notified_at)}</p></div>
              <div className="min-w-0"><button type="button" className="min-h-[2.75rem] break-words text-left font-display font-semibold tracking-wide text-brand-deep underline-offset-2 hover:underline sm:min-h-0" onClick={() => { setErr(''); onOpen(r.enrolment_id, r.study_id ?? '').catch(e => setErr(message(e))); }} data-testid="reaction-ticket">{r.ticket}</button>
                <p className="break-words text-xs text-ink-mute">{[r.study_code, r.clinic].filter(Boolean).join(' · ')}</p>
                {(() => { const p = who.get(r.enrolment_id); return p && <p className="break-words text-sm" data-testid="reaction-who">{p.full_name}{p.phone && <><span aria-hidden> · </span><a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`} className="inline-flex min-h-[2.75rem] items-center gap-1.5 font-semibold text-brand-deep underline-offset-2 hover:underline sm:min-h-0"><Phone className="h-4 w-4 shrink-0" aria-hidden />{p.phone}</a></>}</p>; })()}
                {(r.batches ?? []).length > 0 && <p className="break-words text-xs text-ink-soft" data-batches>{tt('Batch', 'Kelompok')}: {r.batches!.join(', ')}</p>}</div>
              {edit !== r.id && <button type="button" className={`${r.status === 'open' ? 'btn' : 'btn-ghost'} min-h-[2.75rem] justify-self-start !py-1.5 text-sm`} onClick={() => setEdit(r.id)} data-testid="reaction-edit">{tt('Follow up', 'Susulan')}</button>}
            </div>
            {edit === r.id && <FollowForm r={r} team onDone={() => setEdit('')} onCancel={() => setEdit('')} />}
          </li>))}</ul>
        {list.length > seen.length && <div><button type="button" className="btn-ghost min-h-[2.75rem] !py-1.5 text-sm" onClick={() => setMore(true)}>{tt('Show all', 'Tunjukkan semua')} ({list.length})</button></div>}
      </>}
      {isAdmin && <SafetyMail />}
    </section>
  );
}

/** The switch for the mail, off until an admin turns it on, and one test mail to themselves. */
function SafetyMail() {
  const { tt } = useTt(); const [on, setOn] = useState<boolean | null>(null); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { let live = true; safetyMailOn().then(v => { if (live) setOn(v); }, () => undefined); return () => { live = false; }; }, []);
  if (on === null) return null;
  async function run(f: () => Promise<string>) { setBusy(true); setSaid(null); try { setSaid({ ok: true, text: await f() }); } catch (e) { setSaid({ ok: false, text: message(e) }); } setBusy(false); }
  const flip = (v: boolean) => run(async () => { await setSafetyMail(v); setOn(v); return v ? tt('The mail is on.', 'E-mel dihidupkan.') : tt('The mail is off. The list above still works.', 'E-mel dimatikan. Senarai di atas masih berfungsi.'); });
  const test = () => run(async () => {
    const j = await sendSafetyTest();
    if (j.ok !== true) throw new Error(j.reason === 'notset' ? tt('Mail is not set up yet: see Scripts.', 'E-mel belum disediakan: lihat Skrip.') : j.reason === 'unknown' ? tt('The fx-mail function is an older one. Deploy it again.', 'Fungsi fx-mail ialah versi lama. Deploy semula.') : tt('The test mail could not be sent.', 'E-mel ujian tidak dapat dihantar.'));
    return tt('A test mail is on its way to you.', 'E-mel ujian sedang dihantar kepada anda.');
  });
  return (
    <div className="grid gap-2 border-t border-line pt-3 text-sm" data-testid="safety-mail" data-on={on}>
      <label className="flex min-h-[2.75rem] items-center gap-2 font-semibold"><input type="checkbox" className="h-4 w-4 shrink-0" checked={on} disabled={busy} onChange={e => void flip(e.target.checked)} data-testid="safety-switch" />{tt('Send a mail when a reaction is reported', 'Hantar e-mel apabila tindak balas dilaporkan')}</label>
      <p className="text-ink-soft">{tt('It goes to the admins, the case study staff, and the doctors and assessors of the ticket\'s clinic. It has the ticket number and the visit only: no name, no symptom, no note. Switched on, it also tells them what is still to do now.', 'Ia dihantar kepada admin, kakitangan kajian kes, serta doktor dan penilai klinik bagi tiket itu. Ia hanya mengandungi nombor tiket dan lawatan: tiada nama, tiada simptom, tiada catatan. Apabila dihidupkan, ia juga memaklumkan apa yang masih belum dibuat sekarang.')}</p>
      <div><button type="button" className="btn-ghost min-h-[2.75rem] !py-1.5 text-sm" disabled={busy} onClick={() => void test()} data-testid="safety-test">{tt('Send me a test mail', 'Hantar e-mel ujian kepada saya')}</button></div>
      {said && <div data-testid="safety-said"><Note tone={said.ok ? 'ok' : 'error'}>{said.text}</Note></div>}
    </div>
  );
}
