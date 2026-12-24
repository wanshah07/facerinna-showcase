import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock, CheckCircle2, CircleDashed } from 'lucide-react';
import { useLang, z } from '../lib/i18n';
import { visitName } from '../lib/instruments';
import { apptTime, type Appointment } from '../lib/clinicDay';
import { todayHere, visitOn, type NextUp } from '../lib/visits';
import type { MyTicket } from '../lib/types';
import { Badge, fmtDate } from './ui';
import { type Kpi } from './ui/dash';
import { FyCard, StatCards } from './ui/fernly-dashboard';
import { inDays } from './NextVisit';

/** A participant's Home, laid out as the clinic's is: four figures, then every visit of their study with its day. All of it from their own
    tickets; what there is to do now is counted by "Do this now" above it (`todo`), so the two never disagree. */
export default function MyStudyDay({ tickets, times, next, todo }: { tickets: MyTicket[]; times: Appointment[]; next: NextUp | null; todo: number }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en)); const today = todayHere();
  const visits = tickets.flatMap(t => { const mine = times.filter(x => x.enrolment_id === t.id); return [...new Set(t.visits?.length ? t.visits : [0])].sort((a, b) => a - b).map(day => ({ t, day, on: visitOn(t.started_on ?? t.consented_at?.slice(0, 10), day, mine), at: mine.find(x => x.visit === day)?.starts_at })); });
  const reached = visits.filter(v => v.on && v.on <= today).length;
  const kpis: Kpi[] = [
    { key: 'todo', label: tt('To do now', 'Perlu dibuat sekarang'), value: String(todo), note: todo ? tt('forms and photos of your visit', 'borang dan gambar lawatan anda') : tt('Nothing is waiting for you.', 'Tiada apa-apa menunggu anda.'), to: '/my' },
    { key: 'next', label: tt('Days to your next visit', 'Hari ke lawatan seterusnya'), value: next ? String(next.days) : '-', note: next ? `${visitName(next.day, ms)} · ${fmtDate(next.on)}` : tt('No visit is planned.', 'Tiada lawatan dirancang.'), to: '/calendar' },
    { key: 'visits', label: tt('Visit days reached', 'Hari lawatan yang telah tiba'), value: `${reached} / ${visits.length}`, to: '/my' },
    { key: 'tickets', label: tt('My tickets', 'Tiket saya'), value: String(tickets.length), to: '/my' }];
  return (
    <section className="mt-6 grid grid-cols-1 gap-3 sm:gap-4 [&>*]:min-w-0" data-testid="my-study-day"><h2 className="flex flex-wrap items-baseline gap-x-2 font-display text-xl font-semibold">{tt('Your study today', 'Kajian anda hari ini')}<span className="font-sans text-sm font-normal text-ink-soft">{fmtDate(today)}</span></h2>
      <StatCards items={kpis} testid="my-kpis" />
      <FyCard title={tt('Your visits', 'Lawatan anda')} testid="my-visit-list" side={<Badge tone="blue">{reached} / {visits.length}</Badge>}>
        <ul className="-mx-2 grid sm:grid-cols-2 xl:grid-cols-3">{visits.map(v => { const past = Boolean(v.on && v.on < today), now = v.on === today, days = v.on ? Math.round((Date.parse(v.on) - Date.parse(today)) / 864e5) : null; const Icon = past ? CheckCircle2 : now ? CalendarClock : CircleDashed; return (
          <li key={`${v.t.id}:${v.day}`} className="min-w-0"><Link to="/my" className="flex min-h-[2.75rem] items-center gap-3 rounded-xl px-2 py-2 text-sm transition hover:bg-page" data-my-visit={v.day}>
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${now ? 'fy-solid text-white' : past ? 'bg-emerald-50 text-emerald-700' : 'bg-brand-soft text-brand-deep'}`} aria-hidden><Icon className="h-[1.125rem] w-[1.125rem]" /></span>
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{visitName(v.day, ms)}{tickets.length > 1 ? ` · ${v.t.ticket}` : ''}</span>
              <span className="block truncate text-xs text-ink-soft">{v.on ? `${fmtDate(v.on)}${v.at ? `, ${apptTime(v.at)}` : ''}` : tt('Date not set', 'Tarikh belum ditetapkan')}{days !== null && days >= 0 ? ` · ${inDays(days, ms)}` : ''}</span></span>
            <ArrowRight className="h-4 w-4 shrink-0 text-ink-mute" aria-hidden /></Link></li>); })}</ul>
      </FyCard>
    </section>
  );
}
