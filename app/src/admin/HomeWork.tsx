import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, FolderKanban, GraduationCap, Megaphone, Plus, type LucideIcon } from 'lucide-react';
import { message, supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { curLang, dateLocale, useLang, pick, z } from '../lib/i18n';
import { notThere } from '../lib/every';
import { useInboxCount, useOpenReactions } from '../lib/inbox';
import { usePeople } from '../lib/people';
import { SEGMENTS } from '../lib/segments';
import { todayHere } from '../lib/visits';
import { WORK_COLS, dueOf, isLate, isNobodys, isSoon, stateOf, type WorkRow } from '../lib/workFigures';
import { Unread } from './words';
import ProductWatch from './ProductWatch';
import { type Kpi } from '../components/ui/dash';
import { FyCard, FyChip, HalfRing, PillBars, RowMark, StatCards, SwirlCard, type PillBar } from '../components/ui/fernly-dashboard';
import { Avatar } from '../components/ui/avatar';
import { Badge, Note, fmtDate } from '../components/ui';

const ICON: Record<string, LucideIcon> = { project: FolderKanban, event: CalendarDays, training: GraduationCap, activation: Megaphone };
/** where a piece of work is opened */
const pageOf = (x: WorkRow) => `${x.kind === 'activation' ? `/work/seg/${SEGMENTS.find(s => s.cats.includes(x.category))?.key ?? 'other'}` : x.kind === 'event' ? '/work/events' : x.kind === 'training' ? '/work/training' : '/work/projects/list'}?open=${x.id}`;
const monthName = (m: string, long: boolean) => new Date(m + '-15T00:00:00Z').toLocaleDateString(curLang() === 'en' ? 'en-GB' : dateLocale(), { month: long ? 'long' : 'short', ...(long ? { year: 'numeric' } : {}), timeZone: 'UTC' });
type Shown = Partial<Record<'work' | 'months' | 'active' | 'workload' | 'status', boolean>>;

/* The team's work on Home, laid out as the Fernly dashboard: four figures, a bar for each month, today's tasks, the projects due soonest, who is
   on what, and how much is done. Every number is counted from the records (lib/workFigures.ts, the same as on the Overview), and leads there.
   What an admin switched off on the Overview is switched off here too. `today` is the person's own list, which stands among them. */
export default function HomeWork({ today }: { today?: ReactNode }) {
  const { can, isAdmin, session } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en)); const rx = useOpenReactions(), waiting = useInboxCount(), people = usePeople(); const uid = session?.user.id ?? '';
  const [got, setGot] = useState<{ work: WorkRow[]; shown: Shown; ready: boolean } | null>(null); const [lost, setLost] = useState(''); const [again, setAgain] = useState(0);
  useEffect(() => {
    let live = true;
    void Promise.all([supabase.from('fx_items').select(WORK_COLS).neq('kind', 'product'), supabase.from('fx_content').select('key,value').in('key', ['dashboard.widgets', 'pdpa.controller'])]).then(([w, c]) => {
      if (!live) return; setLost(w.error && !notThere(w.error) ? message(w.error) : ''); if (w.error && !notThere(w.error)) return;
      const val = (k: string) => (Array.isArray(c.data) ? c.data as { key: string; value: unknown }[] : []).find(r => r.key === k)?.value as Record<string, unknown> | undefined;
      const v = val('pdpa.controller'), has = (k: string) => Boolean(String(v?.[k] ?? '').trim());
      setGot({ work: (Array.isArray(w.data) ? w.data : []) as WorkRow[], shown: (val('dashboard.widgets') ?? {}) as Shown, ready: Boolean(c.error) || (has('name') && has('address') && has('contact')) });
    });
    return () => { live = false; };
  }, [again]);
  const day = todayHere(), work = (got?.work ?? []).filter(x => x.kind !== 'product'), n = (f: (x: WorkRow) => boolean) => work.filter(f).length; const to = (s: string) => `/admin/overview?state=${s}`; const on = (k: keyof Shown) => Boolean(got) && !lost && got!.shown.work !== false && got!.shown[k] !== false;
  const isOpen = (x: WorkRow) => stateOf(x) === 'open'; const open = n(isOpen), late = n(x => isLate(x, day)), nobody = n(isNobodys), done = n(x => stateOf(x) === 'done'), stopped = n(x => stateOf(x) === 'stopped');
  const OPEN = pick('Open', 'Terbuka', '进行中'), DONE = tt('Done', 'Selesai');
  const items: Kpi[] = [{ key: 'open', label: pick('Open work', 'Kerja terbuka', '进行中的工作'), value: String(open), note: tt(`of ${work.length} in all`, `daripada ${work.length} kesemuanya`), to: to('open') }, { key: 'late', label: tt('Past the due date', 'Lewat tarikh akhir'), value: String(late), tone: late ? 'red' : undefined, to: to('late') },
    { key: 'soon', label: tt('Due in 30 days', 'Perlu disiapkan dalam 30 hari'), value: String(n(x => isSoon(x, day))), to: to('soon') }, { key: 'nobody', label: tt('Nobody on it', 'Tiada orang'), value: String(nobody), tone: nobody ? 'amber' : undefined, to: to('nobody') }];
  const byDue = (a: WorkRow, b: WorkRow) => (dueOf(a) ?? '9999').localeCompare(dueOf(b) ?? '9999'); const dueText = (x: WorkRow) => { const d = dueOf(x); return d ? fmtDate(d) : tt('No due date', 'Tiada tarikh akhir'); };
  /* last month, this one and the five after it, by the day the work is due */
  const bars: PillBar[] = Array.from({ length: 7 }, (_, i) => { const key = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 2 + i, 1)).toISOString().slice(0, 7), r = work.filter(x => dueOf(x)?.slice(0, 7) === key && stateOf(x) !== 'stopped').sort((a, b) => Number(!isOpen(a)) - Number(!isOpen(b)) || byDue(a, b));
    return { key, short: monthName(key, false), label: monthName(key, true), now: key === day.slice(0, 7), solid: r.filter(x => !isOpen(x)).length, hatched: r.filter(isOpen).length, items: r.map(x => ({ id: x.id, label: x.title, to: pageOf(x), late: isLate(x, day), note: isOpen(x) ? dueText(x) : DONE })) }; });
  const projects = work.filter(x => x.kind === 'project' && isOpen(x)).sort(byDue).slice(0, 5);
  /* each person with the piece of their open work that is due first */
  const team = Object.values(work.filter(isOpen).sort(byDue).reduce<Record<string, { id: string; x: WorkRow; n: number }>>((a, x) => { for (const id of x.assignees ?? []) if (people[id]) (a[id] ??= { id, x, n: 0 }).n++; return a; }, {})).sort((a, b) => byDue(a.x, b.x)).slice(0, 5);
  const mine = work.filter(x => isOpen(x) && (x.assignees ?? []).includes(uid)).length;
  const row = 'flex flex-wrap items-stretch gap-3 sm:gap-4 [&>*]:min-w-0';
  return (
    <section className="mt-6 grid gap-3 sm:gap-4" aria-labelledby="home-work" data-testid="home-overview">
      <div className="flex flex-wrap items-center justify-between gap-x-3"><h2 id="home-work" className="font-display text-xl font-semibold">{tt('The team\'s work', 'Kerja pasukan')}</h2>
        <Link to="/admin/overview" className="link min-h-[2.75rem] gap-1 text-sm text-brand-deep sm:min-h-0" data-testid="home-to-overview">{tt('Open the overview', 'Buka gambaran keseluruhan')}<ArrowRight className="h-4 w-4" aria-hidden /></Link></div>
      {/* the count in "Tasks for today" cannot say that it is missing: this does */}
      {rx.n === null && <Unread what={tt('The reactions to the products could not be read.', 'Tindak balas terhadap produk tidak dapat dibaca.')} why="" again={rx.again} />}
      {lost && <Unread what={tt('Not everything on this page could be read.', 'Tidak semua di halaman ini dapat dibaca.')} why={lost} again={() => setAgain(x => x + 1)} />}
      {got && !got.ready && can('content') && <Note tone="warn">{tt('Before a case study can open to patients, Content still needs the contact for data requests (an e-mail or phone number patients can write to).', 'Sebelum kajian kes boleh dibuka kepada pesakit, Kandungan masih memerlukan hubungan untuk permintaan data (e-mel atau nombor telefon yang boleh dihubungi pesakit).')}{' '}<Link to="/admin/content" className="font-semibold underline">{tt('Open Content', 'Buka Kandungan')}</Link></Note>}
      {on('work') && <StatCards items={items} testid="home-kpis" />}
      <div className={row}>
        {on('months') && <FyCard title={tt('Work due by month', 'Kerja mengikut bulan tarikh akhir')} className="grow-[5] basis-[21rem]" testid="home-months" side={<span className="flex flex-wrap gap-x-3 text-xs text-ink-soft"><span className="inline-flex items-center gap-1.5"><span className="fy-hatch h-3 w-3 rounded-full" aria-hidden />{OPEN}</span><span className="inline-flex items-center gap-1.5"><span className="fy-solid h-3 w-3 rounded-full" aria-hidden />{DONE}</span></span>}>
          <PillBars testid="month-bars" bars={bars} says={b => `${b.label}: ${tt(`${b.hatched} open, ${b.solid} done`, `${b.hatched} terbuka, ${b.solid} selesai`)}`} none={tt('Nothing is due in this month.', 'Tiada apa-apa perlu disiapkan pada bulan ini.')} more={k => tt(`${k} more on the overview`, `${k} lagi pada gambaran keseluruhan`)} /></FyCard>}
        {today && <div className="grow-[4] basis-[19rem] max-sm:order-first empty:hidden [&>*]:h-full">{today}</div>}
        {on('active') && <FyCard title={tt('Projects', 'Projek')} className="grow-[3] basis-[15rem]" testid="home-projects" side={<FyChip to="/work/projects/list?do=add" icon={Plus}>{pick('New', 'Baharu', '新建')}</FyChip>}>
          {projects.length === 0 ? <p className="text-sm text-ink-soft">{tt('No open projects.', 'Tiada projek terbuka.')}</p> : <ul className="grid gap-1">{projects.map((x, i) => <li key={x.id} className="min-w-0"><Link to={pageOf(x)} className="-mx-2 flex min-h-[2.75rem] items-center gap-3 rounded-xl px-2 py-1.5 transition hover:bg-page"><RowMark i={i} icon={ICON.project} /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{x.title}</span><span className={`block text-xs ${isLate(x, day) ? 'font-semibold text-rose-700' : 'text-ink-soft'}`}>{dueOf(x) ? `${tt('Due', 'Tarikh akhir')} ${dueText(x)}` : dueText(x)}</span></span></Link></li>)}</ul>}</FyCard>}
      </div>
      <ProductWatch />
      {(on('workload') || on('status')) && <div className={row}>
        {on('workload') && <FyCard title={tt('Who is on what', 'Siapa membuat apa')} className="grow-[5] basis-[22rem]" testid="home-team" side={<FyChip to="/team">{tt('Team', 'Pasukan')}</FyChip>}>
          {team.length === 0 ? <p className="text-sm text-ink-soft">{tt('No open work is assigned to anyone yet.', 'Belum ada kerja terbuka yang diberikan kepada sesiapa.')}</p> : <ul className="grid gap-1">{team.map(m => <li key={m.id} className="min-w-0"><Link to={pageOf(m.x)} className="-mx-2 flex min-h-[2.75rem] items-center gap-3 rounded-xl px-2 py-1.5 transition hover:bg-page"><Avatar name={people[m.id].name} avatar={people[m.id].avatar} size={38} />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{people[m.id].name}</span><span className="block truncate text-xs text-ink-soft">{m.x.title}{m.n > 1 ? ` · ${tt(`${m.n - 1} more`, `${m.n - 1} lagi`)}` : ''}</span></span>
            <span className="shrink-0"><Badge tone={isLate(m.x, day) ? 'red' : isSoon(m.x, day) ? 'amber' : 'blue'}>{isLate(m.x, day) ? tt('Late', 'Lewat') : isSoon(m.x, day) ? tt('Due soon', 'Hampir tarikh akhir') : OPEN}</Badge></span></Link></li>)}</ul>}</FyCard>}
        {on('status') && <FyCard title={tt('Progress', 'Kemajuan')} className="grow-[4] basis-[18rem]" testid="home-progress"><HalfRing parts={[{ label: DONE, n: done, fill: 'solid' }, { label: OPEN, n: open, fill: 'hatch' }, { label: tt('On hold or stopped', 'Ditangguh atau dihentikan'), n: stopped, fill: 'deep' }]} value={work.length ? `${Math.round(done / work.length * 100)}%` : '0%'} under={tt('of the work is done', 'kerja telah selesai')} says={`${DONE} ${done}, ${OPEN} ${open}, ${tt('On hold or stopped', 'Ditangguh atau dihentikan')} ${stopped}`} /></FyCard>}
        {isAdmin ? <SwirlCard className="grow-[3] basis-[15rem]" testid="home-waiting" title={tt('Waiting for you', 'Menunggu anda')} value={waiting} note={waiting ? tt(waiting === 1 ? 'thing needs your decision' : 'things need your decision', 'perkara memerlukan keputusan anda') : tt('Nothing needs your decision.', 'Tiada apa-apa memerlukan keputusan anda.')} to="/admin/inbox" go={tt('Open the list', 'Buka senarai')} />
          : <SwirlCard className="grow-[3] basis-[15rem]" testid="home-mine" title={tt('My work', 'Kerja saya')} value={mine} note={mine ? tt(mine === 1 ? 'open piece of work has your name on it' : 'open pieces of work have your name on them', 'kerja terbuka atas nama anda') : tt('No open work has your name on it.', 'Tiada kerja terbuka atas nama anda.')} to="/calendar" go={tt('Open my calendar', 'Buka kalendar saya')} />}
      </div>}
    </section>
  );
}
