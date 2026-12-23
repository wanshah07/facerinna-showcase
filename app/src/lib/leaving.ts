import { useEffect, useRef } from 'react';

/* The portal is logging out by itself (components/IdleGuard.tsx). The browser's "leave this page?" would hold the page, and what is
   on it, on the screen until somebody answers, so whatever asks about unsaved work before a page goes keeps quiet then. */
let going = false;
export const leaveNow = () => { going = true; location.reload(); };
export const leavingNow = () => going;

/* Something chosen or typed that only a button keeps (a photograph before Save, a note before Add): asked about before the page it is
   on goes, whether by a link, by the browser's Back or by closing the tab. Back is caught as in components/ui/window.tsx: while there is
   something to lose the page is one step deeper in the browser's history. */
let marks = 0, sure = 0;   // sure: somebody has just said yes, so a second thing on the same page does not ask again
export function useAskLeaving(on: boolean, question: string): void {
  const say = useRef(question); say.current = question;
  useEffect(() => {
    if (!on) return; const tag = `k${++marks}`, page = location.href; const here = () => (history.state as { fxKeep?: string } | null)?.fxKeep === tag;
    const mark = () => history.pushState({ ...(history.state as object | null), fxKeep: tag }, ''); const ok = () => { if (Date.now() - sure < 1000) return true; if (!confirm(say.current)) return false; sure = Date.now(); return true; };
    const link = (e: MouseEvent) => { const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href]'); if (!a || a.target === '_blank' || e.ctrlKey || e.metaKey || e.shiftKey || !/^https?:/.test(a.href) || a.href === location.href) return; if (!ok()) { e.preventDefault(); e.stopPropagation(); } };
    const back = () => { if (location.href !== page || here()) return; if (ok()) history.back(); else mark(); };
    const close = (e: BeforeUnloadEvent) => { if (!going) e.preventDefault(); };
    mark(); document.addEventListener('click', link, true); addEventListener('popstate', back); addEventListener('beforeunload', close);
    return () => { document.removeEventListener('click', link, true); removeEventListener('popstate', back); removeEventListener('beforeunload', close); if (location.href === page && here()) history.back(); };
  }, [on]);
}
