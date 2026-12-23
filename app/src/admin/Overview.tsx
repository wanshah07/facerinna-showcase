import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ClipboardList, Download, FolderKanban, GraduationCap, Megaphone, Package, RotateCcw, Settings2, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { FolderCard } from '@/components/ui/folder-card';
import { message } from '../lib/supabase';
import { notThere } from '../lib/every';
import { useOpenReactions } from '../lib/inbox';
import { Unread } from './words';
import { curLang, dateLocale, pick, two, useLang, z } from '../lib/i18n';
import { SEGMENTS, catName } from '../lib/segments';
import { REGISTRY } from '../lib/products';
import { remindOncePerDay } from '../lib/reminders';
import { usePeople } from '../lib/people';
import { AvatarGroup } from '../components/ui/avatar';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { ENROL_STATUSES } from '../lib/types';
import { Badge, Note, Spinner, STATUS_TONE, fmtDate, fmtWhen } from '../components/ui';
import { C1, C2, Columns, KpiStrip, Legend, Panel, Pick, Ranking, type Kpi } from '../components/ui/dash';
import { todayHere } from '../lib/visits';

/* Laid out as the case study dashboard is: filters, a folder for each area (opens its page), one strip of figures, then the charts side by side.
   The widgets of this page. Admins choose which ones staff see (kept in Content as dashboard.widgets). */
const WIDGETS = [
  ['attention', ['What needs attention', 'Perkara yang perlu perhatian'], ['Notes about staff requests, new tickets and missing set-up.', 'Nota tentang permintaan kakitangan, tiket baharu dan tetapan yang belum lengkap.']],
  ['work', ['Work figures', 'Angka kerja'], ['Eight figures in one strip: open, past the due date, due soon, without a person or a date, on hold and done.', 'Lapan angka dalam satu jalur: terbuka, lewat, hampir tarikh akhir, tanpa orang atau tarikh, ditangguh dan selesai.']],
  ['chart', ['Work by area', 'Kerja mengikut bahagian'], ['A folder for each area: how much there is, and how much of it is open, late and done. Press one to open its page.', 'Satu folder bagi setiap bahagian: berapa banyak, dan berapa yang terbuka, lewat dan selesai. Tekan untuk membuka halamannya.']],
  ['status', ['Status', 'Status'], ['A ring: how much of the work is open, late, stopped and done.', 'Satu gelang: berapa banyak kerja yang terbuka, lewat, dihentikan dan selesai.']],
  ['heat', ['Due dates calendar', 'Kalendar tarikh akhir'], ['A heatmap of the next sixteen weeks: the darker the day, the more is due.', 'Peta haba enam belas minggu akan datang: lebih gelap harinya, lebih banyak yang perlu disiapkan.']],
  ['months', ['Due by month', 'Tarikh akhir mengikut bulan'], ['Columns for twelve months: what is open and what is done, by the month it is due.', 'Lajur bagi dua belas bulan: apa yang terbuka dan apa yang selesai, mengikut bulan tarikh akhirnya.']],
  ['workload', ['Workload', 'Beban kerja'], ['Open work per person.', 'Kerja terbuka bagi setiap orang.']],
  ['segments', ['Segments', 'Segmen'], ['CME and public events, budget, clinic activation, people, study and other projects: how much is in each and where it stands.', 'Acara CME dan awam, bajet, aktivasi klinik, orang, kajian dan projek lain: berapa banyak dalam setiap satu dan kedudukannya.']],
  ['products', ['Product list', 'Senarai produk'], ['The FACERINNA product ranges and their status.', 'Rangkaian produk FACERINNA dan statusnya.']],
  ['active', ['Active projects', 'Projek aktif'], ['The open projects due soonest, with the people on them.', 'Projek terbuka yang paling hampir tarikh akhirnya, bersama orang yang terlibat.']],
  ['people', ['People', 'Orang'], ['Admins, staff, public users and invites. Admins only.', 'Admin, kakitangan, pengguna awam dan jemputan. Untuk admin sahaja.']],
  ['studies', ['Case studies', 'Kajian kes'], ['Studies and tickets, for those who manage them.', 'Kajian dan tiket, untuk mereka yang mengurusnya.']],
  ['activity', ['Recent activity', 'Aktiviti terkini'], ['The latest changes. Admins only.', 'Perubahan terbaharu. Untuk admin sahaja.']],
  ['booth', ['Booth controls', 'Kawalan booth'], ['The way to the booth controls.', 'Jalan ke kawalan booth.']],
] as const;
type WKey = typeof WIDGETS[number][0];
type Shown = Record<WKey, boolean>;
const ALL_ON = Object.fromEntries(WIDGETS.map(w => [w[0], true])) as Shown;
interface WorkRow { id: string; kind: string; title: string; status: string; category: string; starts_on?: string | null; ends_on: string | null; owner_name?: string | null; assignees: string[] | null }
interface Act { id: number; at: string; actor: string | null; action: string }
const KINDS: [string, string, string, string[], string[]][] = [  // kind, label, page, done, stopped
  ['project', 'Projects', '/work/projects/list', ['Done'], ['On hold', 'Cancelled']], ['event', 'Events', '/work/events', ['Done'], ['Cancelled']],
  ['training', 'Training', '/work/training', ['Final'], ['Archived']], ['activation', 'Brand activation', '/work/activation', ['Done'], ['On hold', 'Cancelled', 'Declined']]];
/* A product is not a piece of work: it has nobody on it and no due date, and is never done. It has its folder and its list, and is in no figure. */
const DONE = '#0F8A62';   // done is this green wherever it is drawn
const ACT: Record<string, readonly [string, string]> = { 'member.access': ['A member\'s access changed', 'Akses seorang ahli diubah'], 'member.invited_join': ['An invited person joined', 'Orang yang dijemput telah menyertai'], 'content.save': ['Content saved', 'Kandungan disimpan'],
  'study.status': ['A case study changed status', 'Status kajian kes berubah'], 'enrolment.join': ['A patient joined', 'Seorang pesakit menyertai'], 'enrolment.status': ['A ticket changed status', 'Status tiket berubah'] };

