import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

/* The pasted alert card: one reminder that comes up from the corner, with one button. It is drawn in the brand's blue; the red it
   came in is kept for what is urgent (`tone="alert"`), so that a visit tomorrow does not look like an emergency. */
export interface AlertCardProps { icon?: ReactNode; title: string; description: ReactNode; buttonText: string; onButtonClick: () => void; isVisible: boolean; onDismiss?: () => void; dismissLabel?: string; tone?: 'brand' | 'alert'; className?: string; testid?: string }
const card = { hidden: { opacity: 0, y: 40, scale: 0.96 }, visible: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring' as const, stiffness: 400, damping: 28, staggerChildren: 0.07 } }, exit: { opacity: 0, y: 20, scale: 0.98, transition: { duration: 0.18 } } };
const item = { hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } };

export function AlertCard({ icon, title, description, buttonText, onButtonClick, isVisible, onDismiss, dismissLabel = 'Dismiss', tone = 'brand', className, testid }: AlertCardProps) {
  const still = useReducedMotion();
  return (
    <AnimatePresence>
      {isVisible && (
        <motion.section variants={card} initial="hidden" animate="visible" exit="exit" role={tone === 'alert' ? 'alert' : 'status'} data-testid={testid}
          className={cn('relative w-full max-w-sm overflow-hidden rounded-2xl p-5 text-white shadow-2xl', tone === 'alert' ? 'bg-rose-700' : 'bg-[color:color-mix(in_srgb,rgb(var(--brand-deep))_100%,black_8%)] dark:bg-[color:color-mix(in_srgb,rgb(var(--brand))_52%,black)]', className)}>
          <div className="flex items-start gap-3">
            {icon && <motion.div variants={item} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/15" aria-hidden><motion.div animate={still ? undefined : { scale: [1, 1.12, 1] }} transition={{ duration: 1.5, repeat: 3, ease: 'easeInOut' }}>{icon}</motion.div></motion.div>}
            <motion.h3 variants={item} className={cn('min-w-0 flex-1 break-words pt-1.5 font-display text-xl font-semibold leading-snug', onDismiss && 'pr-8')}>{title}</motion.h3>
            {onDismiss && <motion.button variants={item} type="button" onClick={onDismiss} aria-label={dismissLabel} className="absolute right-1.5 top-1.5 grid h-11 w-11 place-items-center rounded-full hover:bg-white/20"><X className="h-4 w-4" aria-hidden /></motion.button>}
          </div>
          <motion.div variants={item} className="mt-2 break-words text-sm text-white/90">{description}</motion.div>
          <motion.div variants={item} className="mt-4"><button type="button" onClick={onButtonClick} className="min-h-[2.75rem] w-full rounded-full bg-white px-4 py-2.5 text-[0.9375rem] font-semibold text-slate-900 shadow transition hover:bg-white/90 active:scale-[.98] dark:!bg-white">{buttonText}</button></motion.div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
