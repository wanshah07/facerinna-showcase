import { CalendarClock, CheckCircle2 } from 'lucide-react';
import { useLang, z } from '../lib/i18n';
import { visitDate, visitName } from '../lib/instruments';
import { nextVisit, todayHere } from '../lib/visits';
import { fmtDate } from './ui';

/** "today", "tomorrow", "in 14 days" */
export function inDays(n: number, ms: boolean): string {
  if (n <= 0) return ms ? 'hari ini' : z('today');
  if (n === 1) return ms ? 'esok' : z('tomorrow');
  return ms ? `${n} hari lagi` : z(`in ${n} days`);
}

/** The next visit of one ticket, where it cannot be missed: the day, the date, how far away it is, and every visit in
    order. It works itself out from the days of the study and Day 0 of the ticket, so nobody has to add it. When a study
    has a single visit there is no next one, and the team is told how to add more. */
export default function NextVisit({ visits, startedOn, status, who, jump }: { visits: number[] | null | undefined; startedOn: string; status: string; who: 'participant' | 'clinic' | 'team'; jump?: string }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  if (status === 'withdrawn' || status === 'declined' || status === 'completed') return null;
  const days = [...new Set(visits?.length ? visits : [0])].sort((a, b) => a - b); const today = todayHere(); const nv = nextVisit(days, startedOn, today); const last = days[days.length - 1];
  return (
    <section className={`min-w-0 rounded-2xl border-2 p-4 ${nv ? 'border-brand bg-brand-soft' : 'border-line bg-page'}`} data-testid="next-visit" data-day={nv ? nv.day : ''} aria-label={tt('Next visit', 'Lawatan seterusnya')}>
      <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-brand-deep"><CalendarClock className="h-5 w-5 shrink-0" aria-hidden />{tt('Next visit', 'Lawatan seterusnya')}</p>
      {nv ? <>
        <p className="mt-1 break-words font-display text-2xl font-semibold text-ink">{visitName(nv.day, ms)} · {fmtDate(nv.on)}</p>
        <p className="mt-0.5 font-semibold text-ink" data-in>{inDays(nv.days, ms)}</p>
        <p className="mt-1 text-sm text-ink-soft">{nv.days === 0 ? (who === 'participant' ? tt('Fill in your forms and add your photo on this ticket today.', 'Isi borang anda dan tambah gambar anda pada tiket ini hari ini.') : tt('Fill in the assessor forms on this record today.', 'Isi borang penilai pada rekod ini hari ini.')) : who === 'participant' ? tt('On that day, fill in your forms and add your photo on this ticket.', 'Pada hari itu, isi borang anda dan tambah gambar anda pada tiket ini.') : tt('On that day, fill in the assessor forms on this record.', 'Pada hari itu, isi borang penilai pada rekod ini.')}</p>
      </> : <p className="mt-1 text-ink" data-none>{days.length === 1
        ? tt('This study has one visit only, so there is no next one.', 'Kajian ini mempunyai satu lawatan sahaja, jadi tiada lawatan seterusnya.')
        : `${tt('The last visit day has passed', 'Hari lawatan terakhir telah berlalu')}: ${visitName(last, ms)}, ${fmtDate(visitDate(startedOn, last) ?? startedOn)}.`}</p>}
      {days.length === 1 && who === 'team' && <p className="mt-1 text-sm text-ink-soft" data-testid="one-visit-help">{tt('To have one, press Edit on the case study and choose a visit template such as Day 0, 14, 28.', 'Untuk menambahnya, tekan Sunting pada kajian kes dan pilih templat lawatan seperti Hari 0, 14, 28.')}</p>}
      {days.length > 1 && <ol className="mt-3 flex flex-wrap gap-1.5 text-sm" aria-label={tt('Visits', 'Lawatan')}>{days.map(d => { const on = visitDate(startedOn, d); const past = Boolean(on && on < today), now = d === nv?.day; return (
        <li key={d} aria-current={now ? 'step' : undefined} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-semibold ${now ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white text-ink-soft'}`}>{past && <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-label={tt('day passed', 'hari telah berlalu')} />}{visitName(d, ms)}</li>); })}</ol>}
      {jump && <button type="button" className="mt-2 min-h-[2.75rem] font-semibold text-brand-deep underline-offset-2 hover:underline" onClick={() => document.getElementById(jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{tt('Go to the visits and forms', 'Pergi ke lawatan dan borang')}</button>}
    </section>
  );
}