/* "Open" is a button elsewhere, and one word cannot be both in Chinese */
const OPEN = () => pick('Open', 'Terbuka', '进行中');
const KIND_MS: Record<string, string> = { Projects: 'Projek', Events: 'Acara', Training: 'Latihan', 'Brand activation': 'Aktivasi jenama', Products: 'Produk' };
/* statuses are kept in English in the records: these are only their names */
const STATUS_MS: Record<string, string> = { Idea: 'Idea', Planning: 'Perancangan', 'In progress': 'Sedang berjalan', Review: 'Semakan', Active: 'Aktif', Coming: 'Akan datang', Discontinued: 'Dihentikan',
  submitted: 'dihantar', screening: 'saringan', accepted: 'diterima', active: 'aktif', completed: 'selesai', declined: 'ditolak', withdrawn: 'ditarik balik' };

const NONE = { kind: '', seg: '', person: '', state: '', month: '' };
const monthName = (m: string, year: boolean) => new Date(m + '-15T00:00:00Z').toLocaleDateString(curLang() === 'en' ? 'en-GB' : dateLocale(), { month: 'short', ...(year ? { year: '2-digit' } : {}), timeZone: 'UTC' });
interface Counts { work?: WorkRow[]; acts?: Act[]; stopping?: number; members?: Record<string, number>; asking?: number; invites?: number; studies?: Record<string, number>; tickets?: Record<string, number>; controllerReady: boolean }
const tally = (rows: { k: string }[] | null) => (rows ?? []).reduce<Record<string, number>>((a, r) => { a[r.k] = (a[r.k] ?? 0) + 1; return a; }, {});

