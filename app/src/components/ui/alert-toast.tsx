import { forwardRef } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XOctagon } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

/* The pasted alert toast: what has just happened, in a corner, and gone by itself. The portal's own colours, no new packages
   (the variants are a small table), and both of its styles. lib/toast.tsx puts them on the screen. */
export type ToastVariant = 'success' | 'warning' | 'info' | 'error';
const ICON = { success: CheckCircle2, warning: AlertTriangle, info: Info, error: XOctagon };
const PLAIN = { success: 'border-emerald-300', warning: 'border-amber-300', info: 'border-line', error: 'border-rose-300' };
const PLAIN_ICON = { success: 'text-emerald-700', warning: 'text-amber-700', info: 'text-brand-deep', error: 'text-rose-700' };
const FILLED = { success: 'bg-emerald-700 text-white', warning: 'bg-amber-300 text-amber-950', info: 'bg-sky-800 text-white', error: 'bg-rose-700 text-white' };
export interface AlertToastProps { variant?: ToastVariant; styleVariant?: 'default' | 'filled'; title: string; description?: string; closeLabel: string; onClose: () => void; className?: string }

export const AlertToast = forwardRef<HTMLDivElement, AlertToastProps>(function AlertToast({ variant = 'info', styleVariant = 'default', title, description, closeLabel, onClose, className }, ref) {
  const Icon = ICON[variant], plain = styleVariant === 'default';
  return (
    <motion.div ref={ref} layout data-toast={variant} initial={{ opacity: 0, y: 24, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.95 }} transition={{ type: 'spring', stiffness: 320, damping: 26 }}
      className={cn('relative flex w-full max-w-sm items-start gap-3 overflow-hidden rounded-xl py-3 pl-4 pr-2 shadow-xl', plain ? cn('border bg-white text-ink', PLAIN[variant]) : FILLED[variant], className)}>
      <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', plain && PLAIN_ICON[variant])} aria-hidden />
      <div className="min-w-0 flex-1 break-words py-0.5"><p className="text-sm font-semibold">{title}</p>{description && <p className="mt-0.5 text-sm opacity-90">{description}</p>}</div>
      <button type="button" onClick={onClose} aria-label={closeLabel} className={cn('-my-1 grid h-11 w-11 shrink-0 place-items-center rounded-full opacity-80 transition hover:opacity-100', plain ? 'hover:bg-page' : 'hover:bg-black/15')}><X className="h-5 w-5" aria-hidden /></button>
    </motion.div>
  );
});
