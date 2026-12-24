import { useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

/* The pasted flux loader: a bar with a sheen, and words above it that change as it fills. Here it only ever follows a real count
   (`value`): photographs sent, pictures of a report that have arrived. The part that ran by itself, showing progress that was not
   there, is left out; where nothing can be counted the portal keeps its small spinner. Colours follow the person's theme. */
export interface FluxPhase { at: number; label: string }
export interface ProgressiveFluxLoaderProps { value: number; phases: FluxPhase[]; label: string; showLabel?: boolean; className?: string; barClassName?: string; textClassName?: string }
const FROM = 'var(--flux-from, rgb(var(--brand)))', TO = 'var(--flux-to, color-mix(in oklab, rgb(var(--brand)) 45%, white))', MID = `color-mix(in oklab, ${FROM}, ${TO})`;
const FILL = `linear-gradient(90deg, ${FROM} 0%, ${MID} 35%, ${TO} 55%, ${MID} 78%, ${FROM} 100%)`;
const GLOW = `0 0 14px color-mix(in oklab, ${FROM} 45%, transparent), inset 0 1.5px 0 rgba(255,255,255,.45), inset 0 -2px 3px rgba(0,30,80,.25)`;

function FluxLabel({ label, still, className }: { label: string; still: boolean; className?: string }) {
  const base = cn('absolute inset-0 flex items-center justify-center text-center font-display text-xl font-semibold text-ink-soft sm:text-2xl', className);
  if (still) return <div aria-hidden className={base}>{label}</div>;
  return (
    <AnimatePresence mode="wait">
      <motion.div key={label} aria-hidden className={base} style={{ transformStyle: 'preserve-3d' }} initial={{ opacity: 0, z: -300, scale: 0.7, filter: 'blur(10px)' }} animate={{ opacity: 1, z: 0, scale: 1, filter: 'blur(0px)' }}
        exit={{ opacity: 0, z: 160, scale: 1.2, filter: 'blur(8px)', transition: { duration: 0.25 } }} transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}>{label}</motion.div>
    </AnimatePresence>
  );
}
export function ProgressiveFluxLoader({ value, phases, label: name, showLabel = true, className, barClassName, textClassName }: ProgressiveFluxLoaderProps) {
  const still = Boolean(useReducedMotion()), now = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  const sorted = useMemo(() => [...phases].sort((a, b) => a.at - b.at), [phases]); const label = sorted.reduce((l, p) => (now >= p.at ? p.label : l), sorted[0]?.label ?? '');
  return (
    <div className={cn('mx-auto flex w-full max-w-md flex-col items-center gap-3', className)} data-testid="flux" data-value={Math.round(now)}>
      {showLabel && <div className="relative h-10 w-full select-none" style={still ? undefined : { perspective: '1000px' }}><FluxLabel label={label} still={still} className={textClassName} /></div>}
      <div className={cn('relative h-4 w-full overflow-hidden rounded-full bg-page shadow-[inset_0_1px_3px_rgba(0,0,0,.18)]', barClassName)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(now)} aria-valuetext={label ? `${Math.round(now)}%, ${label}` : `${Math.round(now)}%`} aria-label={name}>
        <motion.div className="relative h-full overflow-hidden rounded-full" style={{ background: FILL, boxShadow: GLOW }} initial={false} animate={{ width: `${now}%` }} transition={still ? { duration: 0 } : { duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
          {!still && now < 100 && <motion.span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/2 rounded-full" style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.55) 50%, transparent)', mixBlendMode: 'screen' }} animate={{ x: ['-110%', '210%'] }} transition={{ duration: 1.6, ease: 'linear', repeat: Infinity }} />}
        </motion.div>
      </div>
    </div>
  );
}
