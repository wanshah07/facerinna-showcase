import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useLang, z } from '../lib/i18n';
import { visitName } from '../lib/instruments';
import { apptTime } from '../lib/clinicDay';
import { todayHere } from '../lib/visits';
import { toFill, useClinicWork } from '../lib/clinicWork';
import { Badge, Note, fmtDate } from './ui';
import { type Kpi } from './ui/dash';
import { FyCard, PillBars, StatCards, type PillBar } from './ui/fernly-dashboard';
import { curLang, dateLocale } from '../lib/i18n';

/** Today at the clinic, on the doctor's or assessor's Home: four figures, each leading to those patients on My patients, and who comes
    today, at what time, with the forms still to fill in. Everybody else is on My patients and nowhere else. The patients are those of
    their own clinic; nothing of another clinic is ever sent here. */
export default function ClinicToDo() {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en)); const { work, lost, again } = useClinicWork();
  if (lost) return <Note tone="error">{tt('The patients of your clinic could not be read just now, so somebody may be waiting.', 'Pesakit klinik anda tidak dapat dibaca buat masa ini, jadi mungkin ada yang menunggu.')} <button type="button" className="font-semibold underline" onClick={again}>{tt('Try again', 'Cuba lagi')}</button></Note>;
  if (!work || !work.all) return null;
  const fill = toFill(work), forms = fill.reduce((n, j) => n + j.left, 0); const to = (s: string) => `/doctor/patients?show=${s}`;
  const kpis: Kpi[] = [
    { key: 'today', label: tt('Today', 'Hari ini'), value: String(work.today.length), to: to('today') },
    { key: 'forms', label: tt('Forms to fill in', 'Borang untuk diisi'), value: String(forms), tone: forms ? 'amber' : undefined, note: forms ? (ms ? `untuk ${fill.length} pesakit` : z(`for ${fill.length} ${fill.length === 1 ? 'patient' : 'patients'}`)) : undefined, to: to('forms') },
    { key: 'soon', label: tt('In the next 7 days', 'Dalam 7 hari akan datang'), value: String(work.soon.length), to: to('soon') },
    { key: 'patients', label: tt('Patients', 'Pesakit'), value: String(work.live), note: work.all > work.live ? `${work.all} ${tt('in all', 'kesemuanya')}` : undefined, to: '/doctor/patients' }];
  /* today and the seven days after it, the same visits as the figures above them */
  const day = todayHere(), IN = tt('Forms in', 'Borang lengkap'), LEFT = tt('Forms to fill in', 'Borang untuk diisi');
  const bars: PillBar[] = Array.from({ length: 8 }, (_, i) => { const key = new Date(Date.parse(day + 'T00:00:00Z') + i * 864e5).toISOString().slice(0, 10), l = i ? work.soon.filter(j => j.on === key) : work.today; const say = (o: Intl.DateTimeFormatOptions) => new Date(key + 'T00:00:00Z').toLocaleDateString(curLang() === 'en' ? 'en-GB' : dateLocale(), { ...o, timeZone: 'UTC' });
    return { key, short: say({ weekday: 'short' }), label: `${say({ weekday: 'long' })}, ${fmtDate(key)}`, now: i === 0, solid: l.filter(j => !j.left).length, hatched: l.filter(j => j.left).length, items: l.map(j => ({ id: j.p.id, label: `${j.p.full_name} · ${visitName(j.day, ms)}`, note: j.at ? apptTime(j.at) : tt('no time', 'tiada masa'), to: `/doctor/patients?open=${j.p.id}` })) }; });
  return (
    <section className="grid grid-cols-1 gap-3 sm:gap-4 [&>*]:min-w-0" data-testid="clinic-todo"><h2 className="flex flex-wrap items-baseline gap-x-2 font-display text-xl font-semibold">{tt('Today at your clinic', 'Hari ini di klinik anda')}<span className="font-sans text-sm font-normal text-ink-soft">{fmtDate(todayHere())}</span></h2>
      <StatCards items={kpis} testid="clinic-kpis" />
      <div className="flex flex-wrap items-stretch gap-3 sm:gap-4 [&>*]:min-w-0">
      <FyCard title={tt('Today and the next 7 days', 'Hari ini dan 7 hari akan datang')} side={<span className="flex flex-wrap gap-x-3 text-xs text-ink-soft"><span className="inline-flex items-center gap-1.5"><span className="fy-hatch h-3 w-3 rounded-full" aria-hidden />{LEFT}</span><span className="inline-flex items-center gap-1.5"><span className="fy-solid h-3 w-3 rounded-full" aria-hidden />{IN}</span></span>} className="grow-[5] basis-[22rem]" testid="clinic-week"><PillBars testid="week-bars" bars={bars} says={b => `${b.label}: ${tt(`${b.items.length} ${b.items.length === 1 ? 'visit' : 'visits'}`, `${b.items.length} lawatan`)}${b.hatched ? `, ${LEFT}: ${b.hatched}` : ''}`} none={tt('Nobody comes on this day.', 'Tiada sesiapa datang pada hari ini.')} more={n => tt(`${n} more under My patients`, `${n} lagi di bawah Pesakit saya`)} /></FyCard>
      <FyCard className="grow-[6] basis-[24rem]" title={tt('Who comes today', 'Siapa datang hari ini')} side={work.today.length > 0 && <Badge tone="blue">{work.today.length}</Badge>}>
        {work.today.length === 0 ? <p className="text-sm text-ink-mute">{tt('Nobody comes today.', 'Tiada sesiapa datang hari ini.')}</p> : <ul className="-mx-3 divide-y divide-line" data-todo-group="today">{work.today.map(j => (
          <li key={j.p.id} className="min-w-0"><Link to={`/doctor/patients?open=${j.p.id}`} className="flex min-h-[2.75rem] items-center gap-3 px-3 py-2 text-sm transition hover:bg-brand-soft/50" data-todo={j.p.ticket}>
            <span className="w-16 shrink-0 font-semibold tabular-nums text-brand-deep">{j.at ? apptTime(j.at) : <span className="font-normal text-ink-mute">{tt('no time', 'tiada masa')}</span>}</span>
            <span className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-3"><span className="block min-w-0"><span className="block break-words font-semibold">{j.p.full_name}</span><span className="block break-words text-xs text-ink-soft">{j.p.ticket} · {visitName(j.day, ms)}</span></span>
              <span className={`block shrink-0 text-xs ${j.left ? 'font-semibold text-amber-800' : 'text-emerald-700'}`}>{j.left ? (ms ? `${j.left} borang penilai belum diisi` : z(`${j.left} assessor ${j.left === 1 ? 'form' : 'forms'} to fill in`)) : tt('All assessor forms are in', 'Semua borang penilai telah diisi')}</span></span>
            <ArrowRight className="h-4 w-4 shrink-0 text-brand-deep" aria-hidden /></Link></li>))}</ul>}</FyCard></div>
    </section>
  );
}
