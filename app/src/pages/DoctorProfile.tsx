import { useEffect, useState, type FormEvent } from 'react';
import { supabase, message } from '../lib/supabase';
import { ExternalLink } from 'lucide-react';
import { pick as pick3, useLang, z } from '../lib/i18n';
import { STATES } from '../lib/types';
import { chooseClinic, draftChanged, mmcRegisterUrl, forgetDoctors, kindOf, myProposal, useDirectory, useDoctor, type Clinic, type ClinicProposal, type Credentials, type DoctorKind, type DoctorRow } from '../lib/doctor';
import { Badge, Note, Page, RequiredHint, Spinner } from '../components/ui';
import { DoctorCard } from '../components/Doctors';
import { DoctorAccount, KindChoice } from '../components/DoctorRequest';

const NEW = '__new__';
const NO_PROPOSAL: ClinicProposal = { name: '', state: '', address: '', phone: '' };

/** The clinic the person works at: one FACERINNA lists, or a new one they propose. A proposal is kept switched off
    until an admin approves it; either way the clinic the workspace opens for is set by an admin. */
function ClinicChoice({ doctor, clinics, onSaved }: { doctor: DoctorRow; clinics: Clinic[]; onSaved: () => void }) {
  const { lang } = useLang(); const ms = lang === 'ms';
  const listed = clinics.find(c => c.id === doctor.clinic_wanted);
  const [prop, setProp] = useState<Clinic | null>(null);
  const [pick, setPick] = useState(listed ? listed.id : '');
  const [f, setF] = useState<ClinicProposal>(NO_PROPOSAL);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  /* a clinic they proposed is not on the list: read it (they may read their own) to show it waiting */
  useEffect(() => {
    let live = true;
    if (doctor.clinic_wanted && !listed) {
      void myProposal(doctor.clinic_wanted).then(c => {
        if (!live) return; setProp(c);
        if (c && c.review === 'pending') { setPick(NEW); setF({ name: c.name, state: c.state, address: c.address, phone: c.phone }); }
      });
    } else setProp(null);
    return () => { live = false; };
  }, [doctor.clinic_wanted, listed]);
  const set = (k: keyof ClinicProposal) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));
  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(null);
    if (!pick) { setMsg({ ok: false, text: ms ? 'Pilih klinik anda, atau cadangkan klinik baharu.' : z('Choose your clinic, or propose a new one.') }); return; }
    setBusy(true);
    const err = await chooseClinic(pick === NEW ? { proposal: f } : { clinic: pick });
    setBusy(false);
    if (err) { setMsg({ ok: false, text: message({ message: err }) }); return; }
    setMsg({ ok: true, text: pick === NEW
      ? (ms ? 'Cadangan anda disimpan. Klinik ini menunggu kelulusan admin FACERINNA.' : z('Your proposal is saved. The clinic is waiting for a FACERINNA admin to approve it.'))
      : (ms ? 'Pilihan anda disimpan. Admin FACERINNA akan menetapkannya sebagai klinik anda.' : z('Your choice is saved. A FACERINNA admin sets it as your clinic.')) });
    forgetDoctors(); onSaved();
  }
  const current = clinics.find(c => c.id === doctor.clinic_id);
  const waitingOn = !!doctor.clinic_wanted && doctor.clinic_wanted !== doctor.clinic_id;
  return (
    <form onSubmit={save} className="card grid gap-3 p-5" data-testid="doctor-clinic">
      <h2 className="font-semibold">{ms ? 'Klinik anda' : z('Your clinic')}</h2>
      {current && <p className="text-sm"><span className="text-ink-soft">{ms ? 'Ruang kerja anda dibuka untuk' : z('Your workspace is open for')}: </span><b>{current.name}{current.state ? `, ${current.state}` : ''}</b></p>}
      {waitingOn && listed && <p className="text-sm" data-testid="clinic-wanted"><span className="text-ink-soft">{ms ? 'Pilihan anda, menunggu admin' : z('Your choice, waiting for an admin')}: </span><b>{listed.name}</b></p>}
      {waitingOn && prop && prop.review === 'pending' && <div data-testid="clinic-proposed"><Note tone="warn">{pick3(
        `You proposed "${prop.name}". It is waiting for a FACERINNA admin to approve it, and patients cannot choose it yet.`,
        `Anda mencadangkan "${prop.name}". Klinik ini menunggu kelulusan admin FACERINNA dan belum boleh dipilih oleh pesakit.`,
        `您提议了“${prop.name}”。该诊所正在等待 FACERINNA 管理员批准，患者暂时还不能选择它。`)}</Note></div>}
      <div>
        <label className="label" htmlFor="dp-clinic">{ms ? 'Klinik tempat anda berkhidmat' : z('The clinic where you practise')}</label>
        <select id="dp-clinic" className="field" data-required="" value={pick} onChange={e => { setPick(e.target.value); setMsg(null); }}>
          <option value="">{ms ? 'Pilih klinik' : z('Choose the clinic')}</option>
          {clinics.map(c => <option key={c.id} value={c.id}>{c.name}{c.state ? `, ${c.state}` : ''}</option>)}
          <option value={NEW}>{ms ? 'Klinik saya tiada dalam senarai: cadangkannya' : z('My clinic is not listed: propose it')}</option>
        </select>
      </div>
      {pick === NEW && <div className="grid gap-3 sm:grid-cols-2" data-testid="clinic-propose">
        <div className="sm:col-span-2"><label className="label" htmlFor="cp-name">{ms ? 'Nama klinik' : z('Clinic name')}</label><input id="cp-name" className="field" required minLength={2} maxLength={160} value={f.name} onChange={set('name')} /></div>
        <div><label className="label" htmlFor="cp-state">{ms ? 'Negeri' : z('State')}</label><select id="cp-state" className="field" value={f.state} onChange={set('state')}><option value="">{ms ? 'Pilih negeri' : z('Choose the state')}</option>{STATES.map(s => <option key={s}>{s}</option>)}</select></div>
        <div><label className="label" htmlFor="cp-phone">{ms ? 'Nombor telefon klinik' : z('Clinic contact number')}</label><input id="cp-phone" className="field" type="tel" required minLength={7} maxLength={40} placeholder="03-1234 5678" value={f.phone} onChange={set('phone')} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="cp-address">{ms ? 'Alamat' : z('Address')}</label><input id="cp-address" className="field" maxLength={400} value={f.address} onChange={set('address')} /></div>
        <p className="text-xs text-ink-mute sm:col-span-2">{ms ? 'Klinik yang dicadangkan disimpan dalam keadaan dimatikan sehingga admin FACERINNA meluluskannya. Pesakit tidak melihatnya sehingga itu.' : z('A proposed clinic is kept switched off until a FACERINNA admin approves it. Patients do not see it until then.')}</p>
      </div>}
      {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
      <button className="btn justify-self-start" disabled={busy}>{pick === NEW ? (ms ? 'Hantar cadangan' : z('Send the proposal')) : (ms ? 'Simpan klinik' : z('Save the clinic'))}</button>
    </form>
  );
}

