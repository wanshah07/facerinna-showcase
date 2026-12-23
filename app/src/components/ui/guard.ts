import { useCallback, useEffect, useRef } from 'react';
import { two } from '../../lib/i18n';
import { leavingNow } from '../../lib/leaving';

/* What a Window and a Dialog over the page have in common: asking before something typed in it is lost, and being one step in
   the browser's history, so that the phone's Back closes it instead of leaving the page. */

type Ev = { target: EventTarget | null };
/** What was touched in it since it opened and is still there. A form that was saved is taken away by its own code, and its
    fields with it. A control that only changes what is shown, or saves by itself, carries data-nosave. */
export function useTouched() {
  const seen = useRef(new Set<Element>());
  const input = useCallback((e: Ev) => { const t = e.target as Element; if (!t.closest('[data-nosave]') && !(t instanceof HTMLInputElement && t.type === 'search')) seen.current.add(t.closest('[role=radio],[role=checkbox]') ?? t); }, []);
  const press = useCallback((e: Ev) => { const t = (e.target as Element).closest('[role=radio],[role=checkbox]'); if (t && !t.closest('[data-nosave]')) seen.current.add(t); }, []);
  const dirty = useCallback(() => { for (const e of seen.current) if (!e.isConnected) seen.current.delete(e); return seen.current.size > 0; }, []);
  /** true: it may close */
  const ask = useCallback(() => !dirty() || confirm(two(['There are changes in this record that are not saved. Close it without saving?', 'Ada perubahan yang belum disimpan dalam rekod ini. Tutup tanpa menyimpan?'])), [dirty]);
  return { input, press, dirty, ask };
}

let count = 0; const live = new Set<string>();
const at = () => (history.state as { fxWindow?: string } | null)?.fxWindow;
export function useStep(ask: () => boolean, close: () => void, dirty: () => boolean) {
  const now = useRef({ ask, close, dirty }); now.current = { ask, close, dirty };
  useEffect(() => {
    const tag = `w${++count}`; live.add(tag); let on = true;
    /* a window that opens as another closes (a record, then its form) takes over that one's step instead of adding to it */
    const mark = () => { const s = { ...(history.state as object | null), fxWindow: tag }, was = at(); if (was && !live.has(was)) history.replaceState(s, ''); else history.pushState(s, ''); };
    const back = () => { if (at() === tag) return; if (!now.current.ask()) { mark(); return; } now.current.close(); setTimeout(() => { if (on) mark(); }, 0); /* it would not close just now */ };
    const leave = (e: BeforeUnloadEvent) => { if (now.current.dirty() && !leavingNow()) e.preventDefault(); };
    mark(); addEventListener('popstate', back); addEventListener('beforeunload', leave);
    /* Closed by its button, or by the page after a save: its step goes too, or the next Back would do nothing. Looked at a moment
       later, because a page that is itself going (a link in the window, logging out) has put its own address there by then. */
    return () => { on = false; live.delete(tag); removeEventListener('popstate', back); removeEventListener('beforeunload', leave); setTimeout(() => { if (at() === tag) history.back(); }, 0); };
  }, []);
}
