import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { message } from '../lib/supabase';
import { every, notThere } from '../lib/every';
import { dateLocale, two } from '../lib/i18n';
import { useForms } from '../lib/forms';
import { useDirectory } from '../lib/doctor';
import { formAt, visitName } from '../lib/instruments';
import { nextVisit, photoVisit, todayHere, visitOn } from '../lib/visits';
import { useAppointments } from '../lib/clinicDay';
import { SKIN, skinText } from '../lib/joinForm';
import { noteView } from '../lib/recordTrail';
import { ENROL_STATUSES, type Enrolment, type Study } from '../lib/types';
import { Badge, Empty, Spinner, STATUS_TONE, fmtDate } from '../components/ui';
import { C1, C2, Columns, KpiStrip, Legend, Panel, Pick, Progress, Ranking, Tabs, type Kpi } from '../components/ui/dash';
import { Unread, useTt } from './words';

/* The dashboard of the case studies, for the people who manage them. Everything on it is counted here from the rows this
   person may read anyway, with the same filters for every figure. Test tickets are left out unless they are asked for, and
   then it says so. Nothing on it is typed, and a running figure is called one: the tests stand in the study report. */
interface Mark { enrolment_id: string; visit: number; instrument: string; rater: string; total: number | null; done_on: string }
interface Rx { enrolment_id: string; status: string; opened_at: string }
interface Shot { enrolment_id: string; visit: number | null; caption: string; kind: string }
type Row = Pick<Enrolment, 'id' | 'ticket' | 'study_id' | 'status' | 'is_test' | 'gender' | 'birth_year' | 'skin_type' | 'products' | 'consented_at' | 'started_on' | 'stop_intent_at' | 'clinic_name'>;
interface All { people: Row[]; marks: Mark[]; rx: Rx[]; shots: Shot[]; clinic: Map<string, string> }
/** a table that has not been made yet is empty; one that could not be read stops the dashboard, or it would say 0 open reactions */
const none = (e: unknown) => { if (notThere(e)) return []; throw e; };
const month = (iso: string) => new Date(iso.length === 10 ? iso + 'T00:00:00+08:00' : iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).slice(0, 7);
const monthsBack = (last: string, n: number) => Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5)) - n + i, 1)); return d.toISOString().slice(0, 7); });
const AGES = [['18-29', 18, 29], ['30-39', 30, 39], ['40-49', 40, 49], ['50+', 50, 200]] as const;
const NONE = { records: 'real', study: '', clinic: '', status: '', product: '', gender: '', age: '', skin: '', month: '', span: '12', measure: 'people' };
type Filter = typeof NONE;
const GONE = ['declined', 'withdrawn'], TAKING = ['accepted', 'active'];

