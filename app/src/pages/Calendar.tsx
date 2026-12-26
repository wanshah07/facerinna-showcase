import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { TearOffCalendar, type CalendarNotes, type CalendarWords, type MarkTone } from '@/components/ui/tear-off-calendar';
import { Note, Page, Spinner, Failed } from '../components/ui';
import { dateLocale, useLang, z } from '../lib/i18n';
import { marksOf, useDayNotes, useMyDates } from '../lib/myDay';
import { toast } from '../lib/toast';
import { todayHere } from '../lib/visits';
import { useAuth } from '../auth/AuthProvider';
import { useDoctor } from '../lib/doctor';

const DOT: Record<MarkTone, string> = { visit: 'bg-brand', work: 'bg-violet-500', late: 'bg-rose-500', event: 'bg-amber-500' };
const long = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
function words(ms: boolean): CalendarWords {
  return ms ? { note: 'Nota', write: 'Tulis nota…', sheet: n => `Helaian ${n}/12`, goTo: 'Pergi ke', noteIs: 'Nota', empty: 'kosong', pin: 'Pin nota', pull: 'Tarik untuk mengoyak', forDay: 'Hari ini dalam kalendar', color: 'Warna nota', colors: { yellow: 'kuning', pink: 'merah jambu', mint: 'hijau pudina', sky: 'biru langit' }, remove: 'Buang nota', cancel: 'Batal', save: 'Simpan', close: 'Tutup', today: 'Hari ini', pinned: n => `${n} dipin`, pinnedNotes: 'Nota yang dipin', none: m => `Belum ada nota pada bulan ${m}.`, more: n => `+${n} lagi`, editOn: d => `Ubah nota: ${d}`, pinOn: d => `Pin nota: ${d}`, putBack: 'Letak semula helaian sebelum ini', tearOff: 'Koyak bulan ini', open: 'Buka' }
    : { note: z('Note'), write: z('Write a note…'), sheet: n => z(`Sheet ${n}/12`), goTo: z('Go to'), noteIs: z('Note'), empty: z('empty'), pin: z('Pin a note'), pull: z('Pull to tear off'), forDay: z('This day'), color: z('Note colour'), colors: { yellow: z('yellow'), pink: z('pink'), mint: z('mint'), sky: z('sky blue') }, remove: z('Remove note'), cancel: z('Cancel'), save: z('Save'), close: z('Close'), today: z('Today'), pinned: n => z(`${n} pinned`), pinnedNotes: z('Pinned notes'), none: m => z(`Nothing pinned in ${m} yet.`), more: n => z(`+${n} more`), editOn: d => `${z('Edit the note')}: ${d}`, pinOn: d => `${z('Pin a note')}: ${d}`, putBack: z('Put the last sheet back'), tearOff: z('Tear off this month'), open: z('Open') };
}

