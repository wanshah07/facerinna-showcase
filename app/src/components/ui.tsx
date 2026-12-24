import { dateLocale, two } from '../lib/i18n';
import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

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
export function Note({ tone = 'info', children }: { tone?: 'info' | 'error' | 'ok' | 'warn'; children: ReactNode }) {
  const c = { info: 'border-brand/30 bg-brand-soft/60 text-ink', error: 'border-rose-200 bg-rose-50 text-rose-800', ok: 'border-emerald-200 bg-emerald-50 text-emerald-800', warn: 'border-amber-200 bg-amber-50 text-amber-900' }[tone];
  return <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-3 py-2.5 text-sm ${c}`}>{children}</div>;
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
export function Empty({ children }: { children: ReactNode }) {
  return <div className="card px-4 py-10 text-center text-ink-soft">{children}</div>;
}
export function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
}
/** A day and the time on it, in the reader's language. */
export function fmtWhen(iso: string, year = false) {
  return new Date(iso).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), hour: '2-digit', minute: '2-digit' });
}
