import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Kpi } from './dash';

/* The pasted "Fernly" project dashboard (codeandchill), taken apart into the pieces Home is laid out with: figures with a round arrow, the
   first of them on a deep ground; pill bars, hatched for what is still to come; a half ring; rows with a mark; a dark card with one button.
   What was changed: every piece is given its figures (the sample people, projects, timer and meetings are gone, and so are its own menu, top
   bar and settings, which the portal has); the colours are the person's theme, light and dark; a bar is pressed and opens, showing what is
   in it; and a number is written at once, never counted up, so that nobody reads a figure that is on its way. */
const OUT = [0.22, 1, 0.36, 1] as const;
export const fyCard = 'relative min-w-0 rounded-[1.25rem] border border-line bg-white p-4 shadow-card sm:p-5';
const round = 'grid h-9 w-9 shrink-0 place-items-center rounded-full transition-transform duration-300 group-hover:rotate-45 motion-reduce:transition-none';

/** The figures, side by side: two on a phone, four on a desk. The first stands on the deep ground. */
export function StatCards({ items, testid }: { items: Kpi[]; testid?: string }) {
  const still = useReducedMotion();
  return (
    <dl className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" data-testid={testid}>
      {items.map((k, i) => { const hero = i === 0; return (
        <motion.div key={k.key} initial={still ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: OUT, delay: i * 0.05 }} data-kpi={k.key}
          className={cn('group relative flex min-h-[8.25rem] min-w-0 flex-col rounded-[1.25rem] p-4 transition-shadow sm:p-5', hero ? 'fy-hero' : 'border border-line bg-white shadow-card', k.to && 'hover:shadow-lg')}>
          <dt className="flex min-w-0 items-start justify-between gap-2 text-sm font-semibold leading-snug sm:text-base">
            {k.to ? <Link to={k.to} className="min-w-0 break-words rounded after:absolute after:inset-0 after:rounded-[1.25rem]">{k.label}</Link> : <span className="min-w-0 break-words">{k.label}</span>}
            {k.to && <span className={cn(round, hero ? 'fy-hero-disc' : 'border-[1.5px] border-ink/70')} aria-hidden><ArrowUpRight className="h-[1.125rem] w-[1.125rem]" /></span>}</dt>
          <dd className={cn('mt-auto pt-2 text-4xl font-semibold leading-none tracking-tight tabular-nums sm:text-5xl', !hero && (k.tone === 'red' ? 'text-rose-700' : k.tone === 'amber' ? 'text-amber-800' : 'text-ink'))} data-value>{k.value}</dd>
          {k.note && <dd className={cn('mt-1.5 text-xs sm:text-sm', hero ? 'opacity-90' : 'text-ink-soft')}>{k.note}</dd>}
        </motion.div>); })}
    </dl>);
}

export function FyCard({ title, side, children, className, testid }: { title: ReactNode; side?: ReactNode; children: ReactNode; className?: string; testid?: string }) {
  return <section className={cn(fyCard, 'flex flex-col', className)} data-testid={testid}><header className="mb-4 flex min-h-[2.25rem] flex-wrap items-center justify-between gap-x-3 gap-y-1"><h3 className="min-w-0 break-words text-lg font-semibold tracking-tight">{title}</h3>{side}</header>{children}</section>;
}
/** The small round-ended link at the head of a card. */
export const FyChip = ({ to, icon: Icon, children }: { to: string; icon?: LucideIcon; children: ReactNode }) => <Link to={to} className="inline-flex min-h-[2.75rem] items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] border-brand-deep px-3.5 text-sm font-semibold text-brand-deep transition hover:bg-brand-soft lg:min-h-[2.25rem]">{Icon && <Icon className="h-4 w-4" aria-hidden />}{children}</Link>;

export interface PillBar { key: string; /** under the bar */ short: string; /** said in full */ label: string; /** done, drawn solid */ solid: number; /** still to come, drawn hatched */ hatched: number; items: { id: string; label: string; note?: ReactNode; to: string; late?: boolean }[]; now?: boolean }
/** A bar for each day or month. Resting the pointer on one opens it, and it closes when the pointer leaves: it grows wide and what is in it
    is listed underneath. Pressing one keeps it open (a finger has no other way); pressing it again closes it. */
