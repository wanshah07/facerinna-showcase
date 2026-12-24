import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { ArrowUpRight, ChevronDown, FlaskConical, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';

/* The pasted "Notched project card" (maudbenaddi): a cover with a rounded bite out of its corner and a round arrow in it. What was changed: it is
   a button, as a study opens on the same page; the bite is cut out of the cover with a mask instead of being painted in the colour behind it, so
   it holds on any theme or picture; the cover is the portal's own deep blue with the packs of the products being tested, no photograph from
   elsewhere; and a study that is by invitation stands in grey with a lock, until it is pointed at. Lengths in rem, so it grows with the letters. */
const DISC = 3.25, BLOCK = 4, CUT = BLOCK - DISC / 2, FILLET = 1.4;
const solid = 'linear-gradient(#000 0 0)', bend = `radial-gradient(circle at 0 0, #000 calc(${FILLET}rem - 0.5px), transparent ${FILLET}rem)`;
/* everything but the corner; the two strips beside the corner less their rounded ends; the two ends; and what is left inside the bite.
   Each reaches a pixel into the next, or a hair shows between them */
const LAYERS: [image: string, position: string, size: string][] = [
  [solid, '0 0', `100% calc(100% - ${BLOCK + FILLET}rem + 1px)`], [solid, '0 0', `calc(100% - ${BLOCK + FILLET}rem + 1px) 100%`],
  [solid, '0 0', `calc(100% - ${FILLET}rem + 1px) calc(100% - ${BLOCK}rem)`], [solid, '0 0', `calc(100% - ${BLOCK}rem) calc(100% - ${FILLET}rem + 1px)`],
  [bend, `100% calc(100% - ${BLOCK}rem)`, `${FILLET}rem ${FILLET}rem`], [bend, `calc(100% - ${BLOCK}rem) 100%`, `${FILLET}rem ${FILLET}rem`],
  [`radial-gradient(circle at 100% 100%, transparent calc(${CUT}rem - 0.5px), #000 ${CUT}rem)`, `calc(100% - ${BLOCK - CUT}rem) calc(100% - ${BLOCK - CUT}rem)`, `${CUT}rem ${CUT}rem`]];
const [image, position, size] = [0, 1, 2].map(i => LAYERS.map(l => l[i]).join(', '));
const MASK = { maskImage: image, maskPosition: position, maskSize: size, maskRepeat: 'no-repeat', WebkitMaskImage: image, WebkitMaskPosition: position, WebkitMaskSize: size, WebkitMaskRepeat: 'no-repeat' } as CSSProperties;

export interface NotchedProjectCardProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title'> {
  title: ReactNode; description?: ReactNode; /** at the top of the cover */ badge?: ReactNode; /** under the words */ tags?: ReactNode;
  /** pictures of packs, on a see-through ground; none: a flask */ packs?: string[]; locked?: boolean;
  /** it opens something under or beside itself, and this says whether that is open */ expands?: boolean;
}
export function NotchedProjectCard({ title, description, badge, tags, packs = [], locked, expands, className, ...rest }: NotchedProjectCardProps) {
  const Icon = expands !== undefined ? ChevronDown : locked ? Lock : ArrowUpRight;
  return (
    <button type="button" aria-expanded={expands} {...rest} className={cn('group flex h-full w-full min-w-0 flex-col rounded-[1.75rem] border border-line bg-white p-2.5 text-left shadow-card transition hover:border-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand', className)}>
      <span className="relative block h-44 w-full shrink-0">
        <span className={cn('fy-swirl absolute inset-0 block rounded-[1.25rem]', locked && 'grayscale transition-[filter] duration-500 group-hover:grayscale-0 group-focus-visible:grayscale-0')} style={MASK} aria-hidden>
          {packs.length ? <span className="absolute inset-x-14 bottom-[-12%] top-[14%] flex items-end justify-center gap-4 transition-transform duration-500 group-hover:-translate-y-1 group-hover:scale-105 motion-reduce:transition-none">{packs.slice(0, 3).map((u, i) => <img key={u} src={u} alt="" loading="lazy" className={cn('max-w-[30%] object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.35)]', i === 1 || packs.length === 1 ? 'h-full' : 'h-[88%]')} />)}</span>
            : <FlaskConical className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 opacity-40 transition-transform duration-500 group-hover:scale-110 motion-reduce:transition-none" strokeWidth={1.25} />}</span>
        {badge && <span className="absolute left-3 top-3 max-w-[calc(100%-1.5rem)] truncate rounded-full bg-white px-2.5 py-1 text-xs font-bold text-brand-deep">{badge}</span>}
        <span className="absolute bottom-0 right-0 grid place-items-center rounded-full bg-brand-soft text-brand-deep transition group-hover:bg-brand-deep group-hover:text-white" style={{ width: `${DISC}rem`, height: `${DISC}rem` }} aria-hidden>
          <Icon className={cn('h-5 w-5 transition-transform duration-300 motion-reduce:transition-none', expands !== undefined ? expands && 'rotate-180' : !locked && 'group-hover:-translate-y-0.5 group-hover:translate-x-0.5')} /></span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col px-2 pb-2 pt-3"><span className="block break-words font-display text-lg font-semibold leading-snug">{title}</span>
        {description && <span className="mt-1 block break-words text-sm text-ink-soft">{description}</span>}
        {tags && <span className="mt-auto flex flex-wrap gap-1.5 pt-3">{tags}</span>}</span>
    </button>
  );
}
