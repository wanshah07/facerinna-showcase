import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

/* The pasted product tour: the page goes dim, one part of it stays lit, and a small card says what it is for. Changed from the
   original: a step whose target is not on this screen is left out (a phone has no sidebar), Enter presses the button that has the
   keyboard instead of always going on, and the keyboard goes back to where it was when the tour ends. */
export type TourPlacement = 'top' | 'bottom' | 'left' | 'right' | 'auto' | 'center';
export interface TourStep { /** the first of these that can be seen; none: the card stands in the middle */ target?: string; title: string; content: ReactNode; placement?: TourPlacement; padding?: number }
export interface TourWords { close: string; back: string; next: string; done: string; step: (n: number, of: number) => string }
type Rect = { top: number; left: number; width: number; height: number };
const SPRING = { type: 'spring' as const, stiffness: 320, damping: 32, mass: 0.7 };

const seen = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
export const tourTarget = (sel: string): HTMLElement | null => ([...document.querySelectorAll<HTMLElement>(sel)].find(seen) ?? null);

export function Tour({ steps: all, words, onClose }: { steps: TourStep[]; words: TourWords; /** true when it was gone through to the end */ onClose: (finished: boolean) => void }) {
  const still = Boolean(useReducedMotion()); const [steps] = useState(() => all.filter(s => !s.target || tourTarget(s.target)));
  const [index, setIndex] = useState(0); const card = useRef<HTMLDivElement>(null); const [rect, setRect] = useState<Rect | null>(null); const [size, setSize] = useState({ w: 320, h: 190 }); const [vp, setVp] = useState({ w: innerWidth, h: innerHeight });
  const step = steps[index], last = index === steps.length - 1, pad = step?.padding ?? 8;
  const before = useRef(document.activeElement as HTMLElement | null); useEffect(() => { const b = before.current; return () => { if (b?.isConnected) b.focus({ preventScroll: true }); }; }, []);
  const next = useCallback(() => (last ? onClose(true) : setIndex(i => i + 1)), [last, onClose]); const back = useCallback(() => setIndex(i => Math.max(0, i - 1)), []);

  useEffect(() => {
    const find = () => (step?.target ? tourTarget(step.target) : null);
    const measure = () => { setVp({ w: innerWidth, h: innerHeight }); const e = find(); if (!e) { setRect(null); return; } const r = e.getBoundingClientRect(); setRect({ top: r.top, left: r.left, width: r.width, height: r.height }); };
    find()?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'nearest', inline: 'nearest' }); measure();
    const t = setTimeout(measure, still ? 0 : 320); addEventListener('scroll', measure, true); addEventListener('resize', measure);
    return () => { clearTimeout(t); removeEventListener('scroll', measure, true); removeEventListener('resize', measure); };
  }, [step, still]);
  useLayoutEffect(() => { if (card.current) setSize({ w: card.current.offsetWidth, h: card.current.offsetHeight }); }, [index, rect]);
  useEffect(() => { const t = setTimeout(() => card.current?.querySelector<HTMLElement>('[data-tour-primary]')?.focus({ preventScroll: true }), 40); return () => clearTimeout(t); }, [index]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(false); } else if (e.key === 'ArrowRight') { e.preventDefault(); next(); } else if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
      else if (e.key === 'Tab') { const f = card.current?.querySelectorAll<HTMLElement>('button'); if (!f?.length) return; const a = f[0], z = f[f.length - 1], at = document.activeElement;
        if (!card.current?.contains(at)) { e.preventDefault(); a.focus(); } else if (e.shiftKey && at === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && at === z) { e.preventDefault(); a.focus(); } }
    };
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true);
  }, [next, back, onClose]);
  if (!step) return null;

  const gap = 14; let place: TourPlacement = rect ? step.placement ?? 'auto' : 'center';
  if (rect && (place === 'auto' || (place === 'right' && rect.left + rect.width + gap + pad + size.w > vp.w - 12))) place = rect.top + rect.height + gap + pad + size.h < vp.h - 12 ? 'bottom' : rect.top - gap - pad - size.h > 12 ? 'top' : rect.left + rect.width + gap + pad + size.w < vp.w - 12 ? 'right' : rect.left - gap - pad - size.w > 12 ? 'left' : 'bottom';
  let left = vp.w / 2 - size.w / 2, top = vp.h / 2 - size.h / 2;
  if (rect) { const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    if (place === 'bottom') { left = cx - size.w / 2; top = rect.top + rect.height + gap + pad; } else if (place === 'top') { left = cx - size.w / 2; top = rect.top - gap - pad - size.h; }
    else if (place === 'right') { left = rect.left + rect.width + gap + pad; top = cy - size.h / 2; } else if (place === 'left') { left = rect.left - gap - pad - size.w; top = cy - size.h / 2; } }
  left = Math.min(Math.max(12, left), Math.max(12, vp.w - 12 - size.w)); top = Math.min(Math.max(12, top), Math.max(12, vp.h - 12 - size.h));

  return createPortal(
    <motion.div className="fixed inset-0 z-[100]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: still ? 0 : 0.2 }} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text" data-testid="tour" data-step={index + 1}>
      <div className="absolute inset-0" />
      {rect ? <motion.div className="pointer-events-none absolute rounded-xl" initial={false} animate={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} transition={still ? { duration: 0 } : SPRING} style={{ boxShadow: '0 0 0 9999px rgba(10,18,30,.58)', outline: '2px solid rgba(255,255,255,.9)', outlineOffset: 2 }} data-testid="tour-spot" />
        : <div className="pointer-events-none absolute inset-0" style={{ background: 'rgba(10,18,30,.58)' }} />}
      <motion.div ref={card} className="absolute w-[20rem] max-w-[calc(100vw-24px)] rounded-2xl border border-line bg-white p-4 text-ink shadow-2xl" initial={false} animate={{ left, top }} transition={still ? { duration: 0 } : SPRING}>
        <div className="flex items-start justify-between gap-2"><h2 id="tour-title" className="min-w-0 break-words pt-1 font-display text-lg font-semibold leading-snug">{step.title}</h2>
          <button type="button" onClick={() => onClose(false)} aria-label={words.close} className="-mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-ink-soft hover:bg-page hover:text-ink"><X className="h-4 w-4" aria-hidden /></button></div>
        <div id="tour-text" className="mt-1 break-words text-sm leading-relaxed text-ink-soft">{step.content}</div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5"><span className="sr-only">{words.step(index + 1, steps.length)}</span>{steps.map((_, i) => <span key={i} aria-hidden className={`h-1.5 rounded-full transition-all duration-300 ${i === index ? 'w-4 bg-brand-deep' : 'w-1.5 bg-line'}`} />)}</span>
          <span className="flex items-center gap-1.5">{index > 0 && <button type="button" onClick={back} className="btn-ghost min-h-[2.75rem] !px-3 !py-1.5 text-sm"><ArrowLeft className="h-3.5 w-3.5" aria-hidden />{words.back}</button>}
            <button type="button" data-tour-primary onClick={next} className="btn min-h-[2.75rem] !px-4 !py-1.5 text-sm">{last ? words.done : words.next}{!last && <ArrowRight className="h-3.5 w-3.5" aria-hidden />}</button></span>
        </div>
      </motion.div>
    </motion.div>, document.body);
}