export function PillBars({ bars, says, more, none, testid }: { bars: PillBar[]; says: (b: PillBar) => string; more: (n: number) => string; none: string; testid?: string }) {
  const [pin, setPin] = useState<string | null>(null), [over, setOver] = useState<string | null>(null); const on = pin ?? over; const wait = useRef<ReturnType<typeof setTimeout>>(); useEffect(() => () => clearTimeout(wait.current), []); const id = useId(), still = useReducedMotion(); const top = Math.max(1, ...bars.map(b => b.solid + b.hatched)); const open = bars.find(b => b.key === on);
  return (
    <div className="flex flex-1 flex-col" data-testid={testid} onPointerLeave={() => { clearTimeout(wait.current); setOver(null); }}>
      <ol className="flex min-h-[11rem] flex-1 items-stretch gap-1.5 sm:gap-2.5">{bars.map((b, i) => { const n = b.solid + b.hatched, mine = on === b.key; return (
        <li key={b.key} className="flex min-w-0 basis-0 transition-[flex-grow] duration-500 ease-out motion-reduce:transition-none" style={{ flexGrow: mine ? 2.4 : 1 }}>
          <button type="button" aria-expanded={mine} aria-controls={mine ? id : undefined} aria-label={says(b)} onClick={() => { clearTimeout(wait.current); setOver(null); setPin(mine ? null : b.key); }} onPointerEnter={e => { if (e.pointerType !== 'mouse') return; clearTimeout(wait.current); wait.current = setTimeout(() => setOver(b.key), 120); }} data-bar={b.key} data-n={n} className="group flex w-full min-w-0 flex-col items-center gap-1.5 rounded-2xl">
            <span className="flex w-full flex-1 flex-col justify-end" aria-hidden>
              <span className={cn('mb-1 text-center text-sm font-semibold tabular-nums', n ? 'text-ink' : 'text-ink-mute')}>{n}</span>
              <motion.span initial={still ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.7, ease: OUT, delay: 0.1 + i * 0.05 }} style={{ height: `${n ? 22 + n / top * 60 : 8}%` }}
                className={cn('flex w-full origin-bottom flex-col justify-end overflow-hidden rounded-[1.5rem] transition group-hover:brightness-105', mine && 'ring-2 ring-brand-deep ring-offset-2 ring-offset-white')}>
                <span className="fy-hatch block w-full flex-1" />{b.solid > 0 && <span className="fy-solid block w-full" style={{ height: `${b.solid / n * 100}%` }} />}</motion.span></span>
            <span className={cn('w-full truncate text-center text-sm', b.now || mine ? 'font-bold text-brand-deep' : 'text-ink-soft')} aria-hidden>{b.short}</span>
          </button></li>); })}</ol>
      <AnimatePresence initial={false}>{open && <motion.div key="open" id={id} initial={still ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={still ? undefined : { height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: OUT }} className="overflow-hidden" data-testid="bar-open">
        <div className="mt-4 rounded-2xl bg-page p-3" aria-live="polite"><p className="text-sm font-semibold">{open.label}</p>
          {open.items.length === 0 ? <p className="mt-1 text-sm text-ink-soft">{none}</p> : <ul className="mt-1 grid">{open.items.slice(0, 6).map(x => <li key={x.id} className="min-w-0"><Link to={x.to} className="flex min-h-[2.75rem] items-center justify-between gap-3 rounded-lg px-1 text-sm hover:text-brand-deep"><span className="min-w-0 break-words font-medium">{x.label}</span>{x.note && <span className={cn('shrink-0 text-xs', x.late ? 'font-semibold text-rose-700' : 'text-ink-soft')}>{x.note}</span>}</Link></li>)}</ul>}
          {open.items.length > 6 && <p className="px-1 text-xs text-ink-soft">{more(open.items.length - 6)}</p>}</div></motion.div>}</AnimatePresence>
    </div>);
}

