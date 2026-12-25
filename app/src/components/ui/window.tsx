import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { useStep, useTouched } from './guard';

/** What lies over the page holds the keyboard: Esc closes it, Tab stays inside, the page behind does not scroll, and the keyboard goes back
    to where it was afterwards. For a Window, and for the menu of a phone. */
export function useHeld(root: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>, close: () => void) {
  const shut = useRef(close); shut.current = close;
  useEffect(() => {
    const el = root.current!, before = document.activeElement as HTMLElement | null;
    const top = () => { const all = document.querySelectorAll('[role="dialog"]'); return all[all.length - 1] === el; };
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !top()) return;
      if (e.key === 'Escape') { e.preventDefault(); shut.current(); return; }
      if (e.key !== 'Tab') return;
      const f = [...el.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex="0"]')].filter(x => x.getClientRects().length > 0); if (!f.length) return;
      const at = document.activeElement; const first = f[0], last = f[f.length - 1];
      if (e.shiftKey ? at === first || !el.contains(at) || at === panel.current : at === last || !el.contains(at)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    };
    document.addEventListener('keydown', key);
    const flow = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'; panel.current?.focus({ preventScroll: true });
    return () => { document.removeEventListener('keydown', key); document.documentElement.style.overflow = flow; before?.focus?.({ preventScroll: true }); };
  }, [root, panel]);
}

/* A record opened over the page. It closes with its own buttons, with Esc, with a press outside it and with the phone's
   Back button, and it asks first when something typed in it has not been saved. The page behind does not scroll, the
   keyboard stays inside, and it goes back to where it was afterwards. What counts as not saved, and the step in the
   browser's history, are in guard.ts, shared with the dialogs. */
export default function Window({ label, onClose, testid, full = false, children }: { label: string; /** the whole screen, for something to look at closely; what is inside does its own scrolling */ full?: boolean; onClose: () => void; testid?: string; children: (close: () => void) => ReactNode }) {
  const root = useRef<HTMLDivElement>(null); const panel = useRef<HTMLDivElement>(null);
  const { input, press, dirty, ask } = useTouched(); const done = useRef(onClose); done.current = onClose;
  const close = useRef(() => { if (ask()) done.current(); }).current;
  useStep(ask, () => done.current(), dirty); useHeld(root, panel, close);
  useEffect(() => { const el = root.current!; el.addEventListener('input', input, true); el.addEventListener('click', press, true); return () => { el.removeEventListener('input', input, true); el.removeEventListener('click', press, true); }; }, [input, press]);
  return (
    <div ref={root} className="fixed inset-0 z-40 grid place-items-end bg-ink/40 sm:place-items-center" role="dialog" aria-modal="true" aria-label={label} onMouseDown={e => { if (e.target === e.currentTarget) { e.preventDefault(); close(); } }} data-testid={testid}>
      <div ref={panel} tabIndex={-1} className={full ? 'h-[100dvh] w-screen overflow-hidden bg-white outline-none sm:h-[96dvh] sm:w-[96vw] sm:rounded-2xl sm:shadow-card' : 'fx-win max-h-[92dvh] w-full max-w-3xl overflow-y-auto overscroll-contain rounded-t-2xl bg-white p-4 shadow-card outline-none sm:rounded-2xl sm:p-5 xl:max-w-5xl 2xl:max-w-6xl'}>{children(close)}</div>
    </div>
  );
}
