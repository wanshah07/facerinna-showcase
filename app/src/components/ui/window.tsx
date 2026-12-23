import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { useLang, z } from '../../lib/i18n';
import { leavingNow } from '../../lib/leaving';

/* A record opened over the page. It closes with its own buttons, with Esc, with a press outside it and with the phone's
   Back button, and it asks first when something typed in it has not been saved. The page behind does not scroll, the
   keyboard stays inside, and it goes back to where it was afterwards.

   What counts as not saved: a field touched since it opened that is still there. A form that was saved or cancelled is
   taken away by its own code, and its fields with it. A control that only changes what is shown carries data-nosave. */
let opened = 0;
export default function Window({ label, onClose, testid, full = false, children }: { label: string; /** the whole screen, for something to look at closely; what is inside does its own scrolling */ full?: boolean; onClose: () => void; testid?: string; children: (close: () => void) => ReactNode }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const root = useRef<HTMLDivElement>(null); const panel = useRef<HTMLDivElement>(null);
  const touched = useRef(new Set<Element>()); const done = useRef(onClose); done.current = onClose; const shut = useRef<() => void>(() => undefined);
  const dirty = useCallback(() => { for (const e of touched.current) if (!e.isConnected) touched.current.delete(e); return touched.current.size > 0; }, []);
  const ask = useRef<() => boolean>(() => true); ask.current = () => !dirty() || confirm(ms ? 'Ada perubahan yang belum disimpan dalam rekod ini. Tutup tanpa menyimpan?' : z('There are changes in this record that are not saved. Close it without saving?'));
  const close = useCallback(() => { if (ask.current()) shut.current(); }, []);
  useEffect(() => {
    const el = root.current!, before = document.activeElement as HTMLElement | null, seen = touched.current, tag = `w${++opened}`;
    const note = (e: Event) => { const t = e.target as Element; if (!t.closest('[data-nosave]') && !(t instanceof HTMLInputElement && t.type === 'search')) seen.add(t.closest('[role=radio],[role=checkbox]') ?? t); };
    const press = (e: Event) => { const t = (e.target as Element).closest('[role=radio],[role=checkbox]'); if (t && !t.closest('[data-nosave]')) seen.add(t); };
    el.addEventListener('input', note, true); el.addEventListener('click', press, true);
    const top = () => { const all = document.querySelectorAll('[role="dialog"]'); return all[all.length - 1] === el; };
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !top()) return;
      if (e.key === 'Escape') { e.preventDefault(); if (ask.current()) shut.current(); return; }
      if (e.key !== 'Tab') return;
      const f = [...el.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex="0"]')].filter(x => x.getClientRects().length > 0); if (!f.length) return;
      const at = document.activeElement; const first = f[0], last = f[f.length - 1];
      if (e.shiftKey ? at === first || !el.contains(at) || at === panel.current : at === last || !el.contains(at)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    };
    /* Back closes the window instead of leaving the page: the window is one step in the browser's own history. The step is taken
       back only by the window's own closing: when the page itself goes (a link in it, logging out), going back would undo that. */
    let over = false;
    const mark = () => history.pushState({ ...(history.state as object | null), fxWindow: tag }, '');
    const here = () => (history.state as { fxWindow?: string } | null)?.fxWindow === tag;
    shut.current = () => { over = true; done.current(); if (here()) history.back(); };
    const back = () => { if (over || here()) return; if (ask.current()) done.current(); else mark(); };
    const leave = (e: BeforeUnloadEvent) => { if (dirty() && !leavingNow()) e.preventDefault(); };
    mark(); document.addEventListener('keydown', key); addEventListener('popstate', back); addEventListener('beforeunload', leave);
    const flow = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'; panel.current?.focus({ preventScroll: true });
    return () => { el.removeEventListener('input', note, true); el.removeEventListener('click', press, true); document.removeEventListener('keydown', key); removeEventListener('popstate', back); removeEventListener('beforeunload', leave);
      seen.clear(); document.documentElement.style.overflow = flow; before?.focus?.({ preventScroll: true }); };
  }, [dirty]);
  return (
    <div ref={root} className="fixed inset-0 z-40 grid place-items-end bg-ink/40 sm:place-items-center" role="dialog" aria-modal="true" aria-label={label} onMouseDown={e => { if (e.target === e.currentTarget) { e.preventDefault(); close(); } }} data-testid={testid}>
      <div ref={panel} tabIndex={-1} className={full ? 'h-[100dvh] w-screen overflow-hidden bg-white outline-none sm:h-[96dvh] sm:w-[96vw] sm:rounded-2xl sm:shadow-card' : 'fx-win max-h-[92dvh] w-full max-w-3xl overflow-y-auto overscroll-contain rounded-t-2xl bg-white p-4 shadow-card outline-none sm:rounded-2xl sm:p-5 xl:max-w-5xl 2xl:max-w-6xl'}>{children(close)}</div>
    </div>
  );
}