/* A ring in four parts. Nothing to show is an empty grey ring, not a broken one. */
function Ring({ parts }: { parts: { label: string; n: number; color: string }[] }) {
  const total = parts.reduce((a, p) => a + p.n, 0), R = 42, C = 2 * Math.PI * R; let at = 0;
  return (
    <svg width="120" height="120" viewBox="0 0 120 120" role="img" aria-label={`${two(['Status', 'Status'])}: ${parts.map(p => `${p.label} ${p.n}`).join(', ')}`} data-testid="status-ring">
      <circle cx="60" cy="60" r={R} fill="none" stroke="rgb(var(--page))" strokeWidth="14" />
      {total > 0 && parts.filter(p => p.n > 0).map(p => { const len = (p.n / total) * C, off = at; at += len;
        return <circle key={p.label} cx="60" cy="60" r={R} fill="none" stroke={p.color} strokeWidth="14" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90 60 60)" />; })}
      <text x="60" y="58" textAnchor="middle" className="fill-current font-display text-[1.375rem] font-semibold">{total}</text>
      <text x="60" y="74" textAnchor="middle" className="fill-current text-[0.5625rem] opacity-60">{two(['items', 'perkara'])}</text>
    </svg>
  );
}

/* Sixteen weeks, a column each, Monday at the top: the darker the day, the more open work is due on it. */
function Heat({ due, from }: { due: Record<string, number>; from: string }) {
  const start = new Date(from + 'T00:00:00Z'); start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const weeks = Array.from({ length: 16 }, (_, w) => Array.from({ length: 7 }, (_, d) => { const x = new Date(start); x.setUTCDate(start.getUTCDate() + w * 7 + d); return x.toISOString().slice(0, 10); }));
  const most = Math.max(1, ...weeks.flat().map(d => due[d] ?? 0));
  const shade = (n: number) => n === 0 ? 0 : n / most <= 0.25 ? 0.25 : n / most <= 0.5 ? 0.45 : n / most <= 0.75 ? 0.7 : 1;
  return (
    <div className="grid w-full min-w-[30rem] grid-flow-col gap-1" style={{ gridTemplateRows: 'auto repeat(7, 1.15rem)', gridAutoColumns: 'minmax(0, 1fr)' }} data-testid="due-heat">
      {weeks.map((wk, i) => [
        <span key={`m${i}`} className="h-4 text-[0.625rem] leading-4 text-ink-mute">{i === 0 || wk[0].slice(8) <= '07' ? new Date(wk[0] + 'T00:00:00Z').toLocaleDateString(curLang() === 'en' ? 'en-GB' : dateLocale(), { month: 'short', timeZone: 'UTC' }) : ''}</span>,
        ...wk.map(d => { const n = due[d] ?? 0; return <span key={d} data-day={d} data-n={n} title={`${fmtDate(d)}: ${two([`${n} due`, `${n} perlu disiapkan`])}`} className={`h-[1.15rem] w-full rounded-[4px] ${d === from ? 'ring-1 ring-ink/50' : ''} ${n ? 'bg-brand' : 'bg-page'}`} style={n ? { opacity: shade(n) } : undefined} />; }),
      ])}
    </div>
  );
}

/** The first thing staff see: what needs attention, and the way to every control. Each number is read
    through the same rules as the screen behind it, so nobody is shown a count of something they cannot open. */
export default function Overview() {
  const { isAdmin, can, hasBooth } = useAuth(); const people = usePeople(); const rx = useOpenReactions(); const [lost, setLost] = useState(''); const [again, setAgain] = useState(0);
  const { lang } = useLang(); const tt = (en: string, ms: string) => lang === 'ms' ? ms : z(en);
  const [c, setC] = useState<Counts | null>(null);
  const [f, setF] = useState(NONE); const [more, setMore] = useState(false);
  const [shown, setShown] = useState<Shown>(ALL_ON); const [cfg, setCfg] = useState<Shown | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  /* the visit reminders that are due go out once a day, when someone who manages case studies is here */
  const studiesStaff = can('case_studies');
  useEffect(() => { if (studiesStaff) remindOncePerDay(); }, [studiesStaff]);
  useEffect(() => {
    let alive = true;
    (async () => {
      const out: Counts = { controllerReady: false };
      const none = Promise.resolve({ data: null, count: 0 });
      /* asked together, not one after another: the page is there in one round trip */
      const [ctl, m, i, s, t, w, a, d] = await Promise.all([
        supabase.from('fx_content').select('value').eq('key', 'pdpa.controller').maybeSingle(),
        isAdmin ? supabase.from('fx_profiles').select('k:role,wants_staff') : none,
        isAdmin ? supabase.from('fx_invites').select('email', { count: 'exact', head: true }) : none,
        can('case_studies') ? supabase.from('fx_studies').select('k:status') : none,
        can('case_studies') ? supabase.from('fx_enrolments').select('k:status,stop_intent_at').eq('is_test', false) : none,
        supabase.from('fx_items').select('id,kind,title,status,category,starts_on,ends_on,owner_name,assignees'),
        isAdmin ? supabase.from('fx_audit').select('id,at,actor,action').order('id', { ascending: false }).limit(6) : none,
        supabase.from('fx_content').select('value').eq('key', 'dashboard.widgets').maybeSingle(),
      ]);
      /* what could not be read is said, and not counted as none */
      const bad = [m, s, t, w].map(r => ('error' in r ? r.error : null)).find(e => e && !notThere(e)); if (alive) setLost(bad ? message(bad) : ''); if (bad && w.error) return;
      out.work = (Array.isArray(w.data) ? w.data : []) as WorkRow[]; out.acts = (Array.isArray(a.data) ? a.data : []) as Act[];
      const dv = (d.data as { value?: Partial<Shown> } | null)?.value;
      if (alive && dv && typeof dv === 'object') setShown({ ...ALL_ON, ...dv });
      const v = (ctl.data?.value ?? {}) as { name?: string; address?: string; contact?: string };
      out.controllerReady = Boolean(v.name?.trim() && v.address?.trim() && v.contact?.trim());
      if (isAdmin && !('error' in m && m.error)) {
        out.members = tally(m.data as { k: string }[] | null); out.asking = ((m.data ?? []) as unknown as { wants_staff: boolean }[]).filter(r => r.wants_staff).length;
        out.invites = i.count ?? 0;
      }
      if (can('case_studies') && !('error' in s && s.error) && !('error' in t && t.error)) { out.studies = tally(s.data as { k: string }[] | null); out.tickets = tally(t.data as { k: string }[] | null);
        out.stopping = ((t.data ?? []) as unknown as { stop_intent_at: string | null }[]).filter(r => r.stop_intent_at).length; }
      if (alive) setC(out);
    })();
    return () => { alive = false; };
  }, [isAdmin, can, again]);
  const unread = lost && <Unread what={tt('Not everything on this page could be read.', 'Tidak semua di halaman ini dapat dibaca.')} why={lost} again={() => setAgain(n => n + 1)} />;
  if (!c && unread) return unread;
  if (!c) return <Spinner label={tt('Loading overview', 'Memuatkan gambaran keseluruhan')} />;
  const sum = (r?: Record<string, number>) => Object.values(r ?? {}).reduce((a, b) => a + b, 0);
  const on = (k: WKey) => shown[k] !== false; const day = todayHere(), soon = new Date(Date.parse(day + 'T00:00:00Z') + 30 * 864e5).toISOString().slice(0, 10), nowMonth = day.slice(0, 7);
  const kindName = (k: string) => { const q = KINDS.find(x => x[0] === k); return q ? tt(q[1], KIND_MS[q[1]] ?? q[1]) : k; };
  /* a project has people picked from the team; everything else has a person in charge typed as a name, who may be one of the team all the same */
  const known = new Map(Object.entries(people).map(([id, p]) => [p.name.trim().toLowerCase(), id])); const on_ = (x: WorkRow): string[] => (x.assignees?.length ? x.assignees : x.owner_name?.trim() ? [known.get(x.owner_name.trim().toLowerCase()) ?? `~${x.owner_name.trim()}`] : []);
  const who = (id: string) => (id.startsWith('~') ? id.slice(1) : people[id]?.name ?? tt('Former staff', 'Bekas kakitangan')); /* an event of one day has a first day only */ const due = (x: WorkRow) => x.ends_on ?? x.starts_on ?? null;
  const stateOf = (x: WorkRow): 'open' | 'done' | 'stopped' => { const k = KINDS.find(q => q[0] === x.kind); return k?.[3].includes(x.status) ? 'done' : k?.[4].includes(x.status) ? 'stopped' : 'open'; };
  const isLate = (x: WorkRow) => stateOf(x) === 'open' && Boolean(due(x)) && due(x)! < day, isSoon = (x: WorkRow) => stateOf(x) === 'open' && Boolean(due(x)) && due(x)! >= day && due(x)! <= soon;
  const STATES: [string, string][] = [['open', OPEN()], ['late', tt('Past the due date', 'Lewat tarikh akhir')], ['soon', tt('Due in 30 days', 'Perlu disiapkan dalam 30 hari')], ['nobody', tt('Nobody on it', 'Tiada orang')], ['stopped', tt('On hold or stopped', 'Ditangguh atau dihentikan')], ['done', tt('Done', 'Selesai')]];
  const inState = (x: WorkRow, k: string) => (k === 'late' ? isLate(x) : k === 'soon' ? isSoon(x) : k === 'nobody' ? stateOf(x) === 'open' && !on_(x).length : stateOf(x) === k);
  /* one set of filters for every figure and chart of the work below. A column or a name sets one too. */
  const all = (c.work ?? []).filter(x => x.kind !== 'product'); const segOf = (x: WorkRow) => (x.kind === 'activation' ? SEGMENTS.find(sg => sg.cats.includes(x.category))?.key ?? '' : '');
  const pass = (x: WorkRow, skip = '') => (skip === 'kind' || !f.kind || x.kind === f.kind) && (!f.seg || segOf(x) === f.seg) && (!f.person || on_(x).includes(f.person)) && (!f.state || inState(x, f.state)) && (skip === 'month' || !f.month || due(x)?.slice(0, 7) === f.month);
  const work = all.filter(x => pass(x)); const n = (g: (x: WorkRow) => boolean) => work.filter(g).length; const open = n(x => stateOf(x) === 'open'), done = n(x => stateOf(x) === 'done'), stopped = n(x => stateOf(x) === 'stopped'), late = n(isLate);
  const set = (k: keyof typeof NONE) => (v: string) => setF(o => ({ ...o, [k]: o[k] === v ? '' : v })); const pickOne = (k: keyof typeof NONE) => (v: string) => setF(o => ({ ...o, [k]: v }));
  const pct = (a: number, b: number) => (b ? `${Math.round(a / b * 100)}%` : '-');
  const per = KINDS.map(([kind, label, to], i) => { const r = all.filter(x => x.kind === kind && pass(x, 'kind')); const c_ = (k: string) => r.filter(x => stateOf(x) === k).length; return { kind, label: tt(label, KIND_MS[label] ?? label), to, total: r.length, open: c_('open'), done: c_('done'), stopped: c_('stopped'), late: r.filter(isLate).length, color: [C1, C2, '#0F6B4F', '#7A5AA8'][i] }; });
  const kpis: Kpi[] = [{ key: 'all', label: tt('Items', 'Perkara'), value: String(work.length) }, { key: 'open', label: OPEN(), value: String(open), note: pct(open, work.length) }, { key: 'late', label: tt('Past the due date', 'Lewat tarikh akhir'), value: String(late), tone: late ? 'red' : undefined }, { key: 'soon', label: tt('Due in 30 days', 'Perlu disiapkan dalam 30 hari'), value: String(n(isSoon)) },
    { key: 'nobody', label: tt('Nobody on it', 'Tiada orang'), value: String(n(x => inState(x, 'nobody'))), tone: n(x => inState(x, 'nobody')) ? 'amber' : undefined, note: tt('open work', 'kerja terbuka') }, { key: 'undated', label: tt('No due date', 'Tiada tarikh akhir'), value: String(n(x => stateOf(x) === 'open' && !due(x))), note: tt('open work', 'kerja terbuka') },
    { key: 'stopped', label: tt('On hold or stopped', 'Ditangguh atau dihentikan'), value: String(stopped) }, { key: 'done', label: tt('Done', 'Selesai'), value: String(done), note: pct(done, work.length) }];
  const ring = [{ label: tt('Open, on time', 'Terbuka, tepat masa'), n: open - late, color: C1 }, { label: tt('Past the due date', 'Lewat tarikh akhir'), n: late, color: '#C81E45' }, { label: tt('On hold or stopped', 'Ditangguh atau dihentikan'), n: stopped, color: '#94A3B8' }, { label: tt('Done', 'Selesai'), n: done, color: DONE }];
  const dueOn = work.filter(x => stateOf(x) === 'open').reduce<Record<string, number>>((a, x) => { const d = due(x); if (d) a[d] = (a[d] ?? 0) + 1; return a; }, {});
  /* three months back and eight ahead, by the day it is due */
  const byDue = all.filter(x => pass(x, 'month')); const cols = Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.UTC(Number(nowMonth.slice(0, 4)), Number(nowMonth.slice(5)) - 4 + i, 1)), key = d.toISOString().slice(0, 7); const r = byDue.filter(x => due(x)?.slice(0, 7) === key); return { key, label: monthName(key, i === 0 || key.endsWith('-01')), values: [r.filter(x => stateOf(x) === 'open').length, r.filter(x => stateOf(x) === 'done').length] }; });
  const load = Object.entries(work.filter(x => stateOf(x) === 'open').reduce<Record<string, { n: number; late: number }>>((a, x) => { for (const id of on_(x)) { const r = a[id] ?? (a[id] = { n: 0, late: 0 }); r.n++; if (isLate(x)) r.late++; } return a; }, {})).map(([key, v]) => ({ key, name: who(key), n: v.n, note: v.late ? `${v.late} ${tt('past the due date', 'lewat tarikh akhir')}` : undefined })).sort((x, y) => y.n - x.n);
  /* each segment, and each group inside it */
  const segs = SEGMENTS.map(sg => { const rows = all.filter(x => x.kind === 'activation' && sg.cats.includes(x.category) && pass(x)); return { sg, total: rows.length, done: rows.filter(x => stateOf(x) === 'done').length, stopped: rows.filter(x => stateOf(x) === 'stopped').length, groups: sg.cats.length > 1 ? sg.cats.map(k => ({ c: k, total: rows.filter(x => x.category === k).length })) : [] }; }); const segMost = Math.max(1, ...segs.map(x => x.total));
  /* the FACERINNA products as the regulatory registry (MYRA) lists them, once they have been brought in; until then, the ranges */
  const allProducts = (c.work ?? []).filter(x => x.kind === 'product'), gone = (x: WorkRow) => x.status === 'Discontinued'; const fromRegistry = allProducts.filter(x => x.category === REGISTRY);
  const products = (fromRegistry.length ? fromRegistry : allProducts).sort((x, y) => x.title.localeCompare(y.title));
  const active = all.filter(x => x.kind === 'project' && stateOf(x) === 'open' && pass(x, 'kind')).sort((x, y) => (x.ends_on ?? '9999').localeCompare(y.ends_on ?? '9999')).slice(0, 6);
  const folk = [...new Set(all.flatMap(on_))].map((id): [string, string] => [id, who(id)]).sort((a, b) => a[1].localeCompare(b[1])); const dues = [...new Set(all.map(x => due(x)?.slice(0, 7)).filter((x): x is string => Boolean(x)))].sort();
  const chosen = [f.kind ? kindName(f.kind) : tt('All work', 'Semua kerja'), f.seg && (() => { const g = SEGMENTS.find(x => x.key === f.seg)!; return tt(g.label, g.ms); })(), f.person ? who(f.person) : tt('everybody', 'semua orang'), f.state && STATES.find(x => x[0] === f.state)?.[1], f.month && monthName(f.month, true)].filter(Boolean).join(' · '); const changed = Object.values(f).some(Boolean);
  function csv() {
    const q = (v: unknown) => `"${String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`; const out = [['area', 'title', 'status', 'category', 'due', 'people'].join(',')].concat(work.map(x => [KINDS.find(k => k[0] === x.kind)?.[1] ?? x.kind, x.title, x.status, x.category, due(x) ?? '', on_(x).map(who).join('; ')].map(q).join(',')));
    const url = URL.createObjectURL(new Blob([out.join('\n')], { type: 'text/csv' })); const a = document.createElement('a'); a.href = url; a.download = `workspace-${day}.csv`; a.click(); URL.revokeObjectURL(url);
  }
  /* a folder for each area; pressing one opens its page. The figures follow the filters */
  const ICONS: Record<string, LucideIcon> = { project: FolderKanban, event: CalendarDays, training: GraduationCap, activation: Megaphone };
  const folders = [...per.map(p => ({ key: p.kind, to: p.to, title: p.label, icon: ICONS[p.kind], color: p.color, count: p.total, countLabel: tt(p.total === 1 ? 'item' : 'items', 'perkara'), meta: `${p.done} ${tt('done', 'selesai')}`,
    subtitle: <>{p.open} {OPEN().toLowerCase()}{p.late > 0 && <span className="font-semibold text-rose-700"> · {p.late} {tt('late', 'lewat')}</span>}</>, label: `${p.label}: ${tt(`${p.open} open, ${p.done} done, ${p.stopped} stopped`, `${p.open} terbuka, ${p.done} selesai, ${p.stopped} dihentikan`)}` })),
    { key: 'product', to: '/products', title: tt('Products', 'Produk'), icon: Package, color: '#8A6A00', count: allProducts.length, countLabel: tt(allProducts.length === 1 ? 'product' : 'products', 'produk'), meta: '', subtitle: `${allProducts.filter(x => !gone(x)).length} ${tt('active or coming', 'aktif atau akan datang')}`, label: `${tt('Products', 'Produk')}: ${allProducts.length}` },
    ...(c.studies && c.tickets ? [{ key: 'studies', to: '/admin/case-studies', title: tt('Case studies', 'Kajian kes'), icon: ClipboardList, color: '#1F6F78', count: sum(c.studies), countLabel: tt(sum(c.studies) === 1 ? 'study' : 'studies', 'kajian'), meta: `${sum(c.tickets)} ${tt(sum(c.tickets) === 1 ? 'ticket' : 'tickets', 'tiket')}`, subtitle: `${c.studies.open ?? 0} ${tt('open to patients', 'dibuka kepada pesakit')}`, label: `${tt('Case studies', 'Kajian kes')}: ${sum(c.studies)}, ${sum(c.tickets)} ${tt(sum(c.tickets) === 1 ? 'ticket' : 'tickets', 'tiket')}` }] : [])];
  const parts = (p: { total: number; open: number; done: number; stopped: number }, of: number) => <span className="flex h-2 gap-px overflow-hidden rounded-full bg-page" aria-hidden><span style={{ width: `${p.open / of * 100}%`, background: C1 }} /><span style={{ width: `${p.done / of * 100}%`, background: DONE }} /><span style={{ width: `${p.stopped / of * 100}%`, background: '#94A3B8' }} /></span>;
  const legend = <Legend of={[[C1, OPEN()], [DONE, tt('Done', 'Selesai')], ['#94A3B8', tt('On hold or stopped', 'Ditangguh atau dihentikan')]]} />;
  async function saveCfg() {
    if (!cfg) return; setBusy(true); setErr('');
    const { error } = await supabase.from('fx_content').update({ value: cfg }).eq('key', 'dashboard.widgets');
    setBusy(false); if (error) { setErr(message(error)); return; }
    setShown(cfg); setCfg(null);
  }
  return (
    <div className="grid grid-cols-1 gap-3 [&>*]:min-w-0" data-testid="overview">
      <header className="flex flex-wrap items-end justify-between gap-2"><div className="min-w-0"><h2 className="font-display text-xl font-semibold">{tt('Workspace dashboard', 'Papan pemuka ruang kerja')}</h2><p className="text-sm text-ink-soft">{tt('Up to', 'Sehingga')} {fmtDate(day)}</p></div>
        <div className="flex flex-wrap gap-2"><button type="button" className="btn-ghost !py-1.5 text-sm sm:hidden" aria-expanded={more} onClick={() => setMore(m => !m)}><SlidersHorizontal className="h-4 w-4" aria-hidden />{tt('Filters', 'Penapis')}</button>
          <button type="button" className="btn-ghost !py-1.5 text-sm" disabled={!changed} onClick={() => setF(NONE)} data-testid="work-reset"><RotateCcw className="h-4 w-4" aria-hidden />{tt('Reset filters', 'Set semula penapis')}</button>
          {isAdmin && <button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => { setErr(''); setCfg({ ...shown }); }} data-testid="dash-configure"><Settings2 className="h-4 w-4" aria-hidden />{tt('Configure dashboard', 'Tetapkan papan pemuka')}</button>}
          <button type="button" className="btn !py-1.5 text-sm" disabled={!work.length} onClick={csv} data-testid="work-csv"><Download className="h-4 w-4" aria-hidden />{tt('Export CSV', 'Eksport CSV')}</button></div></header>
      {cfg && <Dialog open onOpenChange={o => { if (!o) setCfg(null); }}><DialogContent>
        <DialogTitle className="text-lg font-semibold">{tt('Configure the dashboard', 'Tetapkan papan pemuka')}</DialogTitle>
        <DialogDescription className="text-sm text-ink-soft">{tt('Tick what staff see on Overview. It applies to everyone. Nobody is shown a figure for something they cannot open.', 'Tandakan apa yang dilihat kakitangan pada Gambaran keseluruhan. Ia terpakai kepada semua orang. Tiada sesiapa ditunjukkan angka bagi sesuatu yang tidak boleh mereka buka.')}</DialogDescription>
        <ul className="mt-3 grid gap-1" data-testid="dash-widgets">{WIDGETS.map(([k, label, about]) => (
          <li key={k}><label className="flex cursor-pointer items-start gap-2.5 rounded-xl p-2 hover:bg-page"><input type="checkbox" className="mt-1 h-4 w-4 accent-[#276AA5]" checked={cfg[k] !== false} onChange={e => setCfg(v => v && ({ ...v, [k]: e.target.checked }))} data-widget={k} />
            <span><span className="block text-sm font-semibold">{two(label)}</span><span className="block text-xs text-ink-soft">{two(about)}</span></span></label></li>))}</ul>
        {err && <Note tone="error">{err}</Note>}
        <div className="mt-4 flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setCfg(null)}>{tt('Cancel', 'Batal')}</button><button type="button" className="btn" disabled={busy} onClick={saveCfg}>{tt('Save', 'Simpan')}</button></div>
      </DialogContent></Dialog>}
      <div className={`card grid-cols-2 gap-2 p-3 sm:grid sm:grid-cols-5 ${more ? 'grid' : 'hidden'}`} data-testid="work-filters">
        <Pick label={tt('Area', 'Bahagian')} value={f.kind} onChange={pickOne('kind')} of={[['', tt('Every area', 'Semua bahagian')], ...KINDS.map((k): [string, string] => [k[0], kindName(k[0])])]} />
        <Pick label={tt('Segment', 'Segmen')} value={f.seg} onChange={pickOne('seg')} of={[['', tt('Every segment', 'Semua segmen')], ...SEGMENTS.map((g): [string, string] => [g.key, tt(g.label, g.ms)])]} />
        <Pick label={tt('Person', 'Orang')} value={f.person} onChange={pickOne('person')} of={[['', tt('Everyone', 'Semua orang')], ...folk]} />
        <Pick label={tt('Status', 'Status')} value={f.state} onChange={pickOne('state')} of={[['', tt('Every status', 'Semua status')], ...STATES]} />
        <Pick label={tt('Due in', 'Tarikh akhir pada')} value={f.month} onChange={pickOne('month')} of={[['', tt('Any month', 'Mana-mana bulan')], ...dues.map((m): [string, string] => [m, monthName(m, true)])]} />
      </div>
      <p className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite" data-testid="work-chosen"><b className="min-w-0 break-words">{chosen}</b><span className="text-ink-soft">{tt(`${work.length} ${work.length === 1 ? 'item' : 'items'}`, `${work.length} perkara`)}</span>{late > 0 && <Badge tone="red">{late} {tt('past the due date', 'lewat tarikh akhir')}</Badge>}</p>
      {unread}
      {/* somebody's skin comes first, and is shown whatever an admin switched off below */}
      {rx.n === null ? <Unread what={tt('The reactions to the products could not be read.', 'Tindak balas terhadap produk tidak dapat dibaca.')} why="" again={rx.again} />
        : rx.n > 0 && <Note tone="error"><span data-testid="reactions-alert">{tt(`${rx.n} ${rx.n === 1 ? 'reaction has' : 'reactions have'} not been followed up.`, `${rx.n} tindak balas belum disusuli.`)}</span> <Link to="/admin/case-studies?tab=reactions" className="font-semibold underline">{tt('Open Reactions', 'Buka Tindak balas')}</Link></Note>}
      {on('attention') && <>
      {!c.controllerReady && can('content') && <Note tone="warn">{tt('Before a case study can open to patients, Content still needs the contact for data requests (an e-mail or phone number patients can write to).', 'Sebelum kajian kes boleh dibuka kepada pesakit, Kandungan masih memerlukan hubungan untuk permintaan data (e-mel atau nombor telefon yang boleh dihubungi pesakit).')}{' '}<Link to="/admin/content" className="font-semibold underline">{tt('Open Content', 'Buka Kandungan')}</Link></Note>}
      {isAdmin && (c.asking ?? 0) > 0 && <Note><span data-testid="asking-note">{tt(`${c.asking} ${c.asking === 1 ? 'person is' : 'people are'} waiting for you to approve their staff access.`, `${c.asking} orang menunggu anda meluluskan akses kakitangan mereka.`)}</span> <Link to="/admin/members" className="font-semibold underline">{tt('Approve or decline in Members', 'Luluskan atau tolak di Ahli')}</Link></Note>}
      {c.tickets && (c.tickets.submitted ?? 0) > 0 && <Note>{tt(`${c.tickets.submitted} new ${c.tickets.submitted === 1 ? 'ticket is' : 'tickets are'} waiting to be looked at.`, `${c.tickets.submitted} tiket baharu menunggu untuk disemak.`)} <Link to="/admin/case-studies?tab=patients" className="font-semibold underline">{tt('Open Case studies', 'Buka Kajian kes')}</Link></Note>}
      {(c.stopping ?? 0) > 0 && <Note tone="warn"><span data-testid="stop-alert">{tt(`${c.stopping} ${c.stopping === 1 ? 'patient says they are' : 'patients say they are'} thinking of stopping a case study. Get in touch before they drop out.`, `${c.stopping} pesakit berkata mereka sedang berfikir untuk berhenti daripada kajian kes. Hubungi mereka sebelum mereka berhenti.`)}</span> <Link to="/admin/case-studies" className="font-semibold underline">{tt('Open Case studies', 'Buka Kajian kes')}</Link></Note>}
      </>}


      {on('chart') && <section data-widget="chart" aria-label={tt('Work by area', 'Kerja mengikut bahagian')}><ul className={`grid grid-cols-2 gap-3 [&>*]:min-w-0 ${folders.length === 5 ? 'max-lg:[&>*:last-child]:col-span-2 lg:grid-cols-5 max-lg:[&>*:last-child]:mx-auto max-lg:[&>*:last-child]:w-[calc(50%-0.375rem)]' : 'md:grid-cols-3 min-[1700px]:grid-cols-6'}`}>{folders.map(p => (
        <li key={p.key}><FolderCard {...p} data-area={p.key} /></li>))}</ul></section>}

      {on('work') && <section data-widget="work" aria-label={tt('Work', 'Kerja')}><KpiStrip items={kpis} testid="work-kpis" /></section>}

      {(on('months') || on('workload')) && <div className="grid gap-3 lg:grid-cols-3 [&>*]:min-w-0">
        {on('months') && <section data-widget="months" className={on('workload') ? 'lg:col-span-2' : 'lg:col-span-3'}><Panel title={tt('Due by month', 'Tarikh akhir mengikut bulan')} side={<Legend of={[[C1, OPEN()], [DONE, tt('Done', 'Selesai')]]} />} foot={tt('Press a month to see only what is due in it.', 'Tekan satu bulan untuk melihat hanya apa yang perlu disiapkan pada bulan itu.')}><Columns cols={cols} names={[OPEN(), tt('Done', 'Selesai')]} colors={[C1, DONE]} picked={f.month} onPick={set('month')} caption={tt('Work by the month it is due', 'Kerja mengikut bulan tarikh akhir')} /></Panel></section>}
        {on('workload') && <section data-widget="workload" className={on('months') ? '' : 'lg:col-span-3'}><Panel title={tt('Workload', 'Beban kerja')} side={<span className="text-xs text-ink-mute">{tt('open work', 'kerja terbuka')}</span>}><div className="max-h-64 overflow-y-auto pr-1" tabIndex={0} role="group" aria-label={tt('Workload', 'Beban kerja')}><Ranking rows={load} empty={tt('No open work is assigned to anyone yet.', 'Belum ada kerja terbuka yang diberikan kepada sesiapa.')} onPick={set('person')} /></div></Panel></section>}
      </div>}

      {(on('status') || on('heat')) && <div className="grid gap-3 lg:grid-cols-3 [&>*]:min-w-0">
        {on('status') && <section data-widget="status"><Panel title={tt('Status', 'Status')}><div className="flex flex-wrap items-center gap-4"><Ring parts={ring} /><ul className="grid gap-1 text-sm">{ring.map(p => <li key={p.label} className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} /><span className="text-ink-soft">{p.label}</span><b className="tabular-nums">{p.n}</b></li>)}</ul></div></Panel></section>}
        {on('heat') && <section data-widget="heat" className={on('status') ? 'lg:col-span-2' : 'lg:col-span-3'}><Panel title={tt('Due dates calendar', 'Kalendar tarikh akhir')} side={<span className="inline-flex items-center gap-1 text-xs text-ink-soft">{tt('Fewer', 'Kurang')}{[0.12, 0.35, 0.6, 0.9].map(o => <i key={o} className="h-2.5 w-2.5 rounded-[3px] bg-brand" style={{ opacity: o }} />)}{tt('More', 'Lebih')}</span>}>
          <div className="overflow-x-auto"><Heat due={dueOn} from={day} /></div><p className="mt-2 text-xs text-ink-soft">{tt('Open work due each day, for sixteen weeks from this one.', 'Kerja terbuka yang perlu disiapkan setiap hari, untuk enam belas minggu dari minggu ini.')}{late > 0 && <span className="ml-2 font-semibold text-rose-700">{late} {tt('already past the due date', 'sudah lewat tarikh akhir')}</span>}</p></Panel></section>}
      </div>}

      {(on('segments') || on('products')) && <div className="grid gap-3 lg:grid-cols-3 [&>*]:min-w-0">
        {on('segments') && <section data-widget="segments" className={on('products') ? 'lg:col-span-2' : 'lg:col-span-3'}><Panel title={tt('Segments', 'Segmen')} side={legend}><ul className="grid gap-x-6 gap-y-3 md:grid-cols-2 [&>*]:min-w-0">{segs.map(({ sg, total, done: d, stopped: st, groups }) => (
          <li key={sg.key} data-seg={sg.key}><Link to={`/work/seg/${sg.key}`} className="grid min-h-[2.75rem] content-center gap-1 rounded-lg text-sm hover:text-brand-deep lg:min-h-0" aria-label={`${tt(sg.label, sg.ms)}: ${tt(`${total} records, ${d} done`, `${total} rekod, ${d} selesai`)}`}><span className="flex items-baseline justify-between gap-2"><span className="min-w-0 break-words font-semibold">{tt(sg.label, sg.ms)}</span><b className="tabular-nums">{total}</b></span>{parts({ total, open: total - d - st, done: d, stopped: st }, segMost)}</Link>
            {groups.length > 0 && <p className="mt-1 text-xs text-ink-soft">{groups.map((g, i) => <span key={g.c}>{i > 0 && ' · '}{catName(g.c)} <b className="tabular-nums text-ink">{g.total}</b></span>)}</p>}</li>))}</ul></Panel></section>}
        {on('products') && <section data-widget="products"><Panel title={tt('Product list', 'Senarai produk')} side={<span className="text-xs text-ink-mute">{fromRegistry.length > 0 ? tt(`FACERINNA only, from the MYRA registry: ${products.length}`, `FACERINNA sahaja, daripada daftar MYRA: ${products.length}`) : products.length}</span>}>
          {products.length === 0 ? <p className="text-sm text-ink-soft">{tt('No product is listed yet.', 'Belum ada produk disenaraikan.')}</p> : (
            <ul className="-m-3 max-h-72 divide-y divide-line overflow-y-auto">{products.map(x => (
              <li key={x.id}><Link to="/products" className="flex items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-page/60"><span className="min-w-0 truncate font-semibold">{x.title}</span>
                {x.status && <Badge tone={x.status === 'Active' ? 'green' : x.status === 'Coming' ? 'blue' : 'slate'}>{tt(x.status, STATUS_MS[x.status] ?? x.status)}</Badge>}</Link></li>))}</ul>)}
        </Panel></section>}
      </div>}

      {(on('active') || (on('activity') && isAdmin && (c.acts ?? []).length > 0)) && <div className="grid gap-3 lg:grid-flow-col lg:auto-cols-fr [&>*]:min-w-0">
        {on('active') && <section data-widget="active"><Panel title={tt('Active projects', 'Projek aktif')}>
        {active.length === 0 ? <p className="text-sm text-ink-soft">{tt('No open projects.', 'Tiada projek terbuka.')}</p> : (
          <ul className="-m-3 divide-y divide-line">{active.map(x => (
            <li key={x.id}><Link to={`/work/projects/list?open=${x.id}`} className="flex items-center gap-3 p-3 hover:bg-page/60">
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{x.title}</span>
                <span className={`block text-xs ${x.ends_on && x.ends_on < day ? 'font-semibold text-rose-700' : 'text-ink-soft'}`}>{tt(x.status, STATUS_MS[x.status] ?? x.status)}{x.ends_on ? ` · ${pick('due', 'tarikh akhir', '截止')} ${fmtDate(x.ends_on)}` : ''}</span></span>
              <AvatarGroup size={26} members={(x.assignees ?? []).map(id => ({ id, name: people[id]?.name ?? tt('Former staff', 'Bekas kakitangan'), avatar: people[id]?.avatar }))} />
            </Link></li>))}</ul>)}
        </Panel></section>}
        {on('activity') && isAdmin && (c.acts ?? []).length > 0 && <section data-widget="activity"><Panel title={tt('Recent activity', 'Aktiviti terkini')} side={<Link to="/admin/activity" className="link text-sm text-brand-deep">{tt('All activity', 'Semua aktiviti')}</Link>}>
        <ul className="-m-3 divide-y divide-line">{c.acts!.map(r => (
          <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-3 p-3 text-sm"><span>{ACT[r.action] ? two(ACT[r.action]) : r.action}<span className="text-ink-soft">{r.actor && people[r.actor] ? ` · ${people[r.actor].name}` : ''}</span></span>
            <span className="text-xs text-ink-soft">{fmtWhen(r.at)}</span></li>))}</ul>
        </Panel></section>}
      </div>}

      {((on('studies') && c.studies && c.tickets) || (on('people') && c.members)) && <div className="grid gap-3 xl:grid-cols-2 [&>*]:min-w-0">
        {on('studies') && c.studies && c.tickets && <section data-widget="studies"><h2 className="mb-1.5 text-sm font-semibold">{tt('Case studies', 'Kajian kes')}</h2><KpiStrip items={[{ key: 'open', label: tt('Open to patients', 'Dibuka kepada pesakit'), value: String(c.studies.open ?? 0), to: '/admin/case-studies' }, { key: 'draft', label: tt('Drafts', 'Draf'), value: String(c.studies.draft ?? 0), to: '/admin/case-studies' }, { key: 'tickets', label: tt('Tickets issued', 'Tiket dikeluarkan'), value: String(sum(c.tickets)), to: '/admin/case-studies' }, { key: 'withdrawn', label: tt('Withdrawn', 'Menarik diri'), value: String(c.tickets.withdrawn ?? 0), to: '/admin/case-studies' }]} />
          {sum(c.tickets) > 0 && <p className="mt-2 flex flex-wrap gap-2">{ENROL_STATUSES.map(s => <span key={s} className="inline-flex items-center gap-1.5 text-sm"><Badge tone={STATUS_TONE[s]}>{tt(s, STATUS_MS[s] ?? s)}</Badge><b>{c.tickets![s] ?? 0}</b></span>)}</p>}</section>}
        {on('people') && c.members && <section data-widget="people"><h2 className="mb-1.5 text-sm font-semibold">{tt('People', 'Orang')}</h2><KpiStrip items={[{ key: 'admin', label: tt('Admins', 'Admin'), value: String(c.members.admin ?? 0), to: '/admin/members' }, { key: 'staff', label: tt('FACERINNA staff', 'Kakitangan FACERINNA'), value: String(c.members.staff ?? 0), to: '/admin/members' }, { key: 'public', label: tt('Public users', 'Pengguna awam'), value: String(c.members.public ?? 0), to: '/admin/members' }, { key: 'invites', label: tt('Invites waiting', 'Jemputan menunggu'), value: String(c.invites ?? 0), to: '/admin/members' }]} /></section>}
      </div>}

      {on('booth') && hasBooth && <section data-widget="booth">
        <Link to="/admin/booth" className="card flex items-start justify-between gap-3 p-4 transition hover:border-brand" data-testid="booth-link">
          <span><span className="block font-semibold">{tt('Booth controls', 'Kawalan booth')}</span><span className="block text-sm text-ink-soft">{tt('Games and gifts, sections of the main page, QR codes and posters, tournament, visitors. Opens here with your portal sign-in, no second log in.', 'Permainan dan hadiah, bahagian laman utama, kod QR dan poster, kejohanan, pelawat. Dibuka di sini dengan log masuk portal anda, tanpa log masuk kedua.')}</span></span>
          <SlidersHorizontal className="mt-1 h-5 w-5 shrink-0 text-brand-deep" aria-hidden />
        </Link>
      </section>}
    </div>
  );
}
