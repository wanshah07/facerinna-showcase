import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, type Variants } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/* A folder: a coloured cover behind a front that is notched over it, the title riding in the tab, a figure along the bottom. On hover
   the front slides down and the card lifts. From the pasted "folder card", with three changes: it is a link and opens its page; it
   wears the portal's colours, in light and dark; and it is lower and its tab wider, with the letters never smaller than can be read,
   because here six of them stand side by side. Measures are in cqw, so it keeps its shape at any width. */
const FRONT = 'M-2,151 a16,16 0 0 1 16,-16 h330 c26.6,0 59.3,59 76,59 h66 a32,32 0 0 1 32,32 v368 a32,32 0 0 1 -32,32 h-456 a32,32 0 0 1 -32,-32 Z';
const SPRING = { type: 'spring', stiffness: 260, damping: 26, mass: 0.9 } as const;
const CARD: Variants = { rest: { y: 0 }, hover: { y: -4 }, tap: { y: -2, scale: 0.99 } }, PANEL: Variants = { rest: { y: '0%' }, hover: { y: '6%' } }, COVER: Variants = { rest: { scale: 1 }, hover: { scale: 1.07 } };
const MotionLink = motion.create(Link);

export function FolderCard({ to, title, subtitle, count, countLabel, meta, color, icon: Icon, label, className, ...rest }: { to: string; title: string; subtitle?: ReactNode; count: ReactNode; countLabel?: string; meta?: ReactNode; /** of the cover */ color: string; icon?: LucideIcon; /** what a screen reader says for the whole card */ label: string; className?: string } & Record<`data-${string}`, string | undefined>) {
  const id = useId(); const move = !useReducedMotion();
  return (
    <MotionLink to={to} aria-label={label} initial="rest" animate="rest" whileHover={move ? 'hover' : undefined} whileTap={move ? 'tap' : undefined} variants={move ? CARD : undefined} transition={SPRING}
      className={cn('block w-full min-w-0 select-none rounded-2xl text-ink outline-none [container-type:inline-size] focus-visible:ring-2 focus-visible:ring-brand-deep focus-visible:ring-offset-2', className)} {...rest}>
      <span className="relative block aspect-[544/262] min-h-[7.25rem] w-full overflow-hidden rounded-2xl border border-line bg-white shadow-card" aria-hidden>
        <span className="absolute left-px right-px top-0 block h-[38cqw] overflow-hidden">
          <motion.span variants={move ? COVER : undefined} transition={SPRING} className="block h-full w-full origin-bottom" style={{ background: `radial-gradient(70% 110% at 82% 100%, rgba(255,255,255,.5) 0%, rgba(255,255,255,0) 70%), linear-gradient(165deg, color-mix(in srgb, ${color} 88%, #000) 0%, ${color} 70%)`, backgroundColor: color }}>
            {Icon && <Icon className="absolute right-[4.5cqw] top-[4cqw] h-[max(7cqw,1.125rem)] w-[max(7cqw,1.125rem)] text-white" strokeWidth={1.75} />}</motion.span>
        </span>
        <span className="absolute -left-px -right-px inset-y-0 block overflow-hidden">
          <motion.span variants={move ? PANEL : undefined} transition={SPRING} className="absolute inset-0 block">
            <svg viewBox="0 50 516 520" preserveAspectRatio="xMinYMin slice" className="absolute inset-0 block h-full w-full">
              <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="rgb(var(--surface))" /><stop offset="1" stopColor="rgb(var(--surface))" /></linearGradient></defs>
              <path d={FRONT} fill={`url(#${id})`} stroke="rgb(var(--line))" strokeWidth="1" vectorEffect="non-scaling-stroke" /></svg>
            <span className="absolute left-[4.5cqw] right-[3cqw] top-[19cqw] block leading-tight">
              <span className="block max-w-[62cqw] truncate text-[max(4.25cqw,.8125rem)] font-semibold" data-folder-title>{title}</span>
              {subtitle && <span className="mt-[1.2cqw] block truncate text-[max(3.7cqw,.75rem)] text-ink-soft">{subtitle}</span>}</span>
          </motion.span>
        </span>
        <span className="absolute inset-x-[4.5cqw] bottom-[3.2cqw] flex items-baseline justify-between gap-2 leading-none">
          <span className="whitespace-nowrap"><b className="text-[max(8cqw,1.375rem)] tabular-nums" data-value>{count}</b>{countLabel && <span className="ml-1.5 text-[max(3.7cqw,.75rem)] text-ink-soft">{countLabel}</span>}</span>
          {meta && <span className="truncate text-[max(3.7cqw,.75rem)] font-semibold">{meta}</span>}</span>
      </span>
    </MotionLink>
  );
}
