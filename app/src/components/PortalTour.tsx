import { useEffect, useMemo, useState } from 'react';
import { Tour, type TourStep } from '@/components/ui/product-tour';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z } from '../lib/i18n';
import { useDoctor } from '../lib/doctor';
import { useMyStudy } from '../lib/mystudy';
import { usePrefs } from '../lib/prefs';
import { TOUR } from '../lib/tour';

/* A walk round the portal, started by the person (Guide, or the list on Home), never by itself. It points at what is on the
   screen in front of them, so a phone is shown its menu button where a desk is shown the menu. */
export default function PortalTour() {
  const { profile, isStaff, isAdmin, can } = useAuth(); const { isDoctor } = useDoctor(); const invited = useMyStudy(); const { lang } = useLang(); const ms = lang === 'ms'; const [on, setOn] = useState(false); const { prefs, set } = usePrefs();
  useEffect(() => { const f = () => setOn(true); addEventListener(TOUR, f); return () => removeEventListener(TOUR, f); }, []);
  const steps = useMemo<TourStep[]>(() => { const tt = (en: string, my: string) => (ms ? my : z(en)); return [
    { title: tt('A short walk round the portal', 'Lawatan ringkas ke portal'), content: tt('About a minute. Press Next to go on, or the cross to leave at any time.', 'Lebih kurang seminit. Tekan Seterusnya untuk teruskan, atau tanda pangkah untuk keluar pada bila-bila masa.') },
    { target: '[data-tour="menu"]', title: tt('The menu', 'Menu'), placement: 'right', content: isAdmin ? tt('Every page you may open. A number beside a name is how many things are waiting there.', 'Setiap halaman yang boleh anda buka. Nombor di sebelah nama ialah bilangan perkara yang menunggu di situ.') : isStaff ? tt('Every page you may open. An admin decides which ones, under Members.', 'Setiap halaman yang boleh anda buka. Admin menetapkannya di bawah Ahli.') : tt('Every page you may open is here.', 'Setiap halaman yang boleh anda buka ada di sini.') },
    { target: '[data-testid="today-tasks"]', title: tt('Tasks for today', 'Tugas untuk hari ini'), content: tt('What is waiting for you today, each one a link to the place. Press + to write a task of your own; only you can read it.', 'Apa yang menunggu anda hari ini, setiap satu pautan ke tempatnya. Tekan + untuk menulis tugas anda sendiri; hanya anda boleh membacanya.') },
    ...(isDoctor ? [{ target: '[data-testid="clinic-todo"]', title: tt('Today at your clinic', 'Hari ini di klinik anda'), content: tt('Who comes today, and whose forms are still to be filled in. Press a name to open the record.', 'Siapa yang datang hari ini, dan borang siapa yang belum diisi. Tekan nama untuk membuka rekod.') }] : []),
    ...(invited && !isDoctor && !isStaff ? [{ target: '[data-testid="do-now"]', title: tt('Do this now', 'Buat ini sekarang'), content: tt('The next form or photograph of your visit. One press opens exactly that.', 'Borang atau gambar seterusnya bagi lawatan anda. Satu tekanan membuka yang itu sahaja.') }] : []),
    ...(isStaff ? [{ target: '[data-testid="home-overview"]', title: tt('The overview', 'Gambaran keseluruhan'), placement: 'top' as const, content: can('case_studies') ? tt('Figures of the work and of the case studies you manage.', 'Angka kerja dan kajian kes yang anda urus.') : tt('Figures of the work: what is open, late and done.', 'Angka kerja: apa yang terbuka, lewat dan selesai.') }] : []),
    { target: '[data-testid="lang-picker"]', title: tt('Your language', 'Bahasa anda'), content: tt('English, Bahasa Malaysia or Chinese. It changes at once and is remembered.', 'Inggeris, Bahasa Malaysia atau Cina. Ia berubah serta-merta dan diingati.') },
    { target: '[data-tour="look"]', title: tt('How it looks', 'Rupa portal'), content: tt('Colours, letter shapes and a dark look for the evening.', 'Warna, bentuk huruf dan rupa gelap untuk waktu malam.') },
    { title: tt('That is all', 'Itu sahaja'), content: tt('The Calendar has your dates. The Guide and the FAQ in the menu answer the rest. You can start this walk again from the Guide.', 'Kalendar mengandungi tarikh anda. Panduan dan Soalan lazim dalam menu menjawab selebihnya. Anda boleh memulakan lawatan ini semula daripada Panduan.') },
  ]; }, [ms, lang, isAdmin, isStaff, isDoctor, invited, can]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!on || !profile) return null;
  const w = ms ? { close: 'Tutup lawatan', back: 'Kembali', next: 'Seterusnya', done: 'Selesai', step: (n: number, of: number) => `Langkah ${n} daripada ${of}` } : { close: z('Close the tour'), back: z('Back'), next: z('Next'), done: z('Done'), step: (n: number, of: number) => z(`Step ${n} of ${of}`) };
  return <Tour steps={steps} words={w} onClose={finished => { setOn(false); if (finished && !prefs.seen.includes('tour')) set({ seen: [...prefs.seen, 'tour'] }); }} />;
}
