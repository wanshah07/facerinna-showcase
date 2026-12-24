import { useEffect, useState, type ReactNode } from 'react';
import { CalendarCheck, Check, Copy, Flag, X } from 'lucide-react';
import { useLang, z } from '../lib/i18n';
import { Missing } from './NextVisit';

export type DotKind = 'done' | 'short' | 'now' | 'later' | 'end' | 'stop';
const DOT: Record<DotKind, string> = { done: 'border-emerald-600 bg-emerald-50 text-emerald-700', short: 'border-transparent', now: 'border-brand-deep bg-brand-deep text-white', later: 'border-line bg-white', end: 'border-line bg-white text-ink-mute', stop: 'border-line bg-page text-ink-mute' };
/** One step of a ticket, on the line that runs from joining to the end of the study. `past`: the line below it has been walked. */
export function LineStep({ kind, past, children }: { kind: DotKind; past?: boolean; children: ReactNode }) {
  return <li className={`relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 pb-5 before:absolute before:bottom-0 before:left-[0.8125rem] before:top-7 before:w-0.5 last:pb-0 last:before:hidden ${past ? 'before:bg-emerald-600' : 'before:bg-line'}`}>
    <span className={`grid h-7 w-7 place-items-center rounded-full border-2 ${DOT[kind]}`} aria-hidden={kind === 'short' ? undefined : true}>{kind === 'done' ? <Check className="h-4 w-4" /> : kind === 'now' ? <CalendarCheck className="h-4 w-4" /> : kind === 'end' ? <Flag className="h-3.5 w-3.5" /> : kind === 'stop' ? <X className="h-4 w-4" /> : kind === 'short' ? <span className="scale-150"><Missing /></span> : null}</span>
    <div className="min-w-0">{children}</div></li>;
}
/** A step that is only a word and a date. */
export const LineWord = ({ label, when }: { label: string; when?: string }) => <p className="flex min-h-[1.75rem] items-center justify-between gap-3"><span className="min-w-0 break-words font-semibold">{label}</span>{when && <span className="shrink-0 text-sm text-ink-soft">{when}</span>}</p>;

/** The ticket number, as the participant reads it out on the phone, with a button that copies it. */
export function TicketNumber({ number }: { number: string }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const [copied, setCopied] = useState(false);
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), 1600); return () => clearTimeout(t); }, [copied]);
  return <button type="button" className="inline-flex min-h-[2.75rem] items-center gap-1.5 rounded-full border border-line bg-white px-3 text-sm font-semibold tabular-nums hover:border-brand" onClick={() => { void navigator.clipboard?.writeText(number).then(() => setCopied(true), () => undefined); }} aria-label={`${number}. ${copied ? (ms ? 'Nombor tiket disalin' : z('Ticket number copied')) : (ms ? 'Salin nombor tiket' : z('Copy the ticket number'))}`} data-testid="ticket-number">{number}{copied ? <Check className="h-4 w-4 text-emerald-600" aria-hidden /> : <Copy className="h-4 w-4 text-ink-mute" aria-hidden />}</button>;
}