/** The doctor's or assessor's own profile and credentials. What is typed here is a draft: patients see it only after
    a FACERINNA admin has verified it, and after a later change they keep seeing the verified version until it is
    verified again. */
export default function DoctorProfile() {
  const { doctor, ready, isDoctor, reload } = useDoctor(); const { t, lang } = useLang(); const ms = lang === 'ms'; const dir = useDirectory();
  const [f, setF] = useState({ kind: 'doctor' as DoctorKind, display_name: '', qualifications: '', specialty: '', mmc_no: '', apc_year: '', training: '', bio: '' });
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [phBusy, setPhBusy] = useState(false);
  const id = doctor?.id; const stamp = doctor ? `${doctor.id}:${doctor.kind}:${doctor.display_name}:${doctor.qualifications}:${doctor.specialty}:${doctor.mmc_no}:${doctor.apc_year}:${doctor.training}:${doctor.bio}` : '';
  useEffect(() => {
    if (doctor) setF({ kind: kindOf(doctor), display_name: doctor.display_name, qualifications: doctor.qualifications, specialty: doctor.specialty, mmc_no: doctor.mmc_no, apc_year: doctor.apc_year ? String(doctor.apc_year) : '', training: doctor.training ?? '', bio: doctor.bio });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp]);
  if (!ready) return <Spinner label={t('loading')} />;
  const title = ms ? 'Kelayakan saya' : z('My credentials');
  /* no record, or one that was declined or switched off: the request card says where things stand */
  if (!doctor || doctor.status === 'declined' || doctor.status === 'off') return <Page title={title}><DoctorAccount /></Page>;
  const assessor = f.kind === 'assessor';
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));
  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(null);
    if (assessor && !f.qualifications.trim() && !f.training.trim()) { setMsg({ ok: false, text: ms ? 'Masukkan kelayakan dan latihan anda.' : z('Enter your qualification and training.') }); return; }
    setBusy(true);
    const words = { kind: f.kind, display_name: f.display_name.trim(), qualifications: f.qualifications.trim(), specialty: f.specialty.trim(), bio: f.bio.trim() };
    const { error } = await supabase.from('fx_doctors').update(assessor ? { ...words, training: f.training.trim() }
      : { ...words, mmc_no: f.mmc_no.trim(), apc_year: f.apc_year ? Number(f.apc_year) : null }).eq('id', id!);
    setBusy(false);
    if (error) setMsg({ ok: false, text: message(error) }); else { setMsg({ ok: true, text: ms ? 'Disimpan sebagai draf.' : z('Saved as a draft.') }); forgetDoctors(); void reload(); }
  }
  async function setPhoto(photo: string | null) {
    const { error } = await supabase.from('fx_doctors').update({ photo }).eq('id', id!);
    setPhBusy(false);
    if (error) setMsg({ ok: false, text: message(error) }); else { forgetDoctors(); void reload(); }
  }
  async function upload(file: File) {
    setMsg(null);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setMsg({ ok: false, text: ms ? 'Sila pilih gambar JPEG, PNG atau WebP.' : z('A JPEG, PNG or WebP picture, please.') }); return; }
    if (file.size > 1024 * 1024) { setMsg({ ok: false, text: ms ? 'Gambar sehingga 1 MB.' : z('Pictures up to 1 MB.') }); return; }
    setPhBusy(true);
    const path = `${id}/${Date.now().toString(36)}.${file.type.split('/')[1].replace('jpeg', 'jpg')}`;
    const { error } = await supabase.storage.from('fx-doctors').upload(path, file, { contentType: file.type, upsert: false });
    if (error) { setPhBusy(false); setMsg({ ok: false, text: message(error) }); return; }
    await setPhoto(supabase.storage.from('fx-doctors').getPublicUrl(path).data.publicUrl);
  }
  const clinic = dir?.clinics.find(c => c.id === doctor.clinic_id);
  const draft: Credentials = { kind: f.kind, display_name: f.display_name, qualifications: f.qualifications, specialty: f.specialty, mmc_no: assessor ? '' : f.mmc_no,
    apc_year: !assessor && f.apc_year ? Number(f.apc_year) : null, training: assessor ? f.training : '', bio: f.bio, photo: doctor.photo };
  const year = new Date().getFullYear();
  return (
    <Page title={title} eyebrow={ms ? 'Ruang kerja doktor' : z('Doctor workspace')}>
      <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0" data-testid="doctor-profile">
        <div className="grid content-start gap-4">
          <div className="card grid gap-2 p-5" data-testid="doctor-status">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={isDoctor ? 'green' : 'amber'}>{isDoctor ? (ms ? 'diluluskan' : z('approved')) : (ms ? 'menunggu pengesahan' : z('waiting for verification'))}</Badge>
              {doctor.verified ? <Badge tone="green">{ms ? 'kelayakan disahkan' : z('credentials verified')}</Badge> : <Badge>{ms ? 'kelayakan belum disahkan' : z('credentials not verified yet')}</Badge>}
            </div>
            <p className="text-sm"><span className="text-ink-soft">{ms ? 'Klinik' : z('Clinic')}: </span><b>{clinic ? `${clinic.name}${clinic.state ? `, ${clinic.state}` : ''}` : doctor.clinic_note || '-'}</b></p>
            <p className="text-xs text-ink-mute">{ms ? 'Klinik yang dibuka untuk ruang kerja anda ditetapkan oleh admin FACERINNA. Pilih atau cadangkan klinik anda di bawah.' : z('The clinic your workspace opens for is set by a FACERINNA admin. Choose or propose your clinic below.')}</p>
            {!isDoctor && <Note tone="warn">{ms ? 'Permohonan anda sedang menunggu pengesahan oleh pasukan FACERINNA. Lengkapkan profil, kelayakan dan klinik anda sementara menunggu.' : z('Your request is waiting for verification by the FACERINNA team. Complete your profile, credentials and clinic while you wait.')}</Note>}
            {doctor.verified && draftChanged(doctor) && <Note tone="warn">{ms ? 'Perubahan anda sedang menunggu pengesahan. Pesakit masih melihat versi yang telah disahkan.' : z('Your changes are waiting for verification. Patients still see the verified version.')}</Note>}
            {!doctor.verified && <p className="text-sm text-ink-soft">{ms ? 'Pesakit hanya melihat kelayakan anda selepas admin FACERINNA mengesahkannya.' : z('Patients see your credentials only after a FACERINNA admin has verified them.')}</p>}
          </div>
          <form onSubmit={save} className="card grid gap-3 p-5" data-testid="doctor-form">
            <KindChoice value={f.kind} onChange={kind => setF(v => ({ ...v, kind }))} name="dp-kind" />
            <div><label className="label" htmlFor="dp-name">{ms ? 'Nama penuh dengan gelaran' : z('Full name with title')}</label><input id="dp-name" className="field" required minLength={3} maxLength={120} placeholder={ms ? 'cth. Dr. Nama Penuh Anda' : z('e.g. Dr. Your Full Name')} value={f.display_name} onChange={set('display_name')} /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="label" htmlFor="dp-qual">{ms ? 'Kelayakan' : z('Qualifications')}</label><input id="dp-qual" className="field" maxLength={200} placeholder={assessor ? (ms ? 'cth. Ijazah Sains Bioperubatan' : z('e.g. BSc Biomedical Science')) : (ms ? 'cth. MBBS, MMed' : z('e.g. MBBS, MMed'))} value={f.qualifications} onChange={set('qualifications')} /></div>
              <div><label className="label" htmlFor="dp-spec">{ms ? 'Kepakaran' : z('Specialty')}</label><input id="dp-spec" className="field" maxLength={120} placeholder={ms ? 'cth. Dermatologi' : z('e.g. Dermatology')} value={f.specialty} onChange={set('specialty')} /></div>
              {!assessor && <div><label className="label" htmlFor="dp-mmc">{ms ? 'No. pendaftaran MPM (MMC)' : z('MMC registration no.')}</label><input id="dp-mmc" className="field" required minLength={3} maxLength={20} pattern="[A-Za-z0-9 .\/\-]{3,20}" placeholder={ms ? 'Seperti dalam daftar MPM' : z('As on the MMC register')} value={f.mmc_no} onChange={set('mmc_no')} />
                <a href={mmcRegisterUrl(f.mmc_no)} target="_blank" rel="noopener noreferrer" data-testid="mmc-link" className="mt-1 inline-flex min-h-[2.75rem] items-center gap-1 text-sm font-semibold text-brand-deep underline-offset-2 hover:underline">{ms ? 'Cari pendaftaran anda dalam daftar MPM' : z('Find your registration on the MMC register')}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden /></a></div>}
              {!assessor && <div><label className="label" htmlFor="dp-apc">{ms ? 'Tahun Sijil Amalan Tahunan' : z('Annual practising certificate, year')}</label><input id="dp-apc" className="field" type="number" min={2000} max={year + 1} placeholder={String(year)} value={f.apc_year} onChange={set('apc_year')} /></div>}
            </div>
            {assessor && <div><label className="label" htmlFor="dp-training">{ms ? 'Latihan sebagai penilai' : z('Training as an assessor')}</label><textarea id="dp-training" className="field" rows={3} maxLength={1200} placeholder={ms ? 'cth. Kursus penilaian kulit yang anda hadiri, dan tahunnya' : z('e.g. The skin grading courses you took, and the year')} value={f.training} onChange={set('training')} />
              <p className="mt-1 text-xs text-ink-mute">{ms ? 'Penilai tidak memerlukan nombor MPM. Admin FACERINNA menyemak kelayakan dan latihan anda.' : z('An assessor needs no MMC number. A FACERINNA admin checks your qualification and training.')}</p></div>}
            <div><label className="label" htmlFor="dp-bio">{ms ? 'Biodata ringkas' : z('Short bio')}</label><textarea id="dp-bio" className="field" rows={4} maxLength={1200} placeholder={ms ? 'cth. Bidang minat klinikal anda dan tempat anda berkhidmat' : z('e.g. Your clinical interests and where you practise')} value={f.bio} onChange={set('bio')} /></div>
            <div className="flex flex-wrap items-center gap-3">
              <label className={`btn-ghost cursor-pointer ${phBusy ? 'pointer-events-none opacity-50' : ''}`}>{phBusy ? (ms ? 'Menyimpan…' : z('Saving…')) : (ms ? 'Muat naik gambar profesional' : z('Upload a professional photo'))}
                <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={e => { const x = e.target.files?.[0]; e.target.value = ''; if (x) void upload(x); }} /></label>
              {doctor.photo && <button type="button" className="text-sm font-semibold text-rose-700 underline-offset-2 hover:underline" onClick={() => { setPhBusy(true); void setPhoto(null); }}>{ms ? 'Buang gambar' : z('Remove the photo')}</button>}
              <span className="text-xs text-ink-mute">{ms ? 'Pilihan. JPEG, PNG atau WebP, sehingga 1 MB. Gambar ini boleh dilihat umum, jadi muat naik gambar profesional anda sendiri sahaja.' : z('Optional. JPEG, PNG or WebP, up to 1 MB. This photo is public, so upload only your own professional photo.')}</span>
            </div>
            <RequiredHint />
            {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
            <button className="btn justify-self-start" disabled={busy}>{ms ? 'Simpan draf' : z('Save the draft')}</button>
          </form>
        </div>
        <div className="grid content-start gap-4">
          <div><h2 className="mb-2 font-semibold">{ms ? 'Apa yang pesakit lihat sekarang' : z('What patients see now')}</h2>
            {doctor.verified && doctor.published ? <div data-testid="doctor-live"><DoctorCard d={doctor.published} clinic={clinic?.name} verifiedAt={doctor.verified_at} /></div>
              : <p className="card p-4 text-sm text-ink-soft" data-testid="doctor-live-none">{ms ? 'Belum ada apa-apa: kelayakan anda belum disahkan.' : z('Nothing yet: your credentials have not been verified.')}</p>}</div>
          <div><h2 className="mb-2 font-semibold">{ms ? 'Draf anda' : z('Your draft')}</h2><div data-testid="doctor-draft"><DoctorCard d={draft} clinic={clinic?.name} /></div></div>
          {dir && <ClinicChoice key={`${doctor.clinic_wanted ?? ''}:${doctor.clinic_id ?? ''}`} doctor={doctor} clinics={dir.clinics} onSaved={() => void reload()} />}
        </div>
      </div>
    </Page>
  );
}
