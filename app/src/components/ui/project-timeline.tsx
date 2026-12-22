import * as React from 'react';
import { motion } from 'motion/react';
import { CalendarDays, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { curLang, dateLocale, pick, two } from '@/lib/i18n';

/* A timeline of work across weeks: one bar per item from its start to its due date, filled to its progress,
   with a Today line and a Weeks / Months scale. Adapted from the pasted ProjectTimeline (PrequelUI Animate,
   MIT) to the portal's colours; a bar is a button, and pressing it hands the item back (the portal opens it). */

export type TimelineAccent = 'sky' | 'violet' | 'amber' | 'emerald' | 'rose' | 'slate';
export type TimelineItem = { id: string; title: string; start: string; end: string; progress: number; accent?: TimelineAccent; status?: string; owner?: React.ReactNode; undated?: boolean };

const ACCENTS: Record<TimelineAccent, { bar: string; fill: string; dot: string }> = {
  sky: { bar: 'border-sky-500/30 bg-sky-500/10', fill: 'bg-sky-500/45', dot: 'bg-sky-500' },
  violet: { bar: 'border-violet-500/30 bg-violet-500/10', fill: 'bg-violet-500/45', dot: 'bg-violet-500' },
  amber: { bar: 'border-amber-500/30 bg-amber-500/10', fill: 'bg-amber-500/45', dot: 'bg-amber-500' },
  emerald: { bar: 'border-emerald-500/30 bg-emerald-500/10', fill: 'bg-emerald-500/45', dot: 'bg-emerald-500' },
  rose: { bar: 'border-rose-500/30 bg-rose-500/10', fill: 'bg-rose-500/45', dot: 'bg-rose-500' },
  slate: { bar: 'border-slate-400/40 bg-slate-400/10', fill: 'bg-slate-400/45', dot: 'bg-slate-400' },
};
const DAY = 86400000, WEEK = 7 * DAY;
const at = (s: string) => new Date(s + 'T00:00:00').getTime();
const monday = (t: number) => { const d = new Date(t); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); d.setHours(0, 0, 0, 0); return d.getTime(); };

