import type { HTMLAttributes, ReactNode } from 'react';
import { Bell, CircleAlert, CircleCheck, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/* The pasted alert (sean0205), in its "light" appearance: a tinted box with a mark, the words, a place for a link or a button, and a
   cross where it may be put away. What was changed: the tints are the portal's own (they hold in the dark and in every theme), the mark
   is a lucide one, and it takes no variant library. `Note` (components/ui.tsx) is this alert with the four tones the portal speaks in. */
export type AlertTone = 'primary' | 'destructive' | 'success' | 'warning';
const BOX: Record<AlertTone, string> = { primary: 'border-brand/30 bg-brand-soft/60 text-ink', destructive: 'border-rose-200 bg-rose-50 text-rose-800', success: 'border-emerald-200 bg-emerald-50 text-emerald-800', warning: 'border-amber-200 bg-amber-50 text-amber-900' };
const MARK: Record<AlertTone, [LucideIcon, string]> = { primary: [Bell, 'text-brand-deep'], destructive: [CircleAlert, 'text-rose-600'], success: [CircleCheck, 'text-emerald-600'], warning: [TriangleAlert, 'text-amber-600'] };

export function Alert({ tone = 'primary', icon, onClose, closeLabel = 'Close', toolbar, className, children, ...rest }: Omit<HTMLAttributes<HTMLDivElement>, 'title'> & { tone?: AlertTone; /** another mark than the tone's own; null: none */ icon?: LucideIcon | null; onClose?: () => void; closeLabel?: string; /** a link or a button at its end */ toolbar?: ReactNode }) {
  const [Own, tint] = MARK[tone]; const Icon = icon === undefined ? Own : icon;
  return (
    <div data-slot="alert" className={cn('flex w-full min-w-0 items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm', BOX[tone], className)} {...rest}>
      {Icon && <span data-slot="alert-icon" className={cn('mt-px shrink-0', tint)} aria-hidden><Icon className="h-[1.125rem] w-[1.125rem]" /></span>}
      <div data-slot="alert-title" className="min-w-0 flex-1 break-words">{children}</div>
      {toolbar && <div data-slot="alert-toolbar" className="shrink-0">{toolbar}</div>}
      {onClose && <button type="button" data-slot="alert-close" onClick={onClose} aria-label={closeLabel} className="-my-1.5 -mr-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg opacity-70 transition hover:opacity-100"><X className="h-4 w-4" aria-hidden /></button>}
    </div>
  );
}
