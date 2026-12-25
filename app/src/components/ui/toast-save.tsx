import { Check, Info, Loader } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@/lib/utils';

/* The floating "Unsaved changes" pill, from the pasted toast: it widens for Reset and Save, spins while
   saving and ticks when saved. */
export function ToastSave({ state, onReset, onSave, className, saveText, resetText, initialText, loadingText, successText }:
  { state: 'initial' | 'loading' | 'success'; onReset?: () => void; onSave?: () => void; className?: string; saveText: string; resetText: string; initialText: string; loadingText: string; successText: string }) {
  return (
    <motion.div layout role="status" data-testid="toast-save" data-state={state}
      className={cn('inline-flex min-h-[2.75rem] max-w-full items-center overflow-hidden rounded-full border border-black/10 bg-white/95 px-3 text-ink shadow-[0_8px_24px_-6px_rgba(0,0,0,.25)] backdrop-blur', className)}
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ type: 'spring', stiffness: 500, damping: 32 }}>
      {/* on a narrow phone, and in a longer language, it is the words that give way and never Save */}
      <span className="flex min-w-0 items-center gap-2 text-[0.8125rem] font-medium [&>svg]:shrink-0">
        {state === 'loading' ? <Loader className="h-4 w-4 animate-spin" aria-hidden /> : state === 'success'
          ? <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-100"><Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden /></span>
          : <Info className="h-4 w-4 text-ink-soft" aria-hidden />}
        <span className="min-w-0 truncate">{state === 'loading' ? loadingText : state === 'success' ? successText : initialText}</span>
      </span>
      <AnimatePresence initial={false}>
        {state === 'initial' && (
          <motion.span className="ml-2 flex shrink-0 items-center gap-1 overflow-hidden" initial={{ width: 0, opacity: 0 }} animate={{ width: 'auto', opacity: 1 }} exit={{ width: 0, opacity: 0 }}>
            {onReset && <button type="button" onClick={onReset} className="h-7 whitespace-nowrap rounded-full px-2.5 text-[0.8125rem] hover:bg-page sm:px-3">{resetText}</button>}
            <button type="button" onClick={onSave} className="h-7 whitespace-nowrap rounded-full bg-brand-deep px-3 text-[0.8125rem] font-semibold text-white hover:bg-brand">{saveText}</button>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
