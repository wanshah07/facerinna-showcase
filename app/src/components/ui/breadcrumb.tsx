import type { ComponentProps, ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

/* The pasted breadcrumb, in the portal's colours: where this page sits, each step a link but the last. Its "more" dots are left
   out: a path here is never longer than four steps, and on a phone it wraps. */
export function Breadcrumb(props: ComponentProps<'nav'>) { return <nav data-slot="breadcrumb" {...props} />; }
export function BreadcrumbList({ className, ...props }: ComponentProps<'ol'>) {
  return <ol className={cn('flex flex-wrap items-center gap-x-1.5 break-words text-sm text-ink-soft sm:gap-x-2', className)} data-slot="breadcrumb-list" {...props} />;
}
export function BreadcrumbItem({ className, ...props }: ComponentProps<'li'>) { return <li className={cn('inline-flex min-w-0 items-center gap-1.5', className)} data-slot="breadcrumb-item" {...props} />; }
export function BreadcrumbLink({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  return <Link to={to} className={cn('inline-flex min-h-[2.75rem] items-center underline-offset-2 transition-colors hover:text-brand-deep hover:underline sm:min-h-[1.75rem]', className)} data-slot="breadcrumb-link">{children}</Link>;
}
export function BreadcrumbPage({ className, ...props }: ComponentProps<'span'>) { return <span aria-current="page" className={cn('min-w-0 break-words font-semibold text-ink', className)} data-slot="breadcrumb-page" {...props} />; }
export function BreadcrumbSeparator({ className, ...props }: ComponentProps<'li'>) {
  return <li aria-hidden="true" role="presentation" className={cn('text-ink-mute [&>svg]:h-4 [&>svg]:w-4', className)} data-slot="breadcrumb-separator" {...props}><ChevronRight /></li>;
}
