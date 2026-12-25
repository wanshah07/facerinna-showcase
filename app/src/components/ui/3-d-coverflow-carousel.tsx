import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

/* The pasted "3D coverflow carousel" (dg.singh252525): one card faces the reader, its neighbours stand turned away on either side, and the
   row walks on by itself. What was changed: the cards are given (the sample dishes are gone); the ground is the portal's own deep blue, in
   every theme; a card shows a pack on a light ground with its words under it, since a pack is not a photograph to write across; it is as
   wide as its box, so it fits a phone; it stops walking while it is pointed at, has the keyboard in it or somebody asked for less movement;
   the arrow keys move it only while it has the keyboard; and the side cards are real buttons. */
export interface CoverflowItem { key: string; tag?: string; title: string; line?: string; desc?: string; img: string; alt?: string; /** the language of a piece that is shown as the pack prints it, where that is not the page's own */ asIs?: { tag?: string; line?: string; desc?: string } }
export interface CoverflowWords { label: string; prev: string; next: string; go: (n: number, title: string) => string; cta?: string }

export function CoverFlowCarousel({ items, words, cta, delay = 5000, className, testid }: { items: CoverflowItem[]; words: CoverflowWords; /** where the button of the card in front leads */ cta?: (i: CoverflowItem) => ReactNode; delay?: number; className?: string; testid?: string }) {
  const [at, setAt] = useState(0), [held, setHeld] = useState(false), [w, setW] = useState(960); const still = Boolean(useReducedMotion()); const box = useRef<HTMLElement>(null), touch = useRef(0); const n = items.length;
  const next = useCallback(() => setAt(i => (i + 1) % n), [n]), prev = useCallback(() => setAt(i => (i - 1 + n) % n), [n]);
  useEffect(() => { const e = box.current; if (!e) return; const ro = new ResizeObserver(() => { if (e.clientWidth) setW(e.clientWidth); }); ro.observe(e); return () => ro.disconnect(); }, []);
  useEffect(() => { if (still || held || n < 2) return; const t = setInterval(() => { if (document.visibilityState !== 'hidden') next(); }, delay); return () => clearInterval(t); }, [still, held, n, delay, next]);
  useEffect(() => { if (at >= n) setAt(0); }, [at, n]);
  if (!n) return null;
  const key = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); } else if (e.key === 'ArrowRight') { e.preventDefault(); next(); } };
  /* how far a neighbour stands from the middle: less on a narrow screen, where only its edge shows */
  const card = Math.min(272, Math.max(208, w * 0.6)), step = Math.min(card * 0.86, w * 0.36), round = 'absolute top-1/2 z-40 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/25 bg-black/35 text-white backdrop-blur transition hover:bg-black/55';
  return (
    <section ref={box} role="group" aria-roledescription="carousel" aria-label={words.label} tabIndex={0} onKeyDown={key} data-testid={testid}
      onPointerEnter={e => { if (e.pointerType === 'mouse') setHeld(true); }} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setHeld(false); }}
      onTouchStart={e => { touch.current = e.touches[0].clientX; }} onTouchEnd={e => { const d = e.changedTouches[0].clientX - touch.current; if (Math.abs(d) > 45) (d < 0 ? next : prev)(); }}
      className={cn('fy-swirl relative w-full min-w-0 select-none overflow-hidden rounded-[1.25rem] px-4 pb-6 pt-7 shadow-card outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2', className)}>
      <p className="flex items-center justify-center gap-3 text-xs font-bold uppercase tracking-[0.28em] text-white/85"><span className="h-px w-9 bg-gradient-to-r from-transparent to-white/70" aria-hidden />{words.label}<span className="h-px w-9 bg-gradient-to-l from-transparent to-white/70" aria-hidden /></p>
      <div className="relative mt-5 flex h-[26.5rem] items-center justify-center" style={{ perspective: '1400px' }}>
        {items.map((it, i) => { const off = (i - at + n) % n, side = off === 0 ? 0 : off <= n / 2 ? off : off - n, far = Math.abs(side), front = side === 0, seen = far <= 2;
          const transform = front ? 'translateX(0) scale(1) rotateY(0deg)' : `translateX(${Math.sign(side) * (far === 1 ? step : step * 1.78)}px) scale(${far === 1 ? 0.84 : 0.68}) rotateY(${-Math.sign(side) * (far === 1 ? 24 : 38)}deg)`;
          const body = (<>
            <span className="relative block h-[56%] w-full bg-gradient-to-b from-white to-[#dcebf8]"><img src={it.img} alt={front ? it.alt ?? '' : ''} loading="lazy" draggable={false} className="absolute inset-x-0 bottom-0 top-3 mx-auto h-[calc(100%-0.75rem)] max-w-[70%] object-contain drop-shadow-[0_10px_16px_rgba(16,40,63,0.28)]" />
              {it.tag && <span lang={it.asIs?.tag} className="absolute right-3 top-3 rounded-full bg-[rgb(255_255_255/0.92)] px-2.5 py-1 text-[0.6875rem] font-bold text-[#1d4f7d]">{it.tag}</span>}</span>
            <span className={cn('flex h-[44%] w-full flex-col items-center justify-center gap-1 px-4 pb-3 pt-2 text-center transition-opacity duration-500', front ? 'opacity-100' : 'opacity-0')}>
              <span className="line-clamp-2 text-[1.0625rem] font-extrabold leading-tight tracking-tight text-white" data-name>{it.title}</span>
              {it.line && <span lang={it.asIs?.line} className="line-clamp-1 text-xs font-semibold uppercase tracking-wider text-white/85">{it.line}</span>}
              <span className="my-0.5 h-0.5 w-8 rounded bg-[rgb(255_255_255/0.7)]" aria-hidden />
              {it.desc && <span lang={it.asIs?.desc} className="line-clamp-2 text-[0.8125rem] leading-snug text-white/90">{it.desc}</span>}
              {front && cta && <span className="mt-1.5">{cta(it)}</span>}</span></>);
          const cls = 'absolute flex flex-col overflow-hidden rounded-[1.125rem] border border-white/15 text-left transition-all duration-700 ease-[cubic-bezier(0.25,1,0.5,1)] motion-reduce:transition-none';
          const style = { width: card, height: '25.5rem', transform, opacity: front ? 1 : far === 1 ? 0.7 : seen ? 0.4 : 0, zIndex: front ? 30 : far === 1 ? 20 : 10, background: 'color-mix(in srgb, var(--fy-2) 82%, #000)', boxShadow: front ? '0 24px 50px rgba(0,0,0,.5)' : '0 14px 30px rgba(0,0,0,.35)', visibility: seen ? 'visible' : 'hidden' } as const;
          return front ? <div key={it.key} className={cls} style={style} aria-live="polite" data-card={it.key} data-on="true">{body}</div>
            : <button key={it.key} type="button" tabIndex={seen ? 0 : -1} className={cn(cls, 'cursor-pointer')} style={style} onClick={() => setAt(i)} aria-label={words.go(i + 1, it.title)} data-card={it.key}>{body}</button>; })}
        {n > 1 && <><button type="button" onClick={prev} aria-label={words.prev} className={cn(round, 'left-1 sm:left-3')}><ChevronLeft className="h-5 w-5" aria-hidden /></button>
          <button type="button" onClick={next} aria-label={words.next} className={cn(round, 'right-1 sm:right-3')}><ChevronRight className="h-5 w-5" aria-hidden /></button></>}
      </div>
      {n > 1 && <div className="mt-1 flex flex-wrap items-center justify-center" aria-hidden>{items.map((it, i) => <button key={it.key} type="button" tabIndex={-1} onClick={() => setAt(i)} className="grid h-6 place-items-center px-1"><span className={cn('block h-2 rounded-full transition-all duration-300', i === at ? 'w-7 bg-[#fff]' : 'w-2 bg-white/30')} /></button>)}</div>}
    </section>
  );
}
/** The round-ended button of the card in front. */
export const CoverflowCta = ({ children }: { children: ReactNode }) => <span className="inline-flex min-h-[2.25rem] items-center gap-1.5 rounded-full bg-[#fff] px-4 text-xs font-extrabold uppercase tracking-wider text-[#10283f] transition group-hover:brightness-95">{children}<ArrowRight className="h-3.5 w-3.5" aria-hidden /></span>;
