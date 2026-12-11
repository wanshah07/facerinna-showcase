import { Check, Info, Loader } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@/lib/utils';

/* The floating "Unsaved changes" pill, from the pasted toast: it widens for Reset and Save, spins while
   saving and ticks when saved. */
export function ToastSave({ state, onReset, onSave, className, saveText = 'Save', resetText = 'Reset', initialText = 'Unsaved changes', loadingText = 'Saving', successText = 'Changes saved' }:
  { state: 'initial' | 'loading' | 'success'; onReset?: () => void; onSave?: () => void; className?: string; saveText?: string; resetText?: string; initialText?: string; loadingText?: string; successText?: string }) {
  return (
    <motion.div layout role="status" data-testid="toast-save" data-state={state}
      className={cn('inline-flex h-11 items-center overflow-hidden rounded-full border border-black/10 bg-white/95 px-3 text-ink shadow-[0_8px_24px_-6px_rgba(0,0,0,.25)] backdrop-blur', className)}
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ type: 'spring', stiffness: 500, damping: 32 }}>
      <span className="flex items-center gap-2 text-[13px] font-medium">
        {state === 'loading' ? <Loader className="h-4 w-4 animate-spin" aria-hidden /> : state === 'success'
          ? <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-100"><Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden /></span>
          : <Info className="h-4 w-4 text-ink-soft" aria-hidden />}
        <span className="whitespace-nowrap">{state === 'loading' ? loadingText : state === 'success' ? successText : initialText}</span>
      </span>
      <AnimatePresence initial={false}>
        {state === 'initial' && (
          <motion.span className="ml-2 flex items-center gap-1.5 overflow-hidden" initial={{ width: 0, opacity: 0 }} animate={{ width: 'auto', opacity: 1 }} exit={{ width: 0, opacity: 0 }}>
            {onReset && <button type="button" onClick={onReset} className="h-7 rounded-full px-3 text-[13px] hover:bg-page">{resetText}</button>}
            <button type="button" onClick={onSave} className="h-7 rounded-full bg-brand-deep px-3 text-[13px] font-semibold text-white hover:bg-brand">{saveText}</button>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
