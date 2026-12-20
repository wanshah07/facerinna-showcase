import { useEffect, useState, type FormEvent } from 'react';
import { supabase, message } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import { draftChanged, forgetDoctors, useDirectory, useDoctor, type Credentials } from '../lib/doctor';
import { Badge, Note, Page, Spinner } from '../components/ui';
import { DoctorCard } from '../components/Doctors';
import { DoctorAccount } from '../components/DoctorRequest';

/** The doctor's own credentials. What is typed here is a draft: patients see it only after a FACERINNA admin
    has verified it, and after a later change they keep seeing the verified version until it is verified again. */
export default function DoctorProfile() {
  const { doctor, ready, isDoctor, reload } = useDoctor(); const { t, lang } = useLang(); const ms = lang === 'ms'; const dir = useDirectory();
  const [f, setF] = useState({ display_name: '', qualifications: '', specialty: '', mmc_no: '', apc_year: '', bio: '' });
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [phBusy, setPhBusy] = useState(false);
  const id = doctor?.id; const stamp = doctor ? `${doctor.id}:${doctor.display_name}:${doctor.qualifications}:${doctor.specialty}:${doctor.mmc_no}:${doctor.apc_year}:${doctor.bio}` : '';
  useEffect(() => {
    if (doctor) setF({ display_name: doctor.display_name, qualifications: doctor.qualifications, specialty: doctor.specialty, mmc_no: doctor.mmc_no, apc_year: doctor.apc_year ? String(doctor.apc_year) : '', bio: doctor.bio });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp]);
  if (!ready) return <Spinner label={t('loading')} />;
  const title = ms ? 'Kelayakan saya' : z('My credentials');
  /* no record, or one that was declined or switched off: the request card says where things stand */
  if (!doctor || doctor.status === 'declined' || doctor.status === 'off') return <Page title={title}><DoctorAccount /></Page>;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const { error } = await supabase.from('fx_doctors').update({ display_name: f.display_name.trim(), qualifications: f.qualifications.trim(), specialty: f.specialty.trim(), mmc_no: f.mmc_no.trim(), apc_year: f.apc_year ? Number(f.apc_year) : null, bio: f.bio.trim() }).eq('id', id!);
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
  const draft: Credentials = { display_name: f.display_name, qualifications: f.qualifications, specialty: f.specialty, mmc_no: f.mmc_no, apc_year: f.apc_year ? Number(f.apc_year) : null, bio: f.bio, photo: doctor.photo };
  const year = new Date().getFullYear();
  return (
    <Page title={title} eyebrow={ms ? 'Ruang kerja doktor' : z('Doctor workspace')}>
      <div className="grid max-w-5xl gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="grid content-start gap-4">
          <div className="card grid gap-2 p-5" data-testid="doctor-status">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={isDoctor ? 'green' : 'amber'}>{isDoctor ? (ms ? 'diluluskan' : z('approved')) : (ms ? 'menunggu pengesahan' : z('waiting for verification'))}</Badge>
              {doctor.verified ? <Badge tone="green">{ms ? 'kelayakan disahkan' : z('credentials verified')}</Badge> : <Badge>{ms ? 'kelayakan belum disahkan' : z('credentials not verified yet')}</Badge>}
            </div>
            <p className="text-sm"><span className="text-ink-soft">{ms ? 'Klinik' : z('Clinic')}: </span><b>{clinic ? `${clinic.name}${clinic.state ? `, ${clinic.state}` : ''}` : doctor.clinic_note || '-'}</b></p>
            <p className="text-xs text-ink-mute">{ms ? 'Klinik anda ditetapkan oleh admin FACERINNA. Untuk menukarnya, hubungi pasukan FACERINNA.' : z('Your clinic is set by a FACERINNA admin. To change it, contact the FACERINNA team.')}</p>
            {!isDoctor && <Note tone="warn">{ms ? 'Permohonan anda sedang menunggu pengesahan oleh pasukan FACERINNA. Anda boleh melengkapkan kelayakan anda sementara menunggu.' : z('Your request is waiting for verification by the FACERINNA team. You can complete your credentials while you wait.')}</Note>}
            {doctor.verified && draftChanged(doctor) && <Note tone="warn">{ms ? 'Perubahan anda sedang menunggu pengesahan. Pesakit masih melihat versi yang telah disahkan.' : z('Your changes are waiting for verification. Patients still see the verified version.')}</Note>}
            {!doctor.verified && <p className="text-sm text-ink-soft">{ms ? 'Pesakit hanya melihat kelayakan anda selepas admin FACERINNA mengesahkannya.' : z('Patients see your credentials only after a FACERINNA admin has verified them.')}</p>}
          </div>
          <form onSubmit={save} className="card grid gap-3 p-5" data-testid="doctor-form">
            <div><label className="label" htmlFor="dp-name">{ms ? 'Nama penuh dengan gelaran' : z('Full name with title')}</label><input id="dp-name" className="field" required minLength={3} maxLength={120} placeholder={ms ? 'cth. Dr. Nama Penuh Anda' : z('e.g. Dr. Your Full Name')} value={f.display_name} onChange={set('display_name')} /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="label" htmlFor="dp-qual">{ms ? 'Kelayakan' : z('Qualifications')}</label><input id="dp-qual" className="field" maxLength={200} placeholder={ms ? 'cth. MBBS, MMed' : z('e.g. MBBS, MMed')} value={f.qualifications} onChange={set('qualifications')} /></div>
              <div><label className="label" htmlFor="dp-spec">{ms ? 'Kepakaran' : z('Specialty')}</label><input id="dp-spec" className="field" maxLength={120} placeholder={ms ? 'cth. Dermatologi' : z('e.g. Dermatology')} value={f.specialty} onChange={set('specialty')} /></div>
              <div><label className="label" htmlFor="dp-mmc">{ms ? 'No. pendaftaran MPM (MMC)' : z('MMC registration no.')}</label><input id="dp-mmc" className="field" required minLength={3} maxLength={20} pattern="[A-Za-z0-9 ./\-]{3,20}" placeholder={ms ? 'Seperti dalam daftar MPM' : z('As on the MMC register')} value={f.mmc_no} onChange={set('mmc_no')} /></div>
              <div><label className="label" htmlFor="dp-apc">{ms ? 'Tahun Sijil Amalan Tahunan' : z('Annual practising certificate, year')}</label><input id="dp-apc" className="field" type="number" min={2000} max={year + 1} placeholder={String(year)} value={f.apc_year} onChange={set('apc_year')} /></div>
            </div>
            <div><label className="label" htmlFor="dp-bio">{ms ? 'Biodata ringkas' : z('Short bio')}</label><textarea id="dp-bio" className="field" rows={4} maxLength={1200} placeholder={ms ? 'cth. Bidang minat klinikal anda dan tempat anda berkhidmat' : z('e.g. Your clinical interests and where you practise')} value={f.bio} onChange={set('bio')} /></div>
            <div className="flex flex-wrap items-center gap-3">
              <label className={`btn-ghost cursor-pointer ${phBusy ? 'pointer-events-none opacity-50' : ''}`}>{phBusy ? (ms ? 'Menyimpan…' : z('Saving…')) : (ms ? 'Muat naik gambar profesional' : z('Upload a professional photo'))}
                <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={e => { const x = e.target.files?.[0]; e.target.value = ''; if (x) void upload(x); }} /></label>
              {doctor.photo && <button type="button" className="text-sm font-semibold text-rose-700 underline-offset-2 hover:underline" onClick={() => { setPhBusy(true); void setPhoto(null); }}>{ms ? 'Buang gambar' : z('Remove the photo')}</button>}
              <span className="text-xs text-ink-mute">{ms ? 'Pilihan. JPEG, PNG atau WebP, sehingga 1 MB. Gambar ini boleh dilihat umum, jadi muat naik gambar profesional anda sendiri sahaja.' : z('Optional. JPEG, PNG or WebP, up to 1 MB. This photo is public, so upload only your own professional photo.')}</span>
            </div>
            {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
            <button className="btn justify-self-start" disabled={busy}>{ms ? 'Simpan draf' : z('Save the draft')}</button>
          </form>
        </div>
        <div className="grid content-start gap-4">
          <div><h2 className="mb-2 font-semibold">{ms ? 'Apa yang pesakit lihat sekarang' : z('What patients see now')}</h2>
            {doctor.verified && doctor.published ? <div data-testid="doctor-live"><DoctorCard d={doctor.published} clinic={clinic?.name} verifiedAt={doctor.verified_at} /></div>
              : <p className="card p-4 text-sm text-ink-soft" data-testid="doctor-live-none">{ms ? 'Belum ada apa-apa: kelayakan anda belum disahkan.' : z('Nothing yet: your credentials have not been verified.')}</p>}</div>
          <div><h2 className="mb-2 font-semibold">{ms ? 'Draf anda' : z('Your draft')}</h2><div data-testid="doctor-draft"><DoctorCard d={draft} clinic={clinic?.name} /></div></div>
        </div>
      </div>
    </Page>
  );
}