/** The person's calendar: the dates the portal keeps that concern them, and notes only they can read. */
export default function Calendar() {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en)); const { isStaff } = useAuth(); const { isDoctor } = useDoctor();
  const { dates, lost, again: askDates } = useMyDates(ms); const { notes, failed, save, again } = useDayNotes(); const today = todayHere(); const [day, setDay] = useState(today); const w = useMemo(() => words(ms), [ms, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = useMemo(() => new Date(`${today}T12:00:00`), [today]); const marks = useMemo(() => marksOf(dates ?? []), [dates]);
  const changed = (next: CalendarNotes) => { const had = notes ?? {}; const key = [...new Set([...Object.keys(had), ...Object.keys(next)])].find(k => JSON.stringify(had[k] ?? null) !== JSON.stringify(next[k] ?? null)); if (!key) return;
    const n = next[key]; if (n && !n.text.trim()) { if (had[key]) void save(key, null); return; }
    void save(key, n ?? null).then(ok => (ok ? toast('success', n ? tt('Note pinned', 'Nota dipin') : tt('Note removed', 'Nota dibuang'), long(key)) : toast('error', tt('The note was not saved', 'Nota tidak disimpan'), tt('Check your connection, then try again.', 'Semak sambungan anda, kemudian cuba lagi.')))); };
  const here = (dates ?? []).filter(d => d.day === day); const soon = (dates ?? []).filter(d => d.day > today).slice(0, 6); const kinds = isStaff ? (['work', 'late', 'event'] as MarkTone[]) : (['visit'] as MarkTone[]);
  const KIND: Record<MarkTone, string> = { visit: tt('Visit', 'Lawatan'), work: tt('Due date', 'Tarikh akhir'), late: tt('Overdue', 'Lewat'), event: tt('Event', 'Acara') };
  const row = (d: typeof here[number], date = false) => <li key={d.id}><Link to={d.to} className="flex min-h-[2.75rem] min-w-0 items-center gap-3 rounded-xl border border-line bg-white px-3 py-2 transition hover:border-brand" data-thing={d.id}><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[d.tone]}`} aria-hidden /><span className="min-w-0 flex-1 break-words"><span className="block font-semibold leading-snug">{d.label}</span><span className="block text-sm text-ink-soft">{date ? `${long(d.day)}${d.note ? ` · ${d.note}` : ''}` : d.note || KIND[d.tone]}</span></span><ArrowUpRight className="h-4 w-4 shrink-0 text-ink-mute" aria-hidden /></Link></li>;
  return (
    <Page title={tt('Calendar', 'Kalendar')} aside={<ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft" aria-label={tt('What the dots mean', 'Maksud titik')}>{kinds.map(k => <li key={k} className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${DOT[k]}`} aria-hidden />{KIND[k]}</li>)}</ul>}>
      <p className="mb-4 max-w-3xl text-sm text-ink-soft">{isDoctor ? tt('The visits of your clinic\'s patients, and your own notes. Only you can read your notes.', 'Lawatan pesakit klinik anda, dan nota anda sendiri. Hanya anda boleh membaca nota anda.') : isStaff ? tt('What you are on and when it is due, the events, and your own notes. Only you can read your notes.', 'Kerja anda dan tarikh akhirnya, acara, dan nota anda sendiri. Hanya anda boleh membaca nota anda.') : tt('Your visits, and your own notes. Only you can read your notes.', 'Lawatan anda, dan nota anda sendiri. Hanya anda boleh membaca nota anda.')}</p>
      {lost && <div className="mb-4" data-testid="dates-lost"><Failed what={tt('Not all of your dates could be read.', 'Tidak semua tarikh anda dapat dibaca.')} again={askDates} /></div>}
      {failed && <div className="mb-4"><Note tone="error">{tt('Your notes could not be read.', 'Nota anda tidak dapat dibaca.')} <button type="button" className="font-semibold underline" onClick={again}>{tt('Try again', 'Cuba lagi')}</button></Note></div>}
      {!dates || (notes === undefined && !failed) ? <Spinner label={tt('Loading', 'Memuatkan')} /> : (
        <div className="-mx-4 grid items-start gap-5 overflow-x-clip px-4 sm:-mx-6 sm:px-6 2xl:grid-cols-[minmax(0,65rem)_minmax(18rem,1fr)]">
          <TearOffCalendar key={lang} words={w} locale={dateLocale()} weekStartsOn={1} today={now} notes={notes ?? {}} onNotesChange={changed} marks={marks} onDaySelect={setDay} canPin={notes !== null && !failed} data-testid="calendar" />
          <div className="grid min-w-0 gap-5 sm:grid-cols-2 2xl:grid-cols-1">
            <section className="min-w-0" aria-live="polite" data-testid="day-list"><h2 className="mb-2 font-display text-lg font-semibold">{day === today ? `${tt('Today', 'Hari ini')}, ${long(day)}` : long(day)}</h2>
              {notes?.[day] && <p className="mb-2 break-words rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{notes[day].text}</p>}
              {here.length ? <ul className="grid gap-2">{here.map(d => row(d))}</ul> : <p className="text-sm text-ink-soft">{lost ? tt('Not known: not everything could be read.', 'Tidak diketahui: tidak semuanya dapat dibaca.') : tt('Nothing is planned on this day.', 'Tiada apa-apa dirancang pada hari ini.')}</p>}</section>
            <section className="min-w-0" data-testid="soon-list"><h2 className="mb-2 font-display text-lg font-semibold">{tt('Coming up', 'Akan datang')}</h2>
              {soon.length ? <ul className="grid gap-2">{soon.map(d => row(d, true))}</ul> : <p className="text-sm text-ink-soft">{lost ? tt('Not known: not everything could be read.', 'Tidak diketahui: tidak semuanya dapat dibaca.') : tt('Nothing is planned after today.', 'Tiada apa-apa dirancang selepas hari ini.')}</p>}</section>
          </div>
        </div>)}
    </Page>
  );
}
