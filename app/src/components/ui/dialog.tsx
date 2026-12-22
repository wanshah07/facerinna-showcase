import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { two } from '@/lib/i18n';

/* The portal's dialog: the pasted Radix dialog, in the portal's own colours. It traps focus, closes on Escape
   or a click outside, and on a phone rises from the bottom as a sheet. */
export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;
export const DialogTitle = DialogPrimitive.Title;
export const DialogDescription = DialogPrimitive.Description;

export const DialogContent = React.forwardRef<React.ElementRef<typeof DialogPrimitive.Content>, React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & { wide?: boolean }>(
  ({ className, children, wide, ...props }, ref) => (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fx-dlg-ov fixed inset-0 z-40 bg-ink/45 backdrop-blur-[2px]" />
      <DialogPrimitive.Content ref={ref} {...props}
        className={cn('fx-dlg fixed bottom-0 left-1/2 z-40 max-h-[92vh] w-full -translate-x-1/2 overflow-y-auto rounded-t-2xl bg-white p-5 shadow-card outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl', wide ? 'max-w-5xl' : 'max-w-3xl', className)}>
        {children}
        <DialogPrimitive.Close className="absolute right-3 top-3 rounded-lg p-1.5 text-ink-soft hover:bg-page" aria-label={two(['Close', 'Tutup'])}><X className="h-5 w-5" /></DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  ),
);
DialogContent.displayName = 'DialogContent';
