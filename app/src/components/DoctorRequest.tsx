import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase, message } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z, two } from '../lib/i18n';
import { NO_ASK, askFields, mmcRegisterUrl, profileIncomplete, useDoctor, type DoctorAsk, type DoctorKind } from '../lib/doctor';
import { tellTelegram } from '../lib/telegram';
import { Note } from './ui';

/** "I am a doctor or an assessor": a tick, and when ticked, which of the two, the name and the MMC number (a doctor) or
    the qualification and training (an assessor). This is a request. Nothing here gives the doctor workspace: a
    FACERINNA admin checks it and sets the clinic first. The rest (profile, clinic) is completed on My credentials. */
export function DoctorAskFields({ value, onChange, small }: { value: DoctorAsk; onChange: (v: DoctorAsk) => void; small?: boolean }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const fld = small ? 'field !py-2' : 'field';
  const set = (k: keyof DoctorAsk) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  const assessor = value.kind === 'assessor';
  return (
    <div className="grid gap-2.5" data-testid="doctor-ask">
      <label className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${value.on ? 'border-brand bg-brand-soft/50' : 'border-line bg-white'}`}>
        <input type="checkbox" name="is-doctor" checked={value.on} onChange={e => onChange({ ...value, on: e.target.checked })} className="h-4 w-4 shrink-0 accent-[#276AA5]" />
        {ms ? 'Saya seorang doktor atau penilai' : z('I am a doctor or an assessor')}
      </label>
      {value.on && <>
        <KindChoice value={value.kind} onChange={kind => onChange({ ...value, kind })} name="ask-kind" />
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div><label className="label" htmlFor="dr-name">{ms ? 'Nama dengan gelaran' : z('Name with title')}</label><input id="dr-name" className={fld} required minLength={3} maxLength={120} placeholder={ms ? 'cth. Dr. Nama Penuh Anda' : z('e.g. Dr. Your Full Name')} value={value.display_name} onChange={set('display_name')} /></div>
          {!assessor && <div><label className="label" htmlFor="dr-mmc">{ms ? 'No. pendaftaran MPM (MMC)' : z('MMC registration no.')}</label><input id="dr-mmc" className={fld} required minLength={3} maxLength={20} pattern="[A-Za-z0-9 ./\-]{3,20}" placeholder={ms ? 'Seperti dalam daftar MPM' : z('As on the MMC register')} value={value.mmc_no} onChange={set('mmc_no')} />
            <a href={mmcRegisterUrl(value.mmc_no)} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs font-semibold text-brand-deep underline-offset-2 hover:underline">{ms ? 'Cari dalam daftar MPM' : z('Look it up on the MMC register')}</a></div>}
          {assessor && <div><label className="label" htmlFor="dr-qual">{ms ? 'Kelayakan' : z('Qualifications')}</label><input id="dr-qual" className={fld} required minLength={2} maxLength={200} placeholder={ms ? 'cth. Ijazah Sains Bioperubatan' : z('e.g. BSc Biomedical Science')} value={value.qualifications} onChange={set('qualifications')} /></div>}
        </div>
        {assessor && <div><label className="label" htmlFor="dr-training">{ms ? 'Latihan sebagai penilai (pilihan)' : z('Training as an assessor (optional)')}</label><input id="dr-training" className={fld} maxLength={1200} placeholder={ms ? 'cth. Kursus penilaian kulit, tahun' : z('e.g. Skin grading course, year')} value={value.training} onChange={set('training')} /></div>}
        <p className="text-xs text-ink-mute" data-testid="doctor-ask-wait">{ms
          ? 'Ini satu permohonan. Selepas itu anda melengkapkan profil dan klinik anda di bawah Kelayakan saya. Admin FACERINNA menyemaknya dan menetapkan klinik anda sebelum ruang kerja doktor dibuka. Sehingga itu akaun anda ialah akaun ahli biasa.'
          : z('This is a request. You then complete your profile and clinic under My credentials. A FACERINNA admin checks it and sets your clinic before the doctor workspace opens. Until then your account is an ordinary member account.')}</p>
      </>}
    </div>
  );
}

/** Doctor (MMC registration required) or assessor (no MMC number: qualification and training instead). */
export function KindChoice({ value, onChange, name }: { value: DoctorKind; onChange: (k: DoctorKind) => void; name: string }) {
  const { lang } = useLang(); const ms = lang === 'ms';
  return (
    <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={ms ? 'Saya seorang' : z('I am a')} data-testid="kind-choice">
      {(['doctor', 'assessor'] as const).map(k => (
        <label key={k} className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-sm ${value === k ? 'border-brand bg-brand-soft/50' : 'border-line bg-white'}`}>
          <input type="radio" name={name} value={k} checked={value === k} onChange={() => onChange(k)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#276AA5]" />
          <span>{k === 'doctor' ? (ms ? 'Doktor (berdaftar dengan MPM)' : z('Doctor (registered with the MMC)')) : (ms ? 'Penilai (tanpa pendaftaran MPM)' : z('Assessor (no MMC registration)'))}</span>
        </label>))}
    </div>
  );
}

