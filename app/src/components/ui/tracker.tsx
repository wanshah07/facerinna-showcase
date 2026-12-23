import { Check } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { two } from '@/lib/i18n';

/* Where a piece of work stands, step by step. Adapted from the pasted order-tracking card: the rail that
   fills to the current step, ticks on the steps behind it and a pulse on the current one. Only what is
   known is shown: the steps are the segment's own statuses and the dates are the record's own. */
export type TrackStep = { label: string; note?: string; when?: string; /** behind, but not all of it was done */ short?: boolean; /** where it ended early: not a step that was reached, so never ticked */ stop?: boolean };

const ROW = 44;
export function Tracker({ steps, current, stopped, className }: { steps: TrackStep[]; current: number; stopped?: string; className?: string }) {
  const last = steps.length - 1; const done = current >= last;
  return (
    <div className={cn('rounded-2xl border border-line bg-page/40 p-4', className)} data-testid="tracker">
      <div className="mb-1 flex items-center justify-between">
        <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-ink-mute">{two(['Tracking', 'Penjejakan'])}</p>
        {stopped && <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[0.6875rem] font-bold uppercase tracking-wide text-rose-800">{stopped}</span>}
      </div>
      <ol className="relative" aria-label={two(['Progress', 'Kemajuan'])}>
        <span aria-hidden className="absolute left-[9px] w-0.5 rounded-full bg-line" style={{ top: ROW / 2, height: last * ROW }} />
        <motion.span aria-hidden className="absolute left-[9px] w-0.5 origin-top rounded-full bg-emerald-500" style={{ top: ROW / 2 }} initial={{ height: 0 }} animate={{ height: Math.max(0, Math.min(current, last)) * ROW }} transition={{ type: 'spring', stiffness: 90, damping: 18 }} />
        {steps.map((s, i) => {
          const past = i < current || done; const now = i === current && !done;
          return (
            <li key={s.label} style={{ height: ROW }} aria-current={now ? 'step' : undefined} className="relative flex items-center gap-3">
              <span className="relative grid h-5 w-5 shrink-0 place-items-center">
                {now && !stopped && <motion.span className="absolute inset-0 rounded-full bg-brand/40" animate={{ scale: [1, 1.9], opacity: [0.7, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }} />}
                <span className={cn('relative grid h-5 w-5 place-items-center rounded-full border-2 transition-colors', past ? (s.stop ? 'border-slate-400 bg-white' : s.short ? 'border-amber-500 bg-white' : 'border-emerald-500 bg-emerald-500') : now ? 'border-brand bg-white' : 'border-line bg-white')}>
                  {past && s.short && <span className="text-[0.6875rem] font-bold leading-none text-amber-700">!</span>}
                  {past && s.stop && <span className="h-1.5 w-1.5 rounded-[2px] bg-slate-500" />}
                  {past && !s.short && !s.stop && <Check className="h-2.5 w-2.5 text-white" strokeWidth={3.5} />}
                  {now && <span className="h-1.5 w-1.5 rounded-full bg-brand" />}
                </span>
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn('truncate text-[0.8125rem] font-semibold leading-tight', past || now ? 'text-ink' : 'text-ink-mute')}>{s.label}</p>
                {s.note && (past || now) && <p className={'truncate text-[0.6875rem] leading-tight ' + (past && s.short ? 'font-semibold text-amber-800' : 'text-ink-mute')}>{s.note}</p>}
              </div>
              {s.when && <span className="shrink-0 text-right text-[0.6875rem] tabular-nums text-ink-soft">{s.when}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
