import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'motion/react';
import { AlertToast, type ToastVariant } from '@/components/ui/alert-toast';
import { two, useLang, z } from './i18n';

/* What has just happened, said in a corner wherever the person is on the page: toast('success', 'Saved'). For things that are done
   or that pass by themselves. A message somebody has to act on stays where the work is, as before, and is not only a toast. */
export interface Said { id: number; variant: ToastVariant; title: string; description?: string; key?: string }
const EVENT = 'fx-toast'; let last = 0;
/** `key`: a newer message with the same key takes the place of the older one ("connection lost", then "connected again"). */
export function toast(variant: ToastVariant, title: string, description?: string, key?: string): void { window.dispatchEvent(new CustomEvent<Said>(EVENT, { detail: { id: ++last, variant, title, description, key } })); }
/** Something is in the record now; `what` names it. */
export const saidSaved = (what?: string): void => toast('success', two(['Saved', 'Disimpan']), what);
const STAYS: Record<ToastVariant, number> = { success: 4500, info: 5000, warning: 9000, error: 12000 };

function One({ t, close, onClose }: { t: Said; close: string; onClose: () => void }) {
  const [held, setHeld] = useState(false); const out = useRef(onClose); out.current = onClose;
  /* it waits while it is being read: under the mouse, or with the keyboard in it */
  useEffect(() => { if (held) return; const x = setTimeout(() => out.current(), STAYS[t.variant]); return () => clearTimeout(x); }, [held, t.id, t.variant]);
  return <li className="pointer-events-auto w-full max-w-sm" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}><AlertToast variant={t.variant} title={t.title} description={t.description} closeLabel={close} onClose={onClose} /></li>;
}
/** Once, for the whole portal. Under the bar at the top, on a phone too: the day's reminder and the buttons of a form are at the bottom. */
export function Toasts() {
  const { lang } = useLang(); const ms = lang === 'ms'; const [list, setList] = useState<Said[]>([]); const words = useRef<[string, string, string]>(['', '', '']);
  words.current = ms ? ['Tiada sambungan internet', 'Apa yang anda isi disimpan pada peranti ini sehingga sambungan kembali.', 'Bersambung semula'] : [z('No internet connection'), z('Forms you fill in are kept on this device until it is back.'), z('Connected again')];
  useEffect(() => {
    const say = (e: Event) => { const t = (e as CustomEvent<Said>).detail; setList(l => [...l.filter(x => !(t.key && x.key === t.key) && !(x.title === t.title && x.description === t.description)), t].slice(-3)); };
    const off = () => toast('warning', words.current[0], words.current[1], 'net'), on = () => toast('success', words.current[2], undefined, 'net');
    addEventListener(EVENT, say); addEventListener('offline', off); addEventListener('online', on); return () => { removeEventListener(EVENT, say); removeEventListener('offline', off); removeEventListener('online', on); };
  }, []);
  const bad = (t: Said) => t.variant === 'error' || t.variant === 'warning';
  return createPortal(<>
    <ol className="pointer-events-none fixed inset-x-3 top-[calc(4.5rem+env(safe-area-inset-top))] z-[95] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-5 sm:w-[24rem] sm:items-end print:hidden" data-testid="toasts" aria-label={ms ? 'Makluman' : z('Messages')}>
      <AnimatePresence>{list.map(t => <One key={t.id} t={t} close={ms ? 'Tutup' : z('Close')} onClose={() => setList(l => l.filter(x => x.id !== t.id))} />)}</AnimatePresence></ol>
    {/* always on the page, so that a screen reader is already listening when something is said (aria-live, not role="alert": an empty alert on every page would look like a message) */}
    <p className="sr-only" aria-live="polite">{list.filter(t => !bad(t)).map(t => `${t.title}. ${t.description ?? ''}`).join(' ')}</p><p className="sr-only" aria-live="assertive">{list.filter(bad).map(t => `${t.title}. ${t.description ?? ''}`).join(' ')}</p></>, document.body);
}