const WAIT = ['Your request for the doctor workspace is waiting for verification by the FACERINNA team. Until then you have an ordinary member account.',
  'Permohonan anda untuk ruang kerja doktor sedang menunggu pengesahan oleh pasukan FACERINNA. Sehingga itu, akaun anda ialah akaun ahli biasa.'] as const;

/** On the home page: where a doctor request stands, and for an approved doctor, the way in. */
export function DoctorWaiting() {
  const { doctor, isDoctor } = useDoctor(); const { lang } = useLang(); const ms = lang === 'ms'; const nav = useNavigate();
  /* someone who signed up as a doctor or assessor lands on their own profile to complete it: once per visit, so
     Home is still there for them afterwards */
  const todo = !!doctor && doctor.status === 'pending' && profileIncomplete(doctor);
  useEffect(() => {
    if (!todo || !doctor) return;
    const key = `fx.doctor.complete.${doctor.id}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { /* no storage: still send them once */ }
    nav('/doctor/profile', { replace: true });
  }, [todo, doctor, nav]);
  if (!doctor) return null;
  if (doctor.status === 'pending') return <div className="mt-4 max-w-2xl" data-testid="doctor-waiting"><Note tone="warn">{two(WAIT)}</Note></div>;
  if (isDoctor) return <div className="mt-4 max-w-2xl" data-testid="doctor-home"><Note>{ms ? 'Ruang kerja doktor anda dibuka. ' : z('Your doctor workspace is open. ')}<Link to="/doctor/patients" className="font-semibold underline">{ms ? 'Pesakit saya' : z('My patients')}</Link>{' · '}<Link to="/doctor/profile" className="font-semibold underline">{ms ? 'Kelayakan saya' : z('My credentials')}</Link></Note></div>;
  return null;
}

/** On the account page: ask for the doctor workspace, or see where the request stands. Staff do not see it. */
export function DoctorAccount() {
  const { isStaff } = useAuth(); const { doctor, ready, isDoctor, reload } = useDoctor(); const { lang } = useLang(); const ms = lang === 'ms';
  const [ask, setAsk] = useState<DoctorAsk>(NO_ASK); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  if (!ready || (isStaff && !doctor)) return null;
  async function send(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const { error } = await supabase.rpc('fx_doctor_request', { p: askFields(ask) });
    setBusy(false);
    if (error) setErr(message(error)); else { tellTelegram(); setAsk(NO_ASK); void reload(); }
  }
  return (
    <div className="card mt-5 grid max-w-lg gap-3 p-5" data-testid="doctor-account">
      <h2 className="font-semibold">{ms ? 'Doktor dan penilai' : z('Doctors and assessors')}</h2>
      {doctor?.status === 'pending' && <Note tone="warn">{two(WAIT)}</Note>}
      {isDoctor && <Note tone="ok">{ms ? 'Ruang kerja doktor anda dibuka.' : z('Your doctor workspace is open.')}</Note>}
      {doctor?.status === 'declined' && <Note>{ms ? 'Permohonan anda tidak diluluskan. Anda boleh memohon semula dengan butiran yang betul.' : z('Your request was not approved. You can ask again with the right details.')}</Note>}
      {doctor?.status === 'off' && <Note>{ms ? 'Akses doktor anda telah dimatikan. Sila hubungi pasukan FACERINNA.' : z('Your doctor access has been switched off. Please contact the FACERINNA team.')}</Note>}
      {doctor && doctor.status !== 'declined' && doctor.status !== 'off' && <Link to="/doctor/profile" className="btn-ghost justify-self-start">{ms ? 'Kelayakan saya' : z('My credentials')}</Link>}
      {(!doctor || doctor.status === 'declined') && (
        <form onSubmit={send} className="grid gap-3">
          <DoctorAskFields value={ask} onChange={setAsk} />
          {err && <Note tone="error">{err}</Note>}
          {ask.on && <button className="btn justify-self-start" disabled={busy}>{ms ? 'Hantar permohonan' : z('Send the request')}</button>}
        </form>)}
    </div>
  );
}
