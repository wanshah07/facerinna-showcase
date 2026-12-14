import * as React from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

/* Table parts from the pasted "animated table rows", in the portal's own colours, and the row that makes them
   animated: it slides in from the left a beat after the one above it, and slides out when it is removed (inside
   an AnimatePresence). Someone who asked their device for less motion gets plain rows. */
export const Table = React.forwardRef<HTMLTableElement, React.HTMLAttributes<HTMLTableElement>>(({ className, ...props }, ref) => (
  <div className="relative w-full overflow-auto"><table ref={ref} className={cn('w-full caption-bottom text-left text-sm', className)} {...props} /></div>));
Table.displayName = 'Table';
export const TableHeader = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(({ className, ...props }, ref) => (
  <thead ref={ref} className={cn('border-b border-line bg-page/60 text-xs uppercase tracking-wide text-ink-soft', className)} {...props} />));
TableHeader.displayName = 'TableHeader';
export const TableBody = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(({ className, ...props }, ref) => (
  <tbody ref={ref} className={cn('[&_tr:last-child]:border-0', className)} {...props} />));
TableBody.displayName = 'TableBody';
export const TableHead = React.forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement>>(({ className, ...props }, ref) => (
  <th ref={ref} className={cn('px-3 py-2.5 font-semibold', className)} {...props} />));
TableHead.displayName = 'TableHead';
export const TableCell = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement>>(({ className, ...props }, ref) => (
  <td ref={ref} className={cn('px-3 py-2.5 align-middle', className)} {...props} />));
TableCell.displayName = 'TableCell';

const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export function AnimatedRow({ index = 0, className, children, ...props }: { index?: number } & React.ComponentProps<typeof motion.tr>) {
  return (
    <motion.tr layout={!still} initial={still ? false : { opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={still ? undefined : { opacity: 0, x: -60 }}
      transition={{ duration: 0.3, delay: Math.min(index, 14) * 0.03 }} className={cn('border-b border-line/70 transition-colors', className)} {...props}>
      {children}
    </motion.tr>
  );
}
