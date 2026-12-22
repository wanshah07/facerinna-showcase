import { Suspense, lazy, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z } from '../lib/i18n';
import { getContent } from '../lib/content';
import type { WelcomeCopy } from '@/components/ui/cinematic-welcome';

/* the moving screen and what moves it are fetched only when there is a welcome to show; if they cannot be, there is none */
type Screened = typeof import('@/components/ui/cinematic-welcome').CinematicWelcome;
const CinematicWelcome = lazy((): Promise<{ default: Screened }> => import('@/components/ui/cinematic-welcome').then(m => ({ default: m.CinematicWelcome }), () => ({ default: NoWelcome as unknown as Screened })));
function NoWelcome({ onDone }: { onDone: () => void }) { useEffect(() => { onDone(); }, [onDone]); return null; }

/* The welcome, once per log in (per browser tab): staff get one wording, guests another. Both, and whether it
   shows at all, are set under Admin > Content. A first name is put where the text says {name}. */
type Screen = { on?: boolean; staff?: WelcomeCopy; guest?: WelcomeCopy; staff_ms?: WelcomeCopy; guest_ms?: WelcomeCopy };
const KEY = 'fx.welcomed';

export default function Welcome() {
  const { session, profile, isStaff } = useAuth(); const { lang } = useLang();
  const [copy, setCopy] = useState<WelcomeCopy | null>(null);
  /* until it is known whether there is a welcome to show, the dashboard stays covered: it must never be seen
     for a moment before the welcome */
  const [decided, setDecided] = useState('');
  const uid = session?.user.id;
  useEffect(() => {
    if (!uid || !profile || profile.status !== 'active') return;
    let seen = ''; try { seen = sessionStorage.getItem(KEY) ?? ''; } catch { /* private window */ }
    if (seen === uid) { setDecided(uid); return; }
    let live = true;
    getContent(['welcome.screen']).then(v => {
      const s = (v['welcome.screen'] ?? {}) as Screen;
      /* the BM wording for someone using the portal in BM, when an admin has written one */
      const bm = isStaff ? s.staff_ms : s.guest_ms;
      const c = lang === 'ms' && bm && bm.line1 ? bm : isStaff ? s.staff : s.guest;
      if (!live) return;
      if (s.on === false || !c || !c.line1) { setDecided(uid); return; }
      const first = (profile.full_name ?? '').trim().split(/\s+/)[0] ?? '';
      const fill = (t?: string) => (t ?? '').replace(/\{name\}/g, first).slice(0, 240);
      setCopy({ line1: fill(c.line1), line2: fill(c.line2), body: fill(c.body) }); setDecided(uid);
    }).catch(() => { if (live) setDecided(uid); });
    return () => { live = false; };
  }, [uid, profile, isStaff, lang]);
  let seenNow = ''; try { seenNow = sessionStorage.getItem(KEY) ?? ''; } catch { /* private window */ }
  const cover = <div data-testid="welcome-cover" aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 199, background: '#061428' }} />;
  if (uid && profile?.status === 'active' && decided !== uid && seenNow !== uid) return cover;
  if (!copy || !uid) return null;
  return <Suspense fallback={cover}><CinematicWelcome copy={copy} enter={lang === 'ms' ? 'Masuk' : z('Enter')} onDone={() => { try { sessionStorage.setItem(KEY, uid); } catch { /* ignore */ } setCopy(null); }} /></Suspense>;
}
