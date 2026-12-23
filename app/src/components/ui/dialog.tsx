import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { two } from '@/lib/i18n';
import { useStep, useTouched } from './guard';

/* The portal's dialog: the pasted Radix dialog, in the portal's own colours. It traps focus, closes on Escape
   or a click outside, and on a phone rises from the bottom as a sheet. Like a Window it asks first when something typed
   in it is still there (Escape, a press outside, the X and Back all go through onOpenChange); a page that closes it by
   itself, after a save, does so without a question. */
type Guarded = ReturnType<typeof useTouched> & { close: () => void };
const Guard = React.createContext<Guarded | null>(null);
export function Dialog({ onOpenChange, ...props }: React.ComponentProps<typeof DialogPrimitive.Root>) {
  const t = useTouched();
  return <Guard.Provider value={{ ...t, close: () => onOpenChange?.(false) }}><DialogPrimitive.Root {...props} onOpenChange={o => { if (o || t.ask()) onOpenChange?.(o); }} /></Guard.Provider>;
}
/* there only while the dialog is open */
function Step({ g }: { g: Guarded }) { useStep(g.ask, g.close, g.dirty); return null; }
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;
export const DialogTitle = DialogPrimitive.Title;
export const DialogDescription = DialogPrimitive.Description;

export const DialogContent = React.forwardRef<React.ElementRef<typeof DialogPrimitive.Content>, React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & { wide?: boolean }>(
  ({ className, children, wide, ...props }, ref) => { const g = React.useContext(Guard); return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fx-dlg-ov fixed inset-0 z-40 bg-ink/45 backdrop-blur-[2px]" />
      <DialogPrimitive.Content ref={ref} {...props} onInputCapture={g?.input} onClickCapture={g?.press}
        className={cn('fx-dlg fixed bottom-0 left-1/2 z-40 max-h-[92vh] w-full -translate-x-1/2 overflow-y-auto rounded-t-2xl bg-white p-5 shadow-card outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl', wide ? 'max-w-5xl' : 'max-w-3xl', className)}>
        {g && <Step g={g} />}{children}
        <DialogPrimitive.Close className="absolute right-3 top-3 rounded-lg p-1.5 text-ink-soft hover:bg-page" aria-label={two(['Close', 'Tutup'])}><X className="h-5 w-5" /></DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  ); },
);
DialogContent.displayName = 'DialogContent';