/** Half a ring: how much of the whole is done. `fill`: solid, deep or hatched. */
export function HalfRing({ parts, value, under, says }: { parts: { label: string; n: number; fill: 'solid' | 'deep' | 'hatch' }[]; value: string; under: string; says: string }) {
  const id = `h${useId().replace(/[^a-zA-Z0-9]/g, '')}`, still = useReducedMotion(); const all = parts.reduce((a, p) => a + p.n, 0); let at = 0; const D = 'M32 120a98 98 0 0 1 196 0';
  const segs = parts.map(p => { const len = all ? p.n / all * 100 : 0, off = at; at += len; return { ...p, len, off }; });
  return (
    <div className="flex flex-1 flex-col justify-center">
      <div className="relative mx-auto w-full max-w-[18rem]" role="img" aria-label={says}>
        <svg viewBox="0 0 260 146" className="block h-auto w-full" aria-hidden>
          <defs><pattern id={id} patternUnits="userSpaceOnUse" width="8" height="8"><rect width="8" height="8" fill="rgb(var(--surface))" /><path d="M-2 2l4-4M0 8l8-8M6 10l4-4" stroke="rgb(var(--ink-mute))" strokeWidth="2" /></pattern></defs>
          <path d={D} pathLength={100} fill="none" strokeWidth={40} stroke="rgb(var(--page))" />
          {segs.filter(s => s.len > 0).map((s, i) => <motion.path key={s.label} d={D} pathLength={100} fill="none" strokeWidth={40} stroke={s.fill === 'hatch' ? `url(#${id})` : s.fill === 'deep' ? 'var(--fy-3)' : 'var(--fy-1)'} strokeDashoffset={-s.off} initial={still ? false : { strokeDasharray: '0 100' }} animate={{ strokeDasharray: `${s.len} 100` }} transition={{ duration: 0.9, ease: OUT, delay: 0.1 + i * 0.1 }} />)}
        </svg>
        <p className="absolute inset-x-0 bottom-0 text-center"><span className="block text-4xl font-semibold leading-none tracking-tight tabular-nums" data-ring>{value}</span><span className="mt-1 block text-sm text-ink-soft">{under}</span></p>
      </div>
      <ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm text-ink-soft">{parts.map(p => <li key={p.label} className="inline-flex items-center gap-2"><span className={cn('h-4 w-4 rounded-full', p.fill === 'hatch' ? 'fy-hatch' : p.fill === 'deep' ? 'fy-deep' : 'fy-solid')} aria-hidden />{p.label} <b className="tabular-nums text-ink">{p.n}</b></li>)}</ul>
    </div>);
}

/** The dark card with a figure and one button. */
export function SwirlCard({ title, value, note, to, go, testid, className }: { title: string; value: ReactNode; note: string; to: string; go: string; testid?: string; className?: string }) {
  return <section className={cn('fy-swirl relative flex min-h-[12.5rem] min-w-0 flex-col rounded-[1.25rem] p-5 shadow-card', className)} data-testid={testid}><h3 className="text-lg font-semibold tracking-tight">{title}</h3>
    <p className="mt-auto pt-3 text-5xl font-semibold leading-none tracking-tight tabular-nums">{value}</p><p className="mt-2 text-sm opacity-90">{note}</p>
    <Link to={to} className="fy-hero-disc mt-4 inline-flex min-h-[2.75rem] items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition hover:brightness-95">{go}<ArrowUpRight className="h-4 w-4" aria-hidden /></Link></section>;
}
const TINT: Record<number, string> = { 0: 'bg-brand-soft text-brand-deep', 1: 'bg-emerald-50 text-emerald-700', 2: 'bg-amber-50 text-amber-800', 3: 'bg-violet-50 text-violet-700' };
/** A mark before the name of a row, one of four tints. */
export const RowMark = ({ i, icon: Icon }: { i: number; icon: LucideIcon }) => <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl', TINT[i % 4])} aria-hidden><Icon className="h-[1.125rem] w-[1.125rem]" /></span>;

/** A way to a page: a mark, its name, a line about it, and the round arrow. `hero`: on the deep ground. */
export function FyTile({ to, icon, title, note, hero }: { to: string; icon: ReactNode; title: string; note: string; hero?: boolean }) {
  return (
    <Link to={to} className={cn('group flex min-w-0 items-start gap-3 rounded-[1.25rem] p-4 transition hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 sm:p-5', hero ? 'fy-hero' : 'border border-line bg-white shadow-card hover:border-brand')}>
      <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl', hero ? 'bg-white/20' : 'bg-brand-soft text-brand-deep')}>{icon}</span>
      <span className="min-w-0 flex-1"><span className="block break-words font-semibold">{title}</span><span className={cn('block break-words text-sm', hero ? 'opacity-90' : 'text-ink-soft')}>{note}</span></span>
      <span className={cn(round, 'sm:hidden min-[1500px]:grid', hero ? 'fy-hero-disc' : 'border-[1.5px] border-line text-ink-soft group-hover:text-brand-deep')} aria-hidden><ArrowUpRight className="h-[1.125rem] w-[1.125rem]" /></span>
    </Link>);
}