/** `stamp` changes when a record opened from here was saved: the figures and the list are then read again. */
export default function StudyDashboard({ studies, stamp = 0, onOpen, onStudy }: { studies: Study[]; stamp?: number; onOpen: (id: string, study: string) => Promise<void>; onStudy: (id: string) => void }) {
  const { tt, ms } = useTt(); const { forms, asked } = useForms(); const dir = useDirectory(); const times = useAppointments(null);
  const [all, setAll] = useState<All | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [more, setMore] = useState(false); const [f, setF] = useState<Filter>(NONE); const [view, setView] = useState<'main' | 'change' | 'follow'>('main');
  const load = useCallback(async () => {
    setBusy(true); setErr('');
    try {
      const [people, marks, rx, shots, links] = await Promise.all([
        every<Row>('fx_enrolments', 'id,ticket,study_id,status,is_test,gender,birth_year,skin_type,products,consented_at,started_on,stop_intent_at,clinic_name', 'id'),
        every<Mark>('fx_assessments', 'enrolment_id,visit,instrument,rater,total,done_on', 'id'), every<Rx>('fx_reactions', 'enrolment_id,status,opened_at', 'id').catch(none),
        every<Shot>('fx_uploads', 'enrolment_id,visit,caption,kind', 'id').catch(none), every<{ enrolment_id: string; clinic_id: string }>('fx_enrolment_clinic', 'enrolment_id,clinic_id', 'enrolment_id').catch(none)]);
      setAll({ people, marks, rx, shots, clinic: new Map(links.map(l => [l.enrolment_id, l.clinic_id])) });
    } catch (e) { setErr(message(e)); }
    setBusy(false);
  }, []);
  useEffect(() => { void load(); }, [load, stamp]);

  const today = todayHere(), nowMonth = today.slice(0, 7), year = Number(today.slice(0, 4)); const set = (k: keyof Filter) => (v: string) => setF(o => ({ ...o, [k]: v }));
  const studyOf = useMemo(() => new Map(studies.map(s => [s.id, s])), [studies]);
  const clinicName = useCallback((id: string) => dir?.clinics.find(c => c.id === id)?.name ?? tt('Clinic', 'Klinik'), [dir, tt]);
  const where = useCallback((r: Row) => all?.clinic.get(r.id) ?? (r.clinic_name ? `~${r.clinic_name}` : ''), [all]);
  const placeName = useCallback((k: string) => (k === '' ? tt('No clinic', 'Tiada klinik') : k.startsWith('~') ? k.slice(1) : clinicName(k)), [clinicName, tt]);
  const pool = useMemo(() => (all?.people ?? []).filter(r => studyOf.has(r.study_id) && Boolean(r.is_test) === (f.records === 'test')), [all, studyOf, f.records]);
  const rows = useMemo(() => pool.filter(r => (!f.study || r.study_id === f.study) && (!f.clinic || where(r) === (f.clinic === '-' ? '' : f.clinic)) && (!f.status || r.status === f.status) && (!f.product || (r.products ?? []).includes(f.product)) && (!f.gender || r.gender === f.gender)
    && (!f.skin || r.skin_type === f.skin) && (!f.age || (() => { const a = AGES.find(x => x[0] === f.age)!, y = year - r.birth_year; return y >= a[1] && y <= a[2]; })()) && (!f.month || month(r.consented_at) === f.month)), [pool, f, where, year]);

  /* what each person has done, and what their past visits still lack */
  const people = useMemo(() => {
    if (!all) return []; const byMark = new Map<string, Mark[]>(), byRx = new Map<string, Rx[]>(), byShot = new Map<string, Shot[]>(); for (const m of all.marks) { const l = byMark.get(m.enrolment_id); if (l) l.push(m); else byMark.set(m.enrolment_id, [m]); } for (const x of all.rx) byRx.set(x.enrolment_id, [...(byRx.get(x.enrolment_id) ?? []), x]); for (const x of all.shots) byShot.set(x.enrolment_id, [...(byShot.get(x.enrolment_id) ?? []), x]);
    return rows.map(r => { const s = studyOf.get(r.study_id)!; const visits = [...new Set(s.visits?.length ? s.visits : [0])].sort((a, b) => a - b), day0 = r.started_on ?? r.consented_at.slice(0, 10), mine = times.filter(t => t.enrolment_id === r.id); const need = forms.filter(x => (s.instruments ?? []).includes(x.key)); const marks = byMark.get(r.id) ?? [], shots = byShot.get(r.id) ?? []; const open = !GONE.includes(r.status);
      const steps = visits.map(v => { const asks = need.filter(x => formAt(x, v, visits)); const got = asks.filter(x => marks.some(m => m.visit === v && m.instrument === x.key && m.rater === x.rater)).length; const on = visitOn(day0, v, mine); return { v, asks: asks.length, got, come: Boolean(on && on <= today), photo: shots.some(p => p.kind !== 'result' && (photoVisit(p) === v || (v === visits[0] && p.kind === 'before'))) }; });
      const past = steps.filter(x => x.come); const last = visits[visits.length - 1], ended = marks.filter(m => m.visit === last && visits.length > 1).map(m => m.done_on).sort()[0] ?? null;
      return { r, s, visits, marks, steps, open, due: open ? past.reduce((n, x) => n + x.asks, 0) : 0, got: open ? past.reduce((n, x) => n + x.got, 0) : 0, noPhoto: open ? past.filter(x => !x.photo).length : 0, rx: byRx.get(r.id) ?? [], ended, next: open && r.status !== 'completed' ? nextVisit(visits, day0, today, mine) : null }; });
  }, [all, rows, studyOf, forms, times, today]);

  const unread = err && <Unread what={tt('The dashboard could not be read.', 'Papan pemuka tidak dapat dibaca.')} why={err} again={() => void load()} />;
  if (unread && !all) return unread;
  if (!all || !asked) return <Spinner label={tt('Loading the dashboard', 'Memuatkan papan pemuka')} />;

  const sum = (g: (p: typeof people[number]) => number) => people.reduce((n, p) => n + g(p), 0); const pct = (a: number, b: number) => (b ? `${Math.round(a / b * 100)}%` : '-');
  /* like with like: this month so far against the same days of the month before */
  const joinedIn = (m: string) => people.filter(p => month(p.r.consented_at) === m && new Date(p.r.consented_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).slice(8) <= today.slice(8)).length; const before = monthsBack(nowMonth, 2)[0];
  const active = people.filter(p => TAKING.includes(p.r.status)).length, fresh = people.filter(p => p.r.status === 'submitted' || p.r.status === 'screening').length, finished = people.filter(p => p.r.status === 'completed').length, due = sum(p => p.due), got = sum(p => p.got), openRx = sum(p => p.rx.filter(x => x.status !== 'closed').length), allRx = sum(p => p.rx.length), ended = people.filter(p => p.ended).length, stop = people.filter(p => p.r.stop_intent_at && p.r.status !== 'withdrawn').length, left = people.filter(p => p.r.status === 'withdrawn').length, noPhoto = sum(p => p.noPhoto);
  const kpis: Kpi[] = [
    { key: 'joined', label: tt('Participants', 'Peserta'), value: String(people.length), delta: { n: joinedIn(nowMonth) - joinedIn(before), good: 'up', says: tt(`${joinedIn(nowMonth)} this month, ${joinedIn(before)} by this day last month`, `${joinedIn(nowMonth)} bulan ini, ${joinedIn(before)} hingga hari yang sama bulan lepas`) } },
    { key: 'active', label: tt('Taking part', 'Sedang menyertai'), value: String(active), note: [fresh && tt(`${fresh} not accepted yet`, `${fresh} belum diterima`), finished && tt(`${finished} completed`, `${finished} selesai`), `${left} ${tt('withdrew', 'menarik diri')}`].filter(Boolean).join(' · ') },
    { key: 'ended', label: tt('Reached the last visit', 'Sampai lawatan terakhir'), value: String(ended), note: `${pct(ended, people.length)} ${tt('of those who joined', 'daripada yang menyertai')}` },
    { key: 'forms', label: tt('Forms filled in', 'Borang diisi'), value: pct(got, due), note: `${got} / ${due} ${tt('due so far', 'yang sudah perlu diisi')}` },
    { key: 'late', label: tt('Forms missing', 'Borang belum diisi'), value: String(due - got), tone: due - got ? 'amber' : undefined, note: tt('at visits that have passed', 'pada lawatan yang sudah berlalu') },
    { key: 'photos', label: tt('Visits without a photo', 'Lawatan tanpa gambar'), value: String(noPhoto), tone: noPhoto ? 'amber' : undefined },
    { key: 'reactions', label: tt('Open reactions', 'Tindak balas terbuka'), value: String(openRx), tone: openRx ? 'red' : undefined, note: `${allRx} ${tt('in all', 'kesemuanya')}` },
    { key: 'stop', label: tt('May stop', 'Mungkin berhenti'), value: String(stop), tone: stop ? 'amber' : undefined }];

  /* by month: who joined and who came to the last visit, the forms of each side, or the reactions */
  const first = pool.reduce((m, r) => (month(r.consented_at) < m ? month(r.consented_at) : m), nowMonth); const len = f.span === 'all' ? Math.min(36, Math.max(6, (Number(nowMonth.slice(0, 4)) - Number(first.slice(0, 4))) * 12 + Number(nowMonth.slice(5)) - Number(first.slice(5)) + 1)) : Number(f.span);
  const count = (dates: (string | null)[]) => { const m = new Map<string, number>(); for (const d of dates) if (d) { const k = month(d); m.set(k, (m.get(k) ?? 0) + 1); } return m; };
  const series: [string, Map<string, number>][] = f.measure === 'forms' ? [[tt('Participant forms', 'Borang peserta'), count(people.flatMap(p => p.marks.filter(m => m.rater === 'patient').map(m => m.done_on)))], [tt('Assessor forms', 'Borang penilai'), count(people.flatMap(p => p.marks.filter(m => m.rater === 'assessor').map(m => m.done_on)))]]
    : f.measure === 'reactions' ? [[tt('Reactions reported', 'Tindak balas dilaporkan'), count(people.flatMap(p => p.rx.map(x => x.opened_at)))]] : [[tt('Joined', 'Menyertai'), count(people.map(p => p.r.consented_at))], [tt('Reached the last visit', 'Sampai lawatan terakhir'), count(people.map(p => p.ended))]];
  const mLabel = (m: string) => new Date(m + '-15T00:00:00Z').toLocaleDateString(dateLocale(), { month: 'short', ...(len > 12 || m.endsWith('-01') ? { year: '2-digit' } : {}) });
  const cols = monthsBack(nowMonth, len).map(m => ({ key: m, label: mLabel(m), values: series.map(s => s[1].get(m) ?? 0) })); const names = series.map(s => s[0]);
  const tally = (keys: string[]) => [...keys.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  const byClinic = tally(people.map(p => where(p.r))).map(([k, n]) => ({ key: k || '-', name: placeName(k), n, note: (() => { const own = people.filter(p => where(p.r) === k), d = own.reduce((x, p) => x + p.due, 0), g = own.reduce((x, p) => x + p.got, 0); return d ? `${tt('forms filled in', 'borang diisi')} ${pct(g, d)}` : undefined; })() }));
  const gender = (g: string) => (g === 'female' ? tt('Female', 'Perempuan') : g === 'male' ? tt('Male', 'Lelaki') : tt('Not stated', 'Tidak dinyatakan'));
  const group = (title: string, list: [string, number][], name: (k: string) => string) => <div key={title} className="min-w-0"><h4 className="mb-1.5 text-xs font-semibold text-ink-soft">{title}</h4>{list.length ? <ul className="grid gap-1.5">{list.slice(0, 5).map(([k, n]) => <li key={k}><Progress name={name(k)} done={n} of={people.length} /></li>)}</ul> : <p className="text-sm text-ink-mute">-</p>}</div>;
  const steps = [...people.filter(p => p.open).reduce((m, p) => { for (const x of p.steps) if (x.come) { const o = m.get(x.v) ?? { n: 0, full: 0 }; o.n++; if (x.got >= x.asks) o.full++; m.set(x.v, o); } return m; }, new Map<number, { n: number; full: number }>())].sort((a, b) => a[0] - b[0]);

  /* the first visit against the latest one, in the same people; what somebody who withdrew answered is no longer used */
  const change = forms.filter(x => x.better && x.kind !== 'agree').flatMap(x => { const pairs = people.filter(p => p.open).flatMap(p => { const own = p.marks.filter(m => m.instrument === x.key && m.rater === x.rater && typeof m.total === 'number').sort((a, b) => a.visit - b.visit); return own.length > 1 && own[0].visit === p.visits[0] ? [[Number(own[0].total), Number(own[own.length - 1].total)]] : []; }); if (!pairs.length) return []; const a = pairs.reduce((n, z) => n + z[0], 0) / pairs.length, b = pairs.reduce((n, z) => n + z[1], 0) / pairs.length; if (!(a > 0)) return []; const rate = (b - a) / a * 100 * (x.better === 'lower' ? -1 : 1);
    return [{ key: x.key, name: two(x.title), n: Math.round(rate * 10) / 10, color: rate < 0 ? C2 : C1, note: `${a.toFixed(1)} → ${b.toFixed(1)}${x.unit ? ` ${x.unit}` : ''} · n = ${pairs.length}${rate < 0 ? ` · ${tt('worse', 'lebih teruk')}` : ''}` }]; }).sort((a, b) => b.n - a.n);
  const isNew = (p: typeof people[number]) => p.r.status === 'submitted';
  const follow = people.filter(p => isNew(p) || p.due > p.got || p.noPhoto || p.rx.some(x => x.status !== 'closed') || (p.r.stop_intent_at && p.r.status !== 'withdrawn')).sort((a, b) => Number(b.rx.some(x => x.status !== 'closed')) - Number(a.rx.some(x => x.status !== 'closed')) || Number(isNew(b)) - Number(isNew(a)) || (b.due - b.got) - (a.due - a.got));

  const opts = (label: string, list: [string, string][]): [string, string][] => [['', label], ...list]; const uniq = (l: (string | null | undefined)[]) => [...new Set(l.filter((x): x is string => Boolean(x)))].sort();
  const chosen = [f.study ? studyOf.get(f.study)?.code ?? '' : tt('All studies', 'Semua kajian'), f.clinic ? placeName(f.clinic === '-' ? '' : f.clinic) : tt('all clinics', 'semua klinik'), f.month && mLabel(f.month), f.status && tt(f.status, STATUS_MS[f.status] ?? f.status), f.product, f.gender && gender(f.gender), f.age, f.skin && skinText(f.skin)].filter(Boolean).join(' · ');
  const changed = (Object.keys(NONE) as (keyof Filter)[]).some(k => f[k] !== NONE[k]); const noReal = f.records === 'real' && !pool.length && all.people.some(r => r.is_test);
  function csv() {
    const q = (v: unknown) => `"${String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
    const out = [['ticket', 'study', 'clinic', 'status', 'gender', 'born', 'skin_type', 'products', 'joined', 'forms_filled', 'forms_due', 'visits_without_photo', 'reactions', 'open_reactions', 'last_visit_on'].join(',')].concat(people.map(p => [p.r.ticket, p.s.code, placeName(where(p.r)), p.r.status, p.r.gender, p.r.birth_year, p.r.skin_type, (p.r.products ?? []).join('; '), p.r.consented_at.slice(0, 10), p.got, p.due, p.noPhoto, p.rx.length, p.rx.filter(x => x.status !== 'closed').length, p.ended ?? ''].map(q).join(',')));
    const url = URL.createObjectURL(new Blob([out.join('\n')], { type: 'text/csv' })); const a = document.createElement('a'); a.href = url; a.download = `case-studies-${today}.csv`; a.click(); URL.revokeObjectURL(url); void noteView(people.map(p => p.r.id), 'csv');
  }
  const cards = studies.filter(s => s.status !== 'archived').map((s, i) => { const own = people.filter(p => p.r.study_id === s.id), d = own.reduce((n, p) => n + p.due, 0), g = own.reduce((n, p) => n + p.got, 0), m = own.filter(p => month(p.r.consented_at) === nowMonth).length; return { s, own, d, g, m, color: [C1, C2, '#0F6B4F', '#7A5AA8', '#8A6A00'][i % 5] }; });

  return (
    <section className="grid grid-cols-1 gap-3 [&>*]:min-w-0" data-testid="study-dashboard">
      <header className="flex flex-wrap items-end justify-between gap-2"><div className="min-w-0"><h2 className="font-display text-xl font-semibold">{tt('Case study dashboard', 'Papan pemuka kajian kes')}</h2><p className="text-sm text-ink-soft">{tt('Up to', 'Sehingga')} {fmtDate(today)}</p></div>
        <div className="flex flex-wrap gap-2"><button type="button" className="btn-ghost !py-1.5 text-sm" disabled={busy} onClick={() => void load()}><RefreshCw className="h-4 w-4" aria-hidden />{tt('Refresh', 'Muat semula')}</button><button type="button" className="btn-ghost !py-1.5 text-sm" disabled={!changed} onClick={() => setF(NONE)} data-testid="dash-reset"><RotateCcw className="h-4 w-4" aria-hidden />{tt('Reset filters', 'Set semula penapis')}</button><button type="button" className="btn !py-1.5 text-sm" disabled={!people.length} onClick={csv} data-testid="dash-csv"><Download className="h-4 w-4" aria-hidden />{tt('Export CSV', 'Eksport CSV')}</button></div></header>
      <button type="button" className="btn-ghost !py-1.5 text-sm sm:hidden" aria-expanded={more} onClick={() => setMore(m => !m)} data-testid="dash-more"><SlidersHorizontal className="h-4 w-4" aria-hidden />{tt('Filters', 'Penapis')}</button>
      <div className={`card grid-cols-2 gap-2 p-3 sm:grid sm:grid-cols-5 2xl:grid-cols-10 ${more ? 'grid' : 'hidden'}`} data-testid="dash-filters">
        <Pick label={tt('Study', 'Kajian')} value={f.study} onChange={set('study')} of={opts(tt('All studies', 'Semua kajian'), studies.map(s => [s.id, `${s.code} · ${s.title}`]))} />
        <Pick label={tt('Clinic', 'Klinik')} value={f.clinic} onChange={set('clinic')} of={opts(tt('Every clinic', 'Semua klinik'), [...new Set(pool.map(where))].map((k): [string, string] => [k || '-', placeName(k)]))} />
        <Pick label={tt('Joined in', 'Menyertai pada')} value={f.month} onChange={set('month')} of={opts(tt('Any month', 'Mana-mana bulan'), uniq([...pool.map(r => month(r.consented_at)), f.month]).reverse().map(m => [m, new Date(m + '-15T00:00:00Z').toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' })]))} />
        <Pick label={tt('Months in the chart', 'Bulan dalam carta')} value={f.span} onChange={set('span')} of={[['6', '6'], ['12', '12'], ['24', '24'], ['all', tt('All', 'Semua')]]} />
        <Pick label={tt('Status', 'Status')} value={f.status} onChange={set('status')} of={opts(tt('Every status', 'Semua status'), ENROL_STATUSES.map(s => [s, tt(s, STATUS_MS[s] ?? s)]))} />
        <Pick label={tt('Product', 'Produk')} value={f.product} onChange={set('product')} of={opts(tt('Every product', 'Semua produk'), uniq(pool.flatMap(r => r.products ?? [])).map(p => [p, p]))} />
        <Pick label={tt('Gender', 'Jantina')} value={f.gender} onChange={set('gender')} of={opts(tt('Everyone', 'Semua orang'), uniq(pool.map(r => r.gender)).map(g => [g, gender(g)]))} />
        <Pick label={tt('Age', 'Umur')} value={f.age} onChange={set('age')} of={opts(tt('Every age', 'Semua umur'), AGES.map(a => [a[0], a[0]]))} />
        <Pick label={tt('Skin type', 'Jenis kulit')} value={f.skin} onChange={set('skin')} of={opts(tt('Every skin type', 'Semua jenis kulit'), uniq(pool.map(r => r.skin_type)).map(k => [k, k in SKIN ? skinText(k) : k]))} />
        <Pick label={tt('Records', 'Rekod')} value={f.records} onChange={v => setF({ ...NONE, records: v })} of={[['real', tt('Participants', 'Peserta')], ['test', tt('Test tickets', 'Tiket ujian')]]} />
      </div>
      <p className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite" data-testid="dash-chosen"><b className="min-w-0 break-words">{chosen}</b><span className="text-ink-soft">{tt(`${people.length} ${people.length === 1 ? 'ticket' : 'tickets'}`, `${people.length} tiket`)}</span>{f.records === 'test' && <Badge tone="amber">{tt('test tickets only', 'tiket ujian sahaja')}</Badge>}{noReal && <span className="flex flex-wrap items-center gap-2"><Badge tone="amber">{tt('no real participant yet', 'belum ada peserta sebenar')}</Badge><button type="button" className="link" onClick={() => set('records')('test')} data-testid="dash-tests">{tt('Show the test tickets', 'Tunjukkan tiket ujian')}</button></span>}</p>
      {unread}
      <Tabs label={tt('Parts of the dashboard', 'Bahagian papan pemuka')} value={view} onChange={setView} of={[['main', tt('Overview', 'Gambaran keseluruhan')], ['change', tt('Improvement', 'Penambahbaikan')], ['follow', tt('To follow up', 'Perlu disusuli'), follow.length]]} />

      {view === 'main' && <>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] [&>*]:min-w-0">{cards.map(({ s, own, d, g, m, color }) => <li key={s.id}><button type="button" onClick={() => onStudy(s.id)} className="h-full w-full rounded-xl border border-line border-t-4 bg-white p-3 text-left transition hover:border-brand" style={{ borderTopColor: color }} data-dash-study={s.code}>
          <span className="flex items-center justify-between gap-2"><b>{s.code}</b><Badge tone={STATUS_TONE[s.status]}>{tt(s.status, { draft: 'draf', open: 'dibuka', closed: 'ditutup', archived: 'diarkibkan' }[s.status])}</Badge></span><span className="block truncate text-sm text-ink-soft" title={s.title}>{s.title}</span>
          <span className="mt-1.5 flex items-baseline gap-2"><b className="text-2xl tabular-nums">{own.length}</b><span className="text-sm text-ink-soft">{tt('participants', 'peserta')}</span>{m > 0 && <span className="text-xs font-semibold text-emerald-700">+{m} {tt('this month', 'bulan ini')}</span>}</span><span className="block text-xs text-ink-mute">{tt('Forms filled in', 'Borang diisi')} {pct(g, d)} · {(s.visits?.length ? s.visits : [0]).map(v => visitName(v, ms)).join(', ')}</span></button></li>)}</ul>
        <KpiStrip items={kpis} testid="dash-kpis" />
        <div className="grid gap-3 lg:grid-cols-3 [&>*]:min-w-0">
          <div className="lg:col-span-2"><Panel testid="dash-months" title={tt('By month', 'Mengikut bulan')} side={<span className="flex flex-wrap items-center gap-3">{names.length > 1 && <Legend of={names.map((n, i) => [[C1, C2][i], n])} />}<select className="field !w-auto !px-2 !py-1 text-sm" aria-label={tt('What the chart shows', 'Apa yang ditunjukkan oleh carta')} value={f.measure} onChange={e => set('measure')(e.target.value)} data-testid="dash-measure"><option value="people">{tt('Participants', 'Peserta')}</option><option value="forms">{tt('Forms', 'Borang')}</option><option value="reactions">{tt('Reactions', 'Tindak balas')}</option></select></span>}
            foot={tt('Press a month to see only those who joined in it.', 'Tekan satu bulan untuk melihat hanya mereka yang menyertai pada bulan itu.')}><Columns cols={cols} names={names} picked={f.month} onPick={k => set('month')(f.month === k ? '' : k)} caption={`${tt('By month', 'Mengikut bulan')}: ${names.join(', ')}`} /></Panel></div>
          <Panel testid="dash-clinics" title={tt('Participants by clinic', 'Peserta mengikut klinik')}><div className="max-h-64 overflow-y-auto pr-1" tabIndex={0} role="group" aria-label={tt('Participants by clinic', 'Peserta mengikut klinik')}><Ranking rows={byClinic} empty={tt('Nobody has joined yet.', 'Belum ada sesiapa menyertai.')} onPick={k => set('clinic')(f.clinic === k ? '' : k)} /></div></Panel>
        </div>
        <div className="grid gap-3 lg:grid-cols-3 [&>*]:min-w-0">
          <Panel testid="dash-visits" title={tt('Visits with every form in', 'Lawatan dengan semua borang diisi')}>{steps.length ? <div className="grid gap-2">{steps.map(([v, x]) => <Progress key={v} name={visitName(v, ms)} done={x.full} of={x.n} />)}</div> : <p className="text-sm text-ink-mute">{tt('No visit day has come yet.', 'Belum ada hari lawatan yang tiba.')}</p>}</Panel>
          <div className="lg:col-span-2"><Panel testid="dash-who" title={tt('Who takes part', 'Siapa yang menyertai')}>{people.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 [&>*]:min-w-0">{group(tt('Product', 'Produk'), tally(people.flatMap(p => p.r.products ?? [])), k => k)}{group(tt('Skin type', 'Jenis kulit'), tally(people.map(p => p.r.skin_type).filter(Boolean)), k => (k in SKIN ? skinText(k) : k))}{group(tt('Age', 'Umur'), AGES.map((a): [string, number] => [a[0], people.filter(p => { const y = year - p.r.birth_year; return y >= a[1] && y <= a[2]; }).length]).filter(x => x[1]), k => k)}{group(tt('Gender', 'Jantina'), tally(people.map(p => p.r.gender)), gender)}</div> : <p className="text-sm text-ink-mute">{tt('Nobody matches these filters.', 'Tiada sesiapa sepadan dengan penapis ini.')}</p>}</Panel></div>
        </div></>}

      {view === 'change' && <Panel testid="dash-change" title={tt('Improvement from the first to the latest visit', 'Penambahbaikan dari lawatan pertama ke lawatan terkini')} foot={tt('The change of the mean in the same people, highest first. A running figure without a statistical test; the test is in the study report.', 'Perubahan min bagi orang yang sama, tertinggi dahulu. Angka semasa tanpa ujian statistik; ujian terdapat dalam laporan kajian.')}>
        <div className="[&>ol]:lg:grid-cols-2 [&>ol]:lg:gap-x-8"><Ranking unit="%" rows={change} empty={tt('No form has two visits filled in yet.', 'Belum ada borang yang diisi pada dua lawatan.')} /></div></Panel>}

      {view === 'follow' && (follow.length ? <div className="card overflow-x-auto" data-testid="dash-follow"><table className="w-full min-w-[46rem] text-left text-sm"><thead className="border-b border-line bg-page/60 text-xs text-ink-soft"><tr>{[tt('Ticket', 'Tiket'), tt('Study', 'Kajian'), tt('Clinic', 'Klinik'), tt('Next visit', 'Lawatan seterusnya'), tt('Forms missing', 'Borang belum diisi'), tt('Visits without a photo', 'Lawatan tanpa gambar'), tt('Open reactions', 'Tindak balas terbuka')].map(h => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{follow.slice(0, 200).map(p => { const rx = p.rx.filter(x => x.status !== 'closed').length; return <tr key={p.r.id} className="border-b border-line/70 last:border-0" data-follow={p.r.ticket}><td className="px-3 py-1.5"><button type="button" className="link" onClick={() => void onOpen(p.r.id, p.r.study_id).catch(e => setErr(message(e)))}>{p.r.ticket}</button>{isNew(p) && <span className="ml-1.5"><Badge tone="blue">{tt('new, to accept', 'baharu, perlu diterima')}</Badge></span>}{p.r.stop_intent_at && p.r.status !== 'withdrawn' && <span className="ml-1.5"><Badge tone="amber">{tt('may stop', 'mungkin berhenti')}</Badge></span>}</td><td className="px-3 py-1.5">{p.s.code}</td><td className="px-3 py-1.5">{placeName(where(p.r))}</td><td className="whitespace-nowrap px-3 py-1.5">{p.next ? `${visitName(p.next.day, ms)}, ${fmtDate(p.next.on)}` : '-'}</td><td className="px-3 py-1.5 tabular-nums">{p.due - p.got || '-'}</td><td className="px-3 py-1.5 tabular-nums">{p.noPhoto || '-'}</td><td className={`px-3 py-1.5 tabular-nums ${rx ? 'font-semibold text-rose-700' : ''}`}>{rx || '-'}</td></tr>; })}</tbody></table>
        {follow.length > 200 && <p className="p-3 text-xs text-ink-mute">{tt('The first 200 are shown. Narrow the list with the filters.', '200 yang pertama ditunjukkan. Kecilkan senarai dengan penapis.')}</p>}</div> : <Empty>{tt('Nothing to follow up with these filters.', 'Tiada apa-apa untuk disusuli dengan penapis ini.')}</Empty>)}
      <p className="text-xs text-ink-mute">{tt('Counted from the tickets, forms, photographs and reactions in the portal. A form counts as due once its visit day has come.', 'Dikira daripada tiket, borang, gambar dan tindak balas dalam portal. Sesuatu borang dikira perlu diisi sebaik sahaja hari lawatannya tiba.')}</p>
    </section>);
}
const STATUS_MS: Record<string, string> = { submitted: 'dihantar', screening: 'saringan', accepted: 'diterima', active: 'aktif', completed: 'selesai', declined: 'ditolak', withdrawn: 'ditarik balik' };
