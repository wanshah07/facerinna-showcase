import { useEffect, useState } from 'react';
import { Onboarding01, type OnboardingStep } from '@/components/ui/onboarding-01';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z } from '../lib/i18n';
import { usePrefs } from '../lib/prefs';
import { profileIncomplete, useDoctor } from '../lib/doctor';
import { useMyStudy } from '../lib/mystudy';
import { supabase } from '../lib/supabase';
import { startTour } from '../lib/tour';
import { useNeedsTwoStep } from './TwoStep';

/* What somebody new has left to set up, on Home, by what they are. Each line is done when the record says so; when all of them are,
   or the person puts the list away, it is gone for good (kept with their settings, so on their other devices too). */
interface Facts { tickets: number; clinic: number; forms: number; admins: number; clinics: number; open: number }
const count = (q: PromiseLike<{ count: number | null; error: unknown }>) => q.then(r => (r.error || typeof r.count !== 'number' ? null : r.count), () => null);

export default function GetStarted() {
  const { profile, isAdmin, isStaff } = useAuth(); const { doctor, isDoctor, clinician, ready } = useDoctor(); const invited = useMyStudy(); const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const { prefs, set } = usePrefs(); const [f, setF] = useState<Partial<Facts> | null>(null); const needs = useNeedsTwoStep(); const off = prefs.seen.includes('setup'); const uid = profile?.id ?? ''; const patient = invited && ready && !clinician && !isStaff;
  useEffect(() => {
    if (off || !uid || !ready) return; let live = true; const head = { count: 'exact' as const, head: true };
    void (async () => {
      const out: Partial<Record<keyof Facts, number | null>> = {};
      if (patient) { const { data } = await supabase.rpc('fx_my_enrolments').then(r => r, () => ({ data: null })); const ids = (Array.isArray(data) ? data as { id: string; status: string }[] : []).filter(t => !['withdrawn', 'declined'].includes(t.status)).map(t => t.id); out.tickets = Array.isArray(data) ? ids.length : null;
        if (ids.length) [out.clinic, out.forms] = await Promise.all([count(supabase.from('fx_enrolment_clinic').select('enrolment_id', head).in('enrolment_id', ids)), count(supabase.from('fx_assessments').select('id', head).in('enrolment_id', ids).eq('rater', 'patient'))]); else { out.clinic = 0; out.forms = 0; } }
      if (isAdmin) [out.admins, out.clinics, out.open] = await Promise.all([count(supabase.from('fx_profiles').select('id', head).eq('role', 'admin').eq('status', 'active')), count(supabase.from('fx_clinics').select('id', head).eq('active', true)), count(supabase.from('fx_studies').select('id', head).eq('status', 'open'))]);
      if (live) setF(Object.fromEntries(Object.entries(out).filter(([, v]) => v !== null)) as Partial<Facts>);
    })(); return () => { live = false; };
  }, [off, uid, ready, patient, isAdmin]);
  if (off || !profile || !ready || !f) return null;
  const has = (k: keyof Facts, n: number) => (f[k] ?? 0) >= n, known = (k: keyof Facts) => f[k] !== undefined; const steps: OnboardingStep[] = [];
  const add = (id: string, completed: boolean, title: string, description: string, action?: OnboardingStep['action']) => { steps.push({ id, completed, title, description, action }); };
  add('tour', prefs.seen.includes('tour'), tt('Take a short walk round', 'Ikuti lawatan ringkas'), tt('About a minute: where the menu is, what waits for you today, and how to change the language.', 'Lebih kurang seminit: di mana menu, apa yang menunggu anda hari ini, dan cara menukar bahasa.'), { label: tt('Start the tour', 'Mulakan lawatan'), run: startTour });
  if (patient && known('tickets')) { add('join', has('tickets', 1), tt('Join your case study', 'Sertai kajian kes anda'), tt('Read what it is about, then join in a few steps. You get a ticket number at the end.', 'Baca tentangnya, kemudian sertai dalam beberapa langkah. Anda mendapat nombor tiket pada akhirnya.'), { label: tt('Open the case study', 'Buka kajian kes'), to: '/case-studies' });
    if (known('clinic')) add('clinic', has('clinic', 1), tt('Choose your clinic', 'Pilih klinik anda'), tt('Its doctor can then see your forms and photographs, and set the time of your visits. If you take part without a clinic, leave this one.', 'Doktornya kemudian boleh melihat borang dan gambar anda, dan menetapkan masa lawatan anda. Jika anda menyertai tanpa klinik, biarkan yang ini.'), has('tickets', 1) ? { label: tt('Open my ticket', 'Buka tiket saya'), to: '/my' } : undefined);
    if (known('forms')) add('form', has('forms', 1), tt('Fill in your first form', 'Isi borang pertama anda'), tt('The Day 0 forms come first, before you start with the product. They save by themselves.', 'Borang Hari 0 didahulukan, sebelum anda mula menggunakan produk. Ia disimpan dengan sendirinya.'), has('tickets', 1) ? { label: tt('Open my ticket', 'Buka tiket saya'), to: '/my' } : undefined); }
  if (doctor && (isDoctor || doctor.status === 'pending')) { add('credentials', !profileIncomplete(doctor), tt('Write your credentials', 'Tulis kelayakan anda'), tt('Your name as it is registered, your MMC number or qualification, and your clinic. They are printed on the reports you sign.', 'Nama anda seperti yang didaftarkan, nombor MMC atau kelayakan anda, dan klinik anda. Ia dicetak pada laporan yang anda tandatangani.'), { label: tt('Open My credentials', 'Buka Kelayakan saya'), to: '/doctor/profile' });
    add('verified', doctor.verified === true, tt('An admin verifies them', 'Admin mengesahkannya'), tt('Nothing for you to do. Patients see you as a verified doctor, and you can sign reports, once this is done.', 'Tiada apa yang perlu anda lakukan. Pesakit melihat anda sebagai doktor yang disahkan, dan anda boleh menandatangani laporan, selepas ini selesai.')); }
  if (isAdmin || isDoctor) add('two-step', !needs, tt('Set up two-step login', 'Sediakan log masuk dua langkah'), tt('A code from your phone besides the password. What you can open here deserves more than a password.', 'Kod daripada telefon anda selain kata laluan. Apa yang boleh anda buka di sini memerlukan lebih daripada kata laluan.'), { label: tt('Set it up', 'Sediakan'), to: '/account' });
  add('photo', Boolean(profile.avatar), tt('Add your photo', 'Tambah gambar anda'), isStaff ? tt('Your colleagues see it beside the work you are on.', 'Rakan sekerja anda melihatnya di sebelah kerja anda.') : tt('Yours, or one of the ready pictures. Optional.', 'Gambar anda, atau salah satu gambar sedia ada. Pilihan.'), { label: tt('Open my account', 'Buka akaun saya'), to: '/account' });
  if (isAdmin) { if (known('admins')) add('second-admin', has('admins', 2), tt('Make a second admin', 'Lantik admin kedua'), tt('If you lose your phone or your password, only another admin can let you back in.', 'Jika anda kehilangan telefon atau kata laluan, hanya admin lain boleh membuka semula akses anda.'), { label: tt('Open Members', 'Buka Ahli'), to: '/admin/members' });
    if (known('clinics')) add('clinics', has('clinics', 1), tt('Add a clinic', 'Tambah klinik'), tt('Doctors and participants choose from this list.', 'Doktor dan peserta memilih daripada senarai ini.'), { label: tt('Open Members', 'Buka Ahli'), to: '/admin/members?tab=clinics' });
    if (known('open')) add('study', has('open', 1), tt('Open a case study', 'Buka kajian kes'), tt('Write it as a draft, choose its visits and forms, then open it.', 'Tulis sebagai draf, pilih lawatan dan borangnya, kemudian bukanya.'), { label: tt('Open Case studies', 'Buka Kajian kes'), to: '/admin/case-studies' }); }
  if (steps.every(s => s.completed)) return null;
  return <Onboarding01 steps={steps} words={{ title: tt('Get started', 'Mula di sini'), done: (n, of) => (ms ? `${n} / ${of} siap` : z(`${n} of ${of} done`)), hide: tt('Put this list away', 'Simpan senarai ini'), completed: tt('done', 'siap'), notYet: tt('not done yet', 'belum siap') }}
    onHide={() => { if (confirm(tt('Put this list away? It does not come back.', 'Simpan senarai ini? Ia tidak akan muncul semula.'))) set({ seen: [...prefs.seen.filter(x => x !== 'setup'), 'setup'] }); }} />;
}