export function ProjectTimeline({ items, title, description, today, onSelect, className }: { items: TimelineItem[]; title?: string; description?: string; today: string; onSelect?: (id: string) => void; className?: string }) {
  const [zoom, setZoom] = React.useState<'weeks' | 'months'>('weeks');
  const { base, span } = React.useMemo(() => {
    const starts = items.map(i => at(i.start)), ends = items.map(i => at(i.end));
    const lo = monday(Math.min(at(today), ...starts)), hi = Math.max(at(today), ...ends);
    return { base: lo, span: Math.max(6, Math.min(78, Math.ceil((hi - lo) / WEEK) + 1)) };
  }, [items, today]);
  const loc = curLang() === 'en' ? 'en-GB' : dateLocale();
  const fmtDay = React.useMemo(() => new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short' }), [loc]);
  const fmtMonth = React.useMemo(() => new Intl.DateTimeFormat(loc, { month: 'short', year: '2-digit' }), [loc]);
  const cells = Array.from({ length: span }, (_, i) => { const d = new Date(base + i * WEEK), p = i ? new Date(base + (i - 1) * WEEK) : null; return { i, day: fmtDay.format(d), month: fmtMonth.format(d), first: !p || p.getMonth() !== d.getMonth() }; });
  const overall = items.length ? Math.round(items.reduce((n, i) => n + i.progress, 0) / items.length) : 0;
  const todayAt = (at(today) - base) / WEEK;
  const grid = { gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))` };
  return (
    <div className={cn('card flex w-full flex-col gap-4 p-4 sm:p-5', className)} data-testid="project-timeline">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><h3 className="flex items-center gap-2 text-lg font-semibold"><span className="grid h-6 w-6 place-items-center rounded-md bg-brand-soft text-brand-deep"><CalendarDays className="h-3.5 w-3.5" aria-hidden /></span>{title ?? two(['Timeline', 'Garis masa'])}</h3>
          {description && <p className="text-sm text-ink-soft">{description}</p>}</div>
        <div className="flex items-center gap-3">
          <span className="hidden flex-col items-end sm:flex"><span className="flex items-center gap-1 text-sm font-semibold tabular-nums"><TrendingUp className="h-3.5 w-3.5 text-emerald-500" aria-hidden />{overall}%</span><span className="text-[0.625rem] uppercase tracking-wide text-ink-mute">{two(['Overall progress', 'Kemajuan keseluruhan'])}</span></span>
          <div role="radiogroup" aria-label={two(['Timeline scale', 'Skala garis masa'])} className="inline-flex rounded-lg bg-page p-0.5">
            {([['weeks', ['Weeks', 'Minggu']], ['months', ['Months', 'Bulan']]] as const).map(([z, name]) => (
              <button key={z} type="button" role="radio" aria-checked={zoom === z} onClick={() => setZoom(z)} className={cn('relative rounded-md px-2.5 py-1 text-xs font-semibold capitalize', zoom === z ? 'text-ink' : 'text-ink-mute hover:text-ink')}>
                {zoom === z && <motion.span layoutId="fx-tl-zoom" className="absolute inset-0 rounded-md bg-white shadow-sm" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}<span className="relative z-10">{two(name)}</span>
              </button>))}
          </div>
        </div>
      </div>
      {items.length === 0 ? <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-ink-mute">{two(['Nothing to show on a timeline yet.', 'Belum ada apa-apa untuk ditunjukkan pada garis masa.'])}</p> : (
        <div className="overflow-x-auto rounded-xl border border-line">
          <div style={{ minWidth: 170 + span * (zoom === 'weeks' ? 56 : 30) }} className="flex">
            <div className="w-[10.625rem] shrink-0 border-r border-line bg-page/40">
              <div className="flex h-10 items-center border-b border-line px-3 text-[0.625rem] font-semibold uppercase tracking-wide text-ink-mute">{two(['Work', 'Kerja'])}</div>
              {items.map(it => (
                <div key={it.id} className="flex h-14 flex-col justify-center gap-0.5 border-b border-line/60 px-3 last:border-0">
                  <span className="flex items-center gap-1.5"><span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', ACCENTS[it.accent ?? 'sky'].dot)} aria-hidden /><span className="truncate text-xs font-semibold">{it.title}</span></span>
                  <span className="flex items-center gap-1 text-[0.625rem] text-ink-mute">{it.owner}{it.status && <span className="truncate">{it.status}</span>}</span>
                </div>))}
            </div>
            <div className="relative flex-1">
              <div className="grid h-10 border-b border-line bg-page/40" style={grid}>
                {cells.map(c => <div key={c.i} className="flex items-end overflow-hidden border-l border-line/50 px-1 pb-1 text-[0.625rem] text-ink-mute first:border-l-0"><span className="truncate">{zoom === 'weeks' ? c.day : c.first ? c.month : ''}</span></div>)}
              </div>
              <div className="relative">
                <div className="pointer-events-none absolute inset-0 grid" style={grid} aria-hidden>{cells.map(c => <div key={c.i} className="border-l border-line/40 first:border-l-0" />)}</div>
                {items.map(it => {
                  const a = ACCENTS[it.accent ?? 'sky'];
                  const s = Math.max(0, (at(it.start) - base) / WEEK), e = Math.min(span, Math.max(s + 0.4, (at(it.end) + DAY - base) / WEEK));
                  return (
                    <div key={it.id} className="relative flex h-14 items-center border-b border-line/60 last:border-0">
                      <button type="button" onClick={() => onSelect?.(it.id)} data-bar={it.title}
                        aria-label={`${it.title}, ${pick(`${fmtDay.format(at(it.start))} to ${fmtDay.format(at(it.end))}`, `${fmtDay.format(at(it.start))} hingga ${fmtDay.format(at(it.end))}`, `${fmtDay.format(at(it.start))} 至 ${fmtDay.format(at(it.end))}`)}${it.undated ? ` ${two(['(no due date set)', '(tiada tarikh akhir)'])}` : ''}, ${two([`${it.progress}% along`, `${it.progress}% siap`])}`}
                        style={{ left: `calc(${(s / span) * 100}% + 2px)`, width: `calc(${((e - s) / span) * 100}% - 4px)`, minWidth: 40 }}
                        className={cn('absolute inset-y-2.5 flex items-center overflow-hidden rounded-md border text-left transition-shadow hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand', a.bar, it.undated && 'border-dashed')}>
                        <motion.span className={cn('absolute inset-y-0 left-0', a.fill)} initial={{ width: 0 }} animate={{ width: `${it.progress}%` }} transition={{ type: 'spring', stiffness: 140, damping: 24 }} aria-hidden />
                        <span className="relative z-10 truncate px-1.5 text-[0.625rem] font-semibold text-ink">{it.title}</span>
                      </button>
                    </div>);
                })}
                {todayAt >= 0 && todayAt <= span && (
                  <div className="pointer-events-none absolute bottom-0 top-0 z-20" style={{ left: `${(todayAt / span) * 100}%` }} aria-hidden>
                    <div className="relative h-full w-px bg-rose-500/70"><span className="absolute left-1/2 top-1 -translate-x-1/2 whitespace-nowrap rounded-full bg-rose-500 px-1.5 py-px text-[0.5625rem] font-semibold text-white">{two(['Today', 'Hari ini'])}</span></div>
                  </div>)}
              </div>
            </div>
          </div>
        </div>)}
    </div>
  );
}
