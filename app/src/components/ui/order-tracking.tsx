import { useEffect, useState, type ReactNode } from 'react';
import { Check, Copy, Phone, UserRound } from 'lucide-react';
import { useLang, z } from '@/lib/i18n';
import { Tracker, type TrackStep } from '@/components/ui/tracker';

/* The pasted "order tracking" card, for a case study ticket instead of a parcel: the number with a copy button and where it stands,
   what it is about and what comes next, the steps with their dates, and who to call. Its pretend parts (the button that moves the
   parcel on, the chat that answers by itself, the star rating) are left out: everything here is the record's own. */
export interface TrackingContact { name: string; role: string; phone?: string; photo?: string }
export function TrackingCard({ number, title, status, about, next, steps, current, stopped, contact, foot, className = '' }: { number: string; title: string; status: ReactNode; about: ReactNode; next: { label: string; value: string; note?: string } | null; steps: TrackStep[]; current: number; stopped?: string; contact?: TrackingContact | null; foot?: string; className?: string }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const [copied, setCopied] = useState(false);
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), 1600); return () => clearTimeout(t); }, [copied]);
  return (
    <section className={`flex min-w-0 flex-col rounded-2xl border border-line bg-white p-4 shadow-card ${className}`} data-testid="case-tracking" aria-label={title}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0"><p className="break-words text-sm font-semibold">{title}</p><p className="mt-0.5 text-xs text-ink-soft">{ms ? 'Tiket' : z('Ticket')}</p>
          <p className="flex items-center gap-1 font-display text-lg font-semibold tracking-wide text-brand-deep">{number}
            <button type="button" className="-my-1.5 grid h-11 w-11 place-items-center rounded-lg text-ink-mute hover:bg-page hover:text-ink" onClick={() => { void navigator.clipboard?.writeText(number).then(() => setCopied(true), () => undefined); }} aria-label={copied ? (ms ? 'Nombor tiket disalin' : z('Ticket number copied')) : (ms ? 'Salin nombor tiket' : z('Copy the ticket number'))}>{copied ? <Check className="h-4 w-4 text-emerald-600" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}</button></p></div>
        {status}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-line bg-page/50 px-3 py-2 text-sm">
        <div className="min-w-0 break-words">{about}</div>
        {next && <div className="min-w-0"><p className="text-xs text-ink-soft">{next.label}</p><p className="font-semibold">{next.value}</p>{next.note && <p className="text-xs text-ink-soft">{next.note}</p>}</div>}
      </div>
      <Tracker steps={steps} current={current} stopped={stopped} className="mt-3 !border-0 !bg-transparent !p-0" />
      {contact && <div className="mt-auto flex items-center gap-3 border-t border-line pt-3" data-testid="tracking-contact">
        {contact.photo ? <img src={contact.photo} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" /> : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-deep"><UserRound className="h-5 w-5" aria-hidden /></span>}
        <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{contact.name}</p><p className="break-words text-xs text-ink-soft">{contact.role}</p></div>
        {contact.phone && <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-deep text-white transition hover:opacity-90" aria-label={`${ms ? 'Telefon' : z('Call')} ${contact.name}`} title={contact.phone}><Phone className="h-4 w-4" aria-hidden /></a>}
      </div>}
      {foot && <p className="mt-2 text-xs text-ink-mute">{foot}</p>}
    </section>
  );
}
