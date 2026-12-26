import { dateLocale, two } from '../lib/i18n';
import type { ReactNode } from 'react';
import { Inbox, Loader2, type LucideIcon } from 'lucide-react';
import { Alert } from './ui/alert-1';

export function Page({ title, eyebrow, aside, wide, part, children }: { title: string; eyebrow?: string; aside?: ReactNode; wide?: boolean; /** a part of another page: a smaller heading under that page's own */ part?: boolean; children: ReactNode }) {
  const H = part ? 'h2' : 'h1';
  return (
    <div className={`mx-auto w-full min-w-0 px-4 sm:px-6 ${part ? 'py-4' : 'py-6 sm:py-8'} ${wide ? 'max-w-none 2xl:px-10' : 'max-w-none 2xl:px-10'}`}>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
          <H className={part ? 'text-lg font-semibold text-ink' : 'font-display text-2xl font-semibold text-ink sm:text-3xl'}>{title}</H>
        </div>
        {aside}
      </div>
      {children}
    </div>
  );
}
export function Spinner({ label }: { label?: string }) {
  return <div className="flex items-center justify-center gap-2 py-10 text-ink-soft"><Loader2 className="h-5 w-5 animate-spin" aria-hidden />{label && <span>{label}</span>}</div>;
}
const ALERT = { info: 'primary', error: 'destructive', ok: 'success', warn: 'warning' } as const;
/** Something the page says: an alert with the mark of its tone. `onClose`: it can be put away. */
export function Note({ tone = 'info', children, onClose, toolbar }: { tone?: 'info' | 'error' | 'ok' | 'warn'; children: ReactNode; onClose?: () => void; toolbar?: ReactNode }) {
  return <Alert role={tone === 'error' ? 'alert' : 'status'} tone={ALERT[tone]} onClose={onClose} closeLabel={two(['Close', 'Tutup'])} toolbar={toolbar}>{children}</Alert>;
}
/** Something that could not be read: what it was, why in a plain sentence (`message()`), and the button that asks again. Never shown as an
    empty list or a nought. */
export function Failed({ what, why, again }: { what?: string; why?: string; again?: () => void }) {
  return <Note tone="error"><span data-testid="unread">{what && <b>{what} </b>}{why && `${why} `}{again && <button type="button" className="font-semibold underline" onClick={again}>{two(['Try again', 'Cuba lagi'])}</button>}</span></Note>;
}
const TONES: Record<string, string> = {
  slate: 'bg-slate-100 text-slate-700', blue: 'bg-brand-soft text-brand-deep', green: 'bg-emerald-100 text-emerald-800',
  amber: 'bg-amber-100 text-amber-900', red: 'bg-rose-100 text-rose-800', purple: 'bg-violet-100 text-violet-800',
};
export function Badge({ tone = 'slate', children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide [word-break:keep-all] ${TONES[tone]}`}>{children}</span>;
}
export const STATUS_TONE: Record<string, keyof typeof TONES> = {
  submitted: 'blue', screening: 'amber', accepted: 'green', active: 'purple', completed: 'green', declined: 'slate', withdrawn: 'red',
  draft: 'slate', open: 'green', closed: 'amber', archived: 'slate', admin: 'purple', staff: 'blue', booth: 'amber', public: 'slate', doctor: 'green', assessor: 'green', disabled: 'red',
};
/** Says what the star beside a label means. The star itself comes from the field (index.css, .label:has). */
export function RequiredHint({ className = '' }: { className?: string }) {
  return <p className={`text-xs text-ink-mute ${className}`} data-testid="required-hint"><span className="font-bold text-rose-700" aria-hidden>*</span> {two(['Must be filled in', 'Wajib diisi'])}</p>;
}
/** Nothing is here yet: a mark, what is missing in a few words, a line about it, and the one button that puts the first thing there. */
export function Empty({ children, title, icon: Icon = Inbox, action }: { children?: ReactNode; title?: ReactNode; icon?: LucideIcon; action?: ReactNode }) {
  return (
    <div className="card grid justify-items-center px-4 py-10 text-center" data-empty>
      <span className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand-deep" aria-hidden><Icon className="h-7 w-7" strokeWidth={1.6} /></span>
      {title && <p className="font-display text-lg font-semibold">{title}</p>}
      {children && <div className={`max-w-md text-ink-soft ${title ? 'mt-1 text-sm' : ''}`}>{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>);
}
export function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
}
/** A day and the time on it, in the reader's language. */
export function fmtWhen(iso: string, year = false) {
  return new Date(iso).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), hour: '2-digit', minute: '2-digit' });
}
