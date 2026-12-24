import { useEffect, useState, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import { message, supabase } from '../lib/supabase';
import { refreshInbox, type InboxRow } from '../lib/inbox';
import { refreshPendingStaff } from '../lib/pending';
import { forgetDoctors, getClinics, mmcRegisterUrl, type Clinic } from '../lib/doctor';
import { loadForms } from '../lib/forms';
import { two } from '../lib/i18n';
import { Badge, Note } from '../components/ui';

/* Approve or Decline on the row itself, so an admin can decide from a phone. Each press is the same write the page that
   has always decided it makes, under the same database rules; nothing is widened here.
     staff    becomes staff with no areas open (areas are ticked on Members)
     ticket   accepted or declined, as Save does on the record; only while it is still waiting
     doctor   approved for a listed clinic, which must be chosen; the credentials are verified separately, on Members
     clinic   fx_clinic_decide
     form     fx_form_decide: lists the grade a doctor wrote and, when ticked, puts it in the study it was written for
     study    fx_grant_access, or the request removed
   Testimonials, report access and personal data requests are not decided here: they need their own page's checks. */
export const DECIDES = ['staff', 'ticket', 'doctor', 'clinic', 'form', 'study'];
type Tt = (en: string, my: string) => string;

/** `stamp` changes when another row was decided: a clinic just approved can then be chosen for its doctor. `more` is the way to the
    page with the rest of the checks, after the buttons. What an approval opens is said once, on the `first` row of its kind. */
export default function Decide({ r, tt, stamp, first, more, onDone }: { r: InboxRow; tt: Tt; stamp: number; first: boolean; more: ReactNode; onDone: () => void }) {
  const [clinics, setClinics] = useState<Clinic[]>([]); const [clinic, setClinic] = useState('');
  const [sure, setSure] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [said, setSaid] = useState<boolean | null>(null); const [add, setAdd] = useState(true);
  useEffect(() => {
    if (r.kind !== 'doctor') return;
    let live = true;
    void getClinics().then(l => { if (!live) return; setClinics(l); setClinic(c => c || (l.some(x => x.id === r.clinic) ? r.clinic! : '')); });
    return () => { live = false; };
  }, [r.kind, r.clinic, stamp]);
  async function decide(ok: boolean) {
    if (ok && r.kind === 'doctor' && !clinic) { setErr(tt('Choose the clinic this doctor belongs to before approving.', 'Pilih klinik doktor ini sebelum meluluskan.')); return; }
    setBusy(true); setErr('');
    const [study, user] = r.id.split(':');
    if (r.kind === 'ticket') {
      const { data, error } = await supabase.from('fx_enrolments').update({ status: ok ? 'accepted' : 'declined' }).eq('id', r.id).eq('status', 'submitted').select('id');
      setBusy(false);
      if (error || !data?.length) { setErr(error ? message(error) : tt('This ticket was changed by somebody else in the meantime. Open the record to see where it stands.', 'Tiket ini telah diubah oleh orang lain sementara itu. Buka rekod untuk melihat kedudukannya.')); return; }
      setSaid(ok); setSure(false); refreshInbox(); onDone(); return;
    }
    const { error } = r.kind === 'staff' ? await supabase.from('fx_profiles').update(ok ? { role: 'staff', areas: [] } : { wants_staff: false }).eq('id', r.id)
      : r.kind === 'doctor' ? await supabase.from('fx_doctors').update(ok ? { status: 'approved', clinic_id: clinic } : { status: 'declined' }).eq('id', r.id)
      : r.kind === 'form' ? await supabase.rpc('fx_form_decide', { p_key: r.id, p_ok: ok, p_add: ok && Boolean(r.forStudy) && add })
      : r.kind === 'clinic' ? await supabase.rpc('fx_clinic_decide', { p_clinic: r.id, p_ok: ok })
      : ok ? await supabase.rpc('fx_grant_access', { p_study: study, p_user: user }) : await supabase.from('fx_study_requests').delete().eq('study_id', study).eq('user_id', user);
    setBusy(false);
    if (error) { setErr(message(error)); return; }
    setSaid(ok); setSure(false);
    if (r.kind === 'doctor' || r.kind === 'clinic') forgetDoctors();
    if (r.kind === 'form') void loadForms(true);
    if (r.kind === 'staff') refreshPendingStaff(); else refreshInbox();
    onDone();
  }
  if (said !== null) return <div data-testid="decided" className="sm:col-span-2"><Badge tone={said ? 'green' : 'slate'}>{!said ? tt('Declined', 'Ditolak') : r.kind === 'ticket' ? tt('Accepted', 'Diterima') : tt('Approved', 'Diluluskan')}</Badge></div>;
  const big = 'min-h-[2.75rem] flex-1 !py-2 text-sm sm:flex-none'; const ask = r.kind === 'ticket' ? tt('Decline? They will read that the study team has not selected them.', 'Tolak? Mereka akan membaca bahawa pasukan kajian tidak memilih mereka.') : tt('Decline this request?', 'Tolak permintaan ini?');
  return (
    /* beside the words where only the buttons are needed; under them where there is something to choose or to read first */
    <div className={`grid gap-2 ${['doctor', 'form'].includes(r.kind) || (first && r.kind === 'staff') || sure || err ? 'sm:col-span-2' : ''}`} data-testid="decide">
      {r.kind === 'doctor' && <div className="flex flex-wrap items-center gap-2">
        <select className="field min-h-[2.75rem] min-w-0 !py-2 sm:max-w-sm" aria-label={tt('Clinic to approve them for', 'Klinik untuk kelulusan ini')} value={clinic} onChange={e => { setClinic(e.target.value); setErr(''); }}>
          <option value="">{tt('Choose the clinic', 'Pilih klinik')}</option>{clinics.map(c => <option key={c.id} value={c.id}>{c.name}{c.state ? `, ${c.state}` : ''}</option>)}</select>
        {!r.assessor && r.mmc && <a className="inline-flex min-h-[2.75rem] items-center text-sm font-semibold text-brand-deep underline-offset-2 hover:underline" href={mmcRegisterUrl(r.mmc)} target="_blank" rel="noopener noreferrer">{tt('Open the MMC register', 'Buka daftar MPM')} ({r.mmc})</a>}
      </div>}
      {r.kind === 'form' && r.form && <div className="grid gap-2 rounded-xl bg-page/60 p-3 text-sm" data-testid="grade-preview">
        <p className="text-ink-soft">{r.form.rater === 'patient' ? tt('Filled in by the participant', 'Diisi oleh peserta') : tt('Filled in by the assessor', 'Diisi oleh penilai')}{r.form.about_en ? `. ${two([r.form.about_en, r.form.about_ms, r.form.about_zh])}` : ''}</p>
        <ol className="grid list-decimal gap-1 pl-5">{r.form.items.map(i => <li key={i.k} className="break-words"><span className="font-semibold">{two(i.label)}</span>: {i.type === 'choice' ? i.options.map(o => `${o[0]} ${two([o[1], o[2], o[3]])}`).join(', ') : i.type === 'scale' ? `0 ${tt('to', 'hingga')} ${i.max}` : tt('yes or no', 'ya atau tidak')}</li>)}</ol>
        {r.forStudy && <label className="flex min-h-[2.75rem] items-center gap-2 font-semibold"><input type="checkbox" className="h-4 w-4 shrink-0 accent-[#276AA5]" checked={add} onChange={e => setAdd(e.target.checked)} data-testid="grade-add" /><span className="min-w-0 break-words">{tt('Also add it to', 'Tambahkan juga pada')} {r.forStudy}</span></label>}
        {r.forStudy && add && <p className="text-xs text-ink-mute">{tt('It then applies to everyone in that study, from every visit. Patients already past Day 0 will have no first result for it.', 'Ia kemudian terpakai kepada semua dalam kajian itu, pada setiap lawatan. Pesakit yang sudah melepasi Hari 0 tidak akan mempunyai keputusan pertama untuknya.')}</p>}
      </div>}
      {first && r.kind === 'staff' && <p className="text-xs text-ink-mute">{tt('Once approved they see the workspace: projects and events, the People list with its contacts, the products, the test reports and the benchmark. Case studies, Content and the booth stay closed until you tick them on Members.', 'Setelah diluluskan, mereka melihat ruang kerja: projek dan acara, senarai Orang bersama maklumat hubungannya, produk, laporan ujian dan penanda aras. Kajian kes, Kandungan dan booth kekal tertutup sehingga anda menandakannya di halaman Ahli.')}</p>}
      {first && r.kind === 'doctor' && <p className="text-xs text-ink-mute">{tt('Check who they are first. Their credentials are verified separately on Members, and patients see nothing until then.', 'Semak siapa mereka dahulu. Kelayakan mereka disahkan secara berasingan di halaman Ahli, dan pesakit tidak melihat apa-apa sehingga itu.')}</p>}
      {!sure ? <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={`btn ${big}`} disabled={busy} onClick={() => void decide(true)} data-testid="approve"><Check className="h-4 w-4" aria-hidden />{r.kind === 'ticket' ? tt('Accept', 'Terima') : tt('Approve', 'Luluskan')}</button>
        <button type="button" className={`btn-ghost ${big}`} disabled={busy} onClick={() => { setSure(true); setErr(''); }} data-testid="decline"><X className="h-4 w-4" aria-hidden />{tt('Decline', 'Tolak')}</button>
        {more}
      </div> : <div className="flex flex-wrap items-center gap-2" role="group" aria-label={ask}>
        <span className="w-full text-sm font-semibold sm:w-auto">{ask}</span>
        <button type="button" className={`btn !bg-rose-700 !text-white ${big}`} disabled={busy} onClick={() => void decide(false)} data-testid="decline-yes">{tt('Yes, decline', 'Ya, tolak')}</button>
        <button type="button" className={`btn-ghost ${big}`} disabled={busy} onClick={() => setSure(false)}>{tt('Go back', 'Kembali')}</button>
      </div>}
      {err && <Note tone="error">{err}</Note>}
    </div>
  );
}
