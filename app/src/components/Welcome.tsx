import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useLang } from '../lib/i18n';
import { getContent } from '../lib/content';
import { CinematicWelcome, type WelcomeCopy } from '@/components/ui/cinematic-welcome';

/* The welcome, once per log in (per browser tab): staff get one wording, guests another. Both, and whether it
   shows at all, are set under Admin > Content. A first name is put where the text says {name}. */
type Screen = { on?: boolean; staff?: WelcomeCopy; guest?: WelcomeCopy; staff_ms?: WelcomeCopy; guest_ms?: WelcomeCopy };
const KEY = 'fx.welcomed';

export default function Welcome() {
  const { session, profile, isStaff } = useAuth(); const { lang } = useLang();
  const [copy, setCopy] = useState<WelcomeCopy | null>(null);
  const uid = session?.user.id;
  useEffect(() => {
    if (!uid || !profile || profile.status !== 'active') return;
    let seen = ''; try { seen = sessionStorage.getItem(KEY) ?? ''; } catch { /* private window */ }
    if (seen === uid) return;
    let live = true;
    getContent(['welcome.screen']).then(v => {
      const s = (v['welcome.screen'] ?? {}) as Screen;
      /* the BM wording for someone using the portal in BM, when an admin has written one */
      const bm = isStaff ? s.staff_ms : s.guest_ms;
      const c = lang === 'ms' && bm && bm.line1 ? bm : isStaff ? s.staff : s.guest;
      if (!live || s.on === false || !c || !c.line1) return;
      const first = (profile.full_name ?? '').trim().split(/\s+/)[0] ?? '';
      const fill = (t?: string) => (t ?? '').replace(/\{name\}/g, first).slice(0, 240);
      setCopy({ line1: fill(c.line1), line2: fill(c.line2), body: fill(c.body) });
    }).catch(() => {});
    return () => { live = false; };
  }, [uid, profile, isStaff, lang]);
  if (!copy || !uid) return null;
  return <CinematicWelcome copy={copy} enter={lang === 'ms' ? 'Masuk' : 'Enter'} onDone={() => { try { sessionStorage.setItem(KEY, uid); } catch { /* ignore */ } setCopy(null); }} />;
}
