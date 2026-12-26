import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarHeart, ChevronLeft, ChevronRight } from 'lucide-react';
import { curLang, dateLocale, useLang, z } from '../lib/i18n';
import { useMyDates, type DayThing } from '../lib/myDay';
import { todayHere } from '../lib/visits';
import { FyCard, FyChip } from './ui/fernly-dashboard';
import { Failed } from './ui';

const DOT: Record<DayThing['tone'], string> = { visit: 'bg-brand', work: 'bg-violet-500', late: 'bg-rose-500', event: 'bg-amber-500' };
const loc = () => (curLang() === 'en' ? 'en-GB' : dateLocale());
const say = (day: string, o: Intl.DateTimeFormatOptions) => new Date(`${day}T00:00:00Z`).toLocaleDateString(loc(), { ...o, timeZone: 'UTC' });
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The month on Home, for everybody: a dot on each day that has something of theirs (a visit, work that is due, an event), the list of the
    day that is pressed, and what comes next. The same dates as the Calendar page, where the notes are written. */
export default function HomeCalendar() {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en)); const { dates, lost, again: again } = useMyDates(ms); const today = todayHere();
  const [month, setMonth] = useState(today.slice(0, 7)), [day, setDay] = useState(today);
  const by = useMemo(() => (dates ?? []).reduce<Record<string, DayThing[]>>((a, d) => { (a[d.day] ??= []).push(d); return a; }, {}), [dates]);
  if (!dates) return null;
  const first = new Date(`${month}-01T00:00:00Z`), lead = (first.getUTCDay() + 6) % 7, days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => iso(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1 - lead + i))));
  const go = (n: number) => setMonth(iso(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + n, 1))).slice(0, 7));
  const here = by[day] ?? [], soon = dates.filter(d => d.day > today).slice(0, 4); const week = Array.from({ length: 7 }, (_, i) => say(iso(new Date(Date.UTC(2026, 0, 5 + i))), { weekday: 'short' }));
  const row = (d: DayThing, date: boolean) => <li key={d.id} className="min-w-0"><Link to={d.to} className="-mx-2 flex min-h-[2.75rem] items-center gap-3 rounded-xl px-2 py-1.5 transition hover:bg-page"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[d.tone]}`} aria-hidden /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{d.label}</span><span className="block truncate text-xs text-ink-soft">{date ? say(d.day, { weekday: 'short', day: 'numeric', month: 'short' }) : ''}{date && d.note ? ' · ' : ''}{d.note}</span></span><ArrowUpRight className="h-4 w-4 shrink-0 text-ink-mute" aria-hidden /></Link></li>;
  const round = 'grid h-11 w-11 place-items-center rounded-full bg-page text-ink-soft transition hover:bg-brand-soft hover:text-brand-deep lg:h-9 lg:w-9';
  return (
    <FyCard className="mt-6" testid="home-calendar" title={<span className="inline-flex items-center gap-2"><CalendarHeart className="h-5 w-5 text-brand-deep" aria-hidden />{tt('Calendar', 'Kalendar')}</span>} side={<FyChip to="/calendar">{tt('Open the calendar', 'Buka kalendar')}</FyChip>}>
      {lost && <div className="mb-4" data-testid="dates-lost"><Failed what={tt('Not all of your dates could be read.', 'Tidak semua tarikh anda dapat dibaca.')} again={again} /></div>}
      <div className="grid gap-x-8 gap-y-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="mb-2 flex items-center justify-between gap-2"><p className="font-display text-lg font-semibold" aria-live="polite" data-month={month}>{say(`${month}-01`, { month: 'long', year: 'numeric' })}</p>
            <span className="flex items-center gap-1.5">{month !== today.slice(0, 7) && <button type="button" className="min-h-[2.75rem] rounded-full px-3 text-sm font-semibold text-brand-deep hover:bg-brand-soft lg:min-h-[2.25rem]" onClick={() => { setMonth(today.slice(0, 7)); setDay(today); }}>{tt('Today', 'Hari ini')}</button>}
              <button type="button" className={round} onClick={() => go(-1)} aria-label={tt('Previous month', 'Bulan sebelumnya')}><ChevronLeft className="h-5 w-5" aria-hidden /></button><button type="button" className={round} onClick={() => go(1)} aria-label={tt('Next month', 'Bulan seterusnya')}><ChevronRight className="h-5 w-5" aria-hidden /></button></span></div>
          <div className="grid grid-cols-7 gap-1 text-center" aria-hidden>{week.map(d => <span key={d} className="py-1 text-xs font-semibold uppercase tracking-wide text-ink-mute">{d}</span>)}</div>
          <div className="grid grid-cols-7 gap-1">{cells.map(c => { const things = by[c] ?? [], out = c.slice(0, 7) !== month, on = c === day, now = c === today; return (
            <button key={c} type="button" onClick={() => setDay(c)} aria-pressed={on} data-day={c} data-n={things.length} aria-label={`${say(c, { weekday: 'long', day: 'numeric', month: 'long' })}${now ? `, ${tt('today', 'hari ini')}` : ''}, ${things.length}`}
              className={`flex h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl text-sm transition ${on ? 'bg-brand-soft ring-2 ring-brand-deep' : out ? 'hover:bg-page' : 'bg-page hover:bg-brand-soft/70'}`}>
              <span className={`grid h-6 min-w-[1.5rem] place-items-center rounded-full px-1 font-semibold tabular-nums ${now ? 'fy-solid text-white' : out ? 'text-ink-mute' : ''}`}>{Number(c.slice(8))}</span>
              <span className="flex h-1.5 gap-0.5" aria-hidden>{[...new Set(things.map(t => t.tone))].slice(0, 3).map(t => <span key={t} className={`h-1.5 w-1.5 rounded-full ${DOT[t]}`} />)}</span></button>); })}</div>
        </div>
        <div className="grid min-w-0 content-start gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <section className="min-w-0" aria-live="polite" data-testid="home-day"><h4 className="mb-1 text-sm font-bold uppercase tracking-wide text-ink-mute">{day === today ? tt('Today', 'Hari ini') : say(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h4>
            {here.length ? <ul className="grid">{here.map(d => row(d, false))}</ul> : <p className="text-sm text-ink-soft">{lost ? tt('Not known: not everything could be read.', 'Tidak diketahui: tidak semuanya dapat dibaca.') : tt('Nothing is planned on this day.', 'Tiada apa-apa dirancang pada hari ini.')}</p>}</section>
          <section className="min-w-0" data-testid="home-soon"><h4 className="mb-1 text-sm font-bold uppercase tracking-wide text-ink-mute">{tt('Coming up', 'Akan datang')}</h4>
            {soon.length ? <ul className="grid">{soon.map(d => row(d, true))}</ul> : <p className="text-sm text-ink-soft">{lost ? tt('Not known: not everything could be read.', 'Tidak diketahui: tidak semuanya dapat dibaca.') : tt('Nothing is planned after today.', 'Tiada apa-apa dirancang selepas hari ini.')}</p>}</section>
        </div>
      </div>
    </FyCard>
  );
}
