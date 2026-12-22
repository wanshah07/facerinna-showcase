import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { two, useLang, z } from '@/lib/i18n';

/* A form taken one step at a time. Adapted from the pasted multi-step form and steps components, without their
   libraries: the numbered row on top says where you are, and each step's fields are checked before the next. */
export function Steps({ labels, current, className }: { labels: string[]; current: number; className?: string }) {
  return (
    <ol className={cn('flex items-center gap-2', className)} data-testid="steps" aria-label={two(['Steps', 'Langkah'])}>
      {labels.map((l, i) => (
        <li key={l} className={cn('flex min-w-0 items-center gap-2', i < labels.length - 1 && 'flex-1')} aria-current={i === current ? 'step' : undefined}>
          <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs font-bold transition-colors',
            i < current ? 'border-brand-deep bg-brand-deep text-white' : i === current ? 'border-brand-deep bg-white text-brand-deep' : 'border-line bg-white text-ink-mute')}>
            {i < current ? <Check className="h-4 w-4" aria-hidden /> : i + 1}</span>
          <span className={cn('truncate text-sm font-semibold', i === current ? 'text-ink' : 'text-ink-mute', i !== current && 'hidden sm:inline')}>{l}</span>
          {i < labels.length - 1 && <span className={cn('h-px min-w-3 flex-1', i < current ? 'bg-brand-deep' : 'bg-line')} aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

/** Check the fields of one step, showing the browser's own message on the first that is not right. */
export function stepValid(part: HTMLElement | null): boolean {
  if (!part) return true;
  for (const c of Array.from(part.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea'))) {
    if (!c.reportValidity()) return false;
  }
  return true;
}

/** A case study ticket, drawn as a ticket: the number, the study, where it stands. From the pasted ticket card. */
export function TicketCard({ ticket, study, status, lines, className }: { ticket: string; study?: string; status?: React.ReactNode; lines?: [string, string][]; className?: string }) {
  const ms = useLang().lang === 'ms';
  return (
    <div className={cn('relative mx-auto w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-white shadow-card', className)} data-testid="ticket-card">
      <div className="bg-gradient-to-br from-brand-deep to-brand px-5 py-4 text-white">
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.2em] opacity-80">{ms ? 'Kajian kes FACERINNA' : z('FACERINNA case study')}</p>
        {study && <p className="mt-0.5 font-semibold leading-snug">{study}</p>}
      </div>
      {/* the tear line, with a notch at each end */}
      <div className="relative h-0 border-t-2 border-dashed border-line" aria-hidden>
        <span className="absolute -left-3 -top-3 h-6 w-6 rounded-full border border-line bg-page" /><span className="absolute -right-3 -top-3 h-6 w-6 rounded-full border border-line bg-page" />
      </div>
      <div className="px-5 py-4 text-center">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">{ms ? 'Tiket' : z('Ticket')}</p>
        <p className="font-display text-3xl font-semibold tracking-wide text-brand-deep" data-testid="ticket">{ticket}</p>
        {status && <div className="mt-2 flex justify-center">{status}</div>}
        {lines && lines.length > 0 && <dl className="mt-3 grid gap-1 border-t border-line pt-3 text-left text-sm">
          {lines.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-ink-soft">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>)}</dl>}
      </div>
    </div>
  );
}
