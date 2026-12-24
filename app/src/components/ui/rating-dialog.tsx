import type { KeyboardEvent, ReactNode } from 'react';
import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

/* The pasted rating dialog's scale: numbered boxes joined into one bar, with what the two ends mean written under them.
   One radio group: the arrow keys move along it, Tab leaves it. Each box is wide and tall enough for a thumb. The dialog
   around it is the portal's own (ui/dialog), so it rises as a sheet on a phone and asks before typed words are lost. */
export function RatingScale({ value, onChange, max = 5, label, low, high, say, hint, className }: {
  value: number; onChange: (n: number) => void; max?: number; label: ReactNode; low: ReactNode; high: ReactNode; say: (n: number) => string; hint?: ReactNode; className?: string }) {
  const key = (e: KeyboardEvent<HTMLButtonElement>, n: number) => {
    const to = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? Math.min(max, n + 1) : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? Math.max(1, n - 1) : e.key === 'Home' ? 1 : e.key === 'End' ? max : 0;
    if (!to) return; e.preventDefault(); onChange(to); (e.currentTarget.parentElement?.querySelector(`[data-star="${to}"]`) as HTMLElement | null)?.focus();
  };
  return (
    <fieldset className={cn('min-w-0', className)}>
      <legend className="label">{label}</legend>
      <div className="flex -space-x-px" role="radiogroup" aria-label={typeof label === 'string' ? label : undefined}>
        {Array.from({ length: max }, (_, i) => i + 1).map(n => { const on = value === n; return (
          <button key={n} type="button" role="radio" aria-checked={on} aria-label={say(n)} data-star={n} tabIndex={on || (!value && n === 1) ? 0 : -1} onClick={() => onChange(n)} onKeyDown={e => key(e, n)}
            className={cn('relative flex h-12 min-w-[2.75rem] flex-1 items-center justify-center gap-1.5 border text-base font-semibold tabular-nums transition first:rounded-l-xl last:rounded-r-xl focus-visible:z-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
              on ? 'z-10 border-brand-deep bg-brand-soft text-brand-deep' : 'border-line bg-white text-ink-soft hover:bg-page hover:text-ink')}>
            {n}<Star className={cn('h-4 w-4', n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} aria-hidden /></button>); })}
      </div>
      <div className="mt-1.5 flex justify-between gap-3 text-xs text-ink-mute" aria-hidden><span>{low}</span>{hint && <span className="text-ink-soft">{hint}</span>}<span>{high}</span></div>
    </fieldset>
  );
}
