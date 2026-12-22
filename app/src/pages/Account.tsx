import { useState, type FormEvent } from 'react';
import { supabase, message } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { useLang, two, z } from '../lib/i18n';
import { AREAS } from '../lib/types';
import { Badge, Note, Page, STATUS_TONE } from '../components/ui';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Avatar, AvatarPicker } from '@/components/ui/avatar';
import { forgetPeople } from '../lib/people';
import { TwoStepCard } from '../components/TwoStep';
import { Link } from 'react-router-dom';
import { CATEGORY_WORDS, categoryOf, useDoctor } from '../lib/doctor';
import { useMyTicket } from '../lib/mystudy';
import { DoctorAccount } from '../components/DoctorRequest';
import { StaffAccess } from '../components/StaffAccess';
import DataRequests from '../components/DataRequests';

export default function Account() {
  const { profile, refresh, isAdmin } = useAuth(); const { t, lang } = useLang(); const ms = lang === 'ms'; const { doctor, clinician } = useDoctor(); const hasStudy = useMyTicket(clinician);
  const [name, setName] = useState(profile?.full_name ?? ''); const [phone, setPhone] = useState(profile?.phone ?? '');
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [avBusy, setAvBusy] = useState(false); const [avErr, setAvErr] = useState('');
  if (!profile) return null;
  const category = categoryOf(profile.role, doctor);
  async function setAvatar(avatar: string) {
    setAvErr(''); setAvBusy(true);
    const { error } = await supabase.from('fx_profiles').update({ avatar }).eq('id', profile!.id);
    setAvBusy(false);
    if (error) setAvErr(message(error)); else { forgetPeople(); refresh(); }
  }
  async function upload(file: File) {
    setAvErr('');
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setAvErr('A JPEG, PNG or WebP picture, please.'); return; }
    if (file.size > 1024 * 1024) { setAvErr('Pictures up to 1 MB.'); return; }
    setAvBusy(true);
    const path = `${profile!.id}/${Date.now().toString(36)}.${file.type.split('/')[1].replace('jpeg', 'jpg')}`;
    const { error } = await supabase.storage.from('fx-avatars').upload(path, file, { contentType: file.type, upsert: false });
    if (error) { setAvBusy(false); setAvErr(message(error)); return; }
    await setAvatar(supabase.storage.from('fx-avatars').getPublicUrl(path).data.publicUrl);
  }
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const { error } = await supabase.from('fx_profiles').update({ full_name: name.trim(), phone: phone.trim() }).eq('id', profile!.id);
    setBusy(false);
    if (error) setMsg({ ok: false, text: message(error) }); else { setMsg({ ok: true, text: t('saved') }); refresh(); }
  }
  return (
    <Page title={t('account')}>
      <div className="card max-w-lg p-5">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          <span className="font-semibold text-ink">{profile.email}</span><Badge tone={STATUS_TONE[category]}><span data-testid="account-category">{two(CATEGORY_WORDS[category])}</span></Badge>
          {profile.role === 'staff' && profile.areas.map(a => <Badge key={a} tone="blue">{two(AREAS.find(x => x.key === a)?.label ?? [a, a])}</Badge>)}
        </div>
        <form onSubmit={save} className="space-y-4">
          <div><label className="label" htmlFor="ac-name">{t('fullName')}</label><input id="ac-name" className="field" required minLength={3} maxLength={120} placeholder={two(['e.g. Nur Aisyah binti Ahmad', 'cth. Nur Aisyah binti Ahmad'])} value={name} onChange={e => setName(e.target.value)} /></div>
          <div><label className="label" htmlFor="ac-phone">{t('phone')}</label><input id="ac-phone" className="field" type="tel" maxLength={40} placeholder="e.g. 012-345 6789" value={phone} onChange={e => setPhone(e.target.value)} /></div>
          {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
          <button className="btn" disabled={busy}>{t('save')}</button>
        </form>
      </div>
      {profile.role === 'public' && !clinician && <div className={profile.wants_staff ? 'mt-5' : ''}><StaffAccess /></div>}
      {isAdmin && <TwoStepCard />}
      <DoctorAccount />
      {hasStudy && <div className="card mt-5 max-w-lg p-5 text-sm" data-testid="earlier-ticket"><p className="text-ink-soft">{ms ? 'Anda pernah menyertai kajian kes sebelum menjadi doktor atau penilai. Tiket anda masih ada di sini.' : z('You joined a case study before you were a doctor or an assessor. Your ticket is still here.')}</p><Link to="/my" className="btn-ghost mt-3">{t('myTickets')}</Link></div>}
      <DataRequests scope="account" />
      <div className="card mt-5 grid max-w-lg gap-3 p-5" data-testid="avatar-card">
        <div className="flex items-center gap-3"><Avatar name={profile.full_name ?? profile.email ?? ''} avatar={profile.avatar} size={56} />
          <div><h2 className="font-semibold">{ms ? 'Avatar anda' : z('Your avatar')}</h2><p className="text-sm text-ink-soft">{ms ? 'Pilih satu, atau muat naik gambar anda sendiri. Rakan sekerja melihatnya di sebelah nama anda.' : z('Choose one, or upload your own picture. Colleagues see it beside your name.')}</p></div></div>
        <AvatarPicker value={profile.avatar ?? null} onChange={setAvatar} />
        <div className="flex flex-wrap items-center gap-3">
          <label className={`btn-ghost cursor-pointer ${avBusy ? 'pointer-events-none opacity-50' : ''}`}>{avBusy ? (ms ? 'Menyimpan…' : z('Saving…')) : (ms ? 'Muat naik gambar' : z('Upload a picture'))}
            <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={e => { const x = e.target.files?.[0]; e.target.value = ''; if (x) void upload(x); }} /></label>
          <span className="text-xs text-ink-mute">{ms ? 'JPEG, PNG atau WebP, sehingga 1 MB. Avatar yang dimuat naik boleh dilihat umum.' : z('JPEG, PNG or WebP, up to 1 MB. Uploaded avatars are public.')}</span>
        </div>
        {avErr && <Note tone="error">{avErr}</Note>}
      </div>
      <ThemeToggle className="mt-5 max-w-3xl" />
    </Page>
  );
}
