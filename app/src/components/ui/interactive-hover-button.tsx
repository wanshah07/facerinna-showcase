import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

/* The pasted hover button: a dot that grows into the whole button while the words slide out and come back with an arrow. For the
   one thing a page asks for. As a button or as a link; as wide as its words, not a fixed 128 pixels. A screen that is touched has
   no hover, and somebody who asked for less movement gets none: both see the plain button with its dot. */
const BOX = 'group relative inline-flex min-h-[2.75rem] cursor-pointer items-center justify-center overflow-hidden rounded-full border border-brand-deep bg-white px-6 py-2 text-center text-[0.9375rem] font-semibold text-ink transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50';
function Inside({ children }: { children: ReactNode }) {
  return (<>
    <span className="relative z-[1] inline-flex items-center gap-2.5 transition-all duration-300 motion-reduce:transition-none [@media(hover:hover)]:motion-safe:group-hover:translate-x-10 [@media(hover:hover)]:motion-safe:group-hover:opacity-0">
      <span className="h-2 w-2 shrink-0 rounded-full bg-brand-deep" aria-hidden />{children}</span>
    {/* the growing dot, under the words that come in over it */}
    <span aria-hidden className="absolute left-5 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-brand-deep text-white opacity-0 transition-all duration-300 motion-reduce:hidden [@media(hover:hover)]:motion-safe:group-hover:left-0 [@media(hover:hover)]:motion-safe:group-hover:h-full [@media(hover:hover)]:motion-safe:group-hover:w-full [@media(hover:hover)]:motion-safe:group-hover:scale-110 [@media(hover:hover)]:motion-safe:group-hover:opacity-100" />
    <span aria-hidden className="absolute inset-0 z-[2] flex translate-x-10 items-center justify-center gap-2 text-white opacity-0 transition-all duration-300 motion-reduce:hidden dark:text-[rgb(8_14_22)] [@media(hover:hover)]:motion-safe:group-hover:translate-x-0 [@media(hover:hover)]:motion-safe:group-hover:opacity-100">{children}<ArrowRight className="h-4 w-4" /></span>
  </>);
}
export function InteractiveHoverButton({ className, children, type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={cn(BOX, className)} {...props}><Inside>{children}</Inside></button>;
}
export function InteractiveHoverLink({ to, className, children, onClick, ...rest }: { to: string; className?: string; children: ReactNode; onClick?: () => void } & Record<`data-${string}`, string | undefined>) {
  return <Link to={to} className={cn(BOX, className)} onClick={onClick} {...rest}><Inside>{children}</Inside></Link>;
}
