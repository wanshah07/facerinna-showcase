import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase, message } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z } from '../lib/i18n';
import { NO_ASK, askFields, useDoctor, type DoctorAsk } from '../lib/doctor';
import { Note } from './ui';

/** "I am a doctor or medical practitioner": a tick, and when ticked, the clinic and registration details. This is
    a request. Nothing here gives the doctor workspace: a FACERINNA admin verifies it and sets the clinic first. */
export function DoctorAskFields({ value, onChange, small }: { value: DoctorAsk; onChange: (v: DoctorAsk) => void; small?: boolean }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const fld = small ? 'field !py-2' : 'field';
  const set = (k: keyof DoctorAsk) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="grid gap-2.5" data-testid="doctor-ask">
      <label className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${value.on ? 'border-brand bg-brand-soft/50' : 'border-line bg-white'}`}>
        <input type="checkbox" name="is-doctor" checked={value.on} onChange={e => onChange({ ...value, on: e.target.checked })} className="h-4 w-4 shrink-0 accent-[#276AA5]" />
        {ms ? 'Saya seorang doktor atau pengamal perubatan' : z('I am a doctor or medical practitioner')}
      </label>
      {value.on && <>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div><label className="label" htmlFor="dr-name">{ms ? 'Nama dengan gelaran' : z('Name with title')}</label><input id="dr-name" className={fld} required minLength={3} maxLength={120} placeholder={ms ? 'cth. Dr. Nama Penuh Anda' : z('e.g. Dr. Your Full Name')} value={value.display_name} onChange={set('display_name')} /></div>
          <div><label className="label" htmlFor="dr-mmc">{ms ? 'No. pendaftaran MPM (MMC)' : z('MMC registration no.')}</label><input id="dr-mmc" className={fld} required minLength={3} maxLength={20} pattern="[A-Za-z0-9 ./\-]{3,20}" placeholder={ms ? 'Seperti dalam daftar MPM' : z('As on the MMC register')} value={value.mmc_no} onChange={set('mmc_no')} /></div>
        </div>
        <div><label className="label" htmlFor="dr-clinic">{ms ? 'Klinik anda (nama dan bandar)' : z('Your clinic (name and town)')}</label><input id="dr-clinic" className={fld} required minLength={2} maxLength={300} placeholder={ms ? 'cth. Nama klinik, bandar, negeri' : z('e.g. Clinic name, town, state')} value={value.clinic_note} onChange={set('clinic_note')} /></div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div><label className="label" htmlFor="dr-qual">{ms ? 'Kelayakan (pilihan)' : z('Qualifications (optional)')}</label><input id="dr-qual" className={fld} maxLength={200} placeholder={ms ? 'cth. MBBS, MMed' : z('e.g. MBBS, MMed')} value={value.qualifications} onChange={set('qualifications')} /></div>
          <div><label className="label" htmlFor="dr-spec">{ms ? 'Kepakaran (pilihan)' : z('Specialty (optional)')}</label><input id="dr-spec" className={fld} maxLength={120} placeholder={ms ? 'cth. Dermatologi' : z('e.g. Dermatology')} value={value.specialty} onChange={set('specialty')} /></div>
        </div>
        <p className="text-xs text-ink-mute" data-testid="doctor-ask-wait">{ms
          ? 'Ini satu permohonan. Admin FACERINNA akan menyemak pendaftaran anda dan menetapkan klinik anda sebelum ruang kerja doktor dibuka. Sehingga itu akaun anda ialah akaun ahli biasa.'
          : z('This is a request. A FACERINNA admin checks your registration and sets your clinic before the doctor workspace opens. Until then your account is an ordinary member account.')}</p>
      </>}
    </div>
  );
}

const WAIT = ['Your request for the doctor workspace is waiting for verification by the FACERINNA team. Until then you have an ordinary member account.',
  'Permohonan anda untuk ruang kerja doktor sedang menunggu pengesahan oleh pasukan FACERINNA. Sehingga itu, akaun anda ialah akaun ahli biasa.'] as const;

/** On the home page: where a doctor request stands, and for an approved doctor, the way in. */
export function DoctorWaiting() {
  const { doctor, isDoctor } = useDoctor(); const { lang } = useLang(); const ms = lang === 'ms';
  if (!doctor) return null;
  if (doctor.status === 'pending') return <div className="mt-4 max-w-2xl" data-testid="doctor-waiting"><Note tone="warn">{WAIT[ms ? 1 : 0]}</Note></div>;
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
    if (error) setErr(message(error)); else { setAsk(NO_ASK); void reload(); }
  }
  return (
    <div className="card mt-5 grid max-w-lg gap-3 p-5" data-testid="doctor-account">
      <h2 className="font-semibold">{ms ? 'Doktor dan pengamal perubatan' : z('Doctors and medical practitioners')}</h2>
      {doctor?.status === 'pending' && <Note tone="warn">{WAIT[ms ? 1 : 0]}</Note>}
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
