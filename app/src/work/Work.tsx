import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAskedTo } from '../lib/addressTab';
import { Check, ExternalLink, FolderPlus, GanttChart, ListChecks, LayoutGrid, Workflow, Paperclip, Plus, Rows3, Search, Trash2, X } from 'lucide-react';
import { InteractiveHoverButton } from '@/components/ui/interactive-hover-button';
import { AvatarGroup } from '@/components/ui/avatar';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Steps, stepValid } from '../components/ui/steps';
import { Tracker } from '@/components/ui/tracker';
import { ProjectTimeline, type TimelineAccent } from '@/components/ui/project-timeline';
import Flowchart, { type FlowEdge, type FlowStep } from '@/components/ui/flowchart';
import { usePeople, useOnline } from '../lib/people';
import { supabase, message } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { curLang, dateLocale, pick as pickOf, useLang, z } from '../lib/i18n';
import { AnimatePresence } from 'motion/react';
import { AnimatedRow } from '@/components/ui/animated-table-rows';
import { SEGMENTS, catName, stepOf, type Segment } from '../lib/segments';
import { Badge, Empty, Note, Page, Spinner, fmtDate, Failed } from '../components/ui';
import { saidSaved } from '../lib/toast';
import BulkEdit from './BulkEdit';

/* the template and the upload are only fetched on Events and on Training and slides */
const SheetUpload = lazy(() => import('./SheetUpload'));
const toMs = (en: string) => MS[en] ?? en;

export type Kind = 'project' | 'event' | 'training' | 'activation' | 'product';
interface LinkRow { label: string; url: string }
interface Item { id: string; kind: Kind; title: string; category: string; status: string; starts_on: string | null; ends_on: string | null; when_note: string; place: string; owner_name: string; summary: string; links: LinkRow[]; created_by: string | null; assigned_by: string | null; assignees: string[]; created_at: string; updated_at: string }
interface Post { id: string; item_id: string; user_id: string | null; author: string; body: string; file_path: string | null; file_name: string; created_at: string }
type Tone = 'slate' | 'blue' | 'green' | 'amber' | 'red' | 'purple';
type Dir = Record<string, string>;
type View = 'cards' | 'table' | 'timeline' | 'flow';
const ACCENT: Record<Tone, TimelineAccent> = { slate: 'slate', blue: 'sky', green: 'emerald', amber: 'amber', red: 'rose', purple: 'violet' };
/** How far along a record is, from where its status sits in the segment's own steps. */
function progressOf(r: { status: string }, cfg: { statuses: string[]; stopped: string[] }) {
  const main = cfg.statuses.filter(x => !cfg.stopped.includes(x)); const i = main.indexOf(r.status);
  return i < 0 || main.length < 2 ? 0 : Math.round((i / (main.length - 1)) * 100);
}
/** Who can be given work: active staff and admins, by name. Asked once per visit. */
let dirCache: Promise<Dir> | null = null;
function useDirectory(): Dir {
  const [d, setD] = useState<Dir>({});
  useEffect(() => {
    dirCache ??= Promise.resolve(supabase.rpc('fx_staff_directory')).then(({ data }) => Object.fromEntries(((data ?? []) as { id: string; name: string }[]).map(r => [r.id, r.name])));
    dirCache.then(setD).catch(() => setD({}));
  }, []);
  return d;
}
/** The people on a piece of work, as faces: a green dot on whoever is online now. */
function Faces({ ids, size = 24 }: { ids: string[]; size?: number }) {
  const people = usePeople(); const online = useOnline(); const { lang } = useLang();
  if (!ids.length) return null;
  return <AvatarGroup size={size} members={ids.map(id => ({ id, name: people[id]?.name ?? (lang === 'ms' ? 'Bekas kakitangan' : z('Former staff')), avatar: people[id]?.avatar, online: online.has(id) }))} />;
}
const names = (ids: string[], d: Dir, ms = false) => ids.map(i => d[i] ?? (ms ? 'Bekas kakitangan' : z('Former staff'))).join(', ');

/** What differs between the five segments. Everything else (table, form, discussion, attachments) is shared. */
interface Config { title: string; one: string; intro: string; statuses: string[]; done: string[]; stopped: string[]; categoryLabel: string; ownerLabel: string; dates: 'range' | 'due' | 'none'; place: boolean; flow?: boolean }
const CONFIG: Record<Kind, Config> = {
  project: { title: 'Projects', one: 'project', intro: 'Any staff member can add a project, move it along, attach files and discuss it here.', statuses: ['Idea', 'Planning', 'In progress', 'Review', 'Done', 'On hold', 'Cancelled'], done: ['Done'], stopped: ['On hold', 'Cancelled'], categoryLabel: 'Team or area', ownerLabel: 'Person in charge', dates: 'due', place: false, flow: true },
  event: { title: 'Events', one: 'event', intro: 'Every event, past and coming, with its files.', statuses: ['Planned', 'Confirmed', 'Done', 'Cancelled'], done: ['Done'], stopped: ['Cancelled'], categoryLabel: 'Type', ownerLabel: 'Person in charge', dates: 'range', place: true },
  training: { title: 'Training and slides', one: 'entry', intro: 'Slides and training material in one place.', statuses: ['Draft', 'Final', 'Archived'], done: ['Final'], stopped: ['Archived'], categoryLabel: 'Type', ownerLabel: 'Speaker or author', dates: 'range', place: false },
  activation: { title: 'Brand activation', one: 'entry', intro: 'CME and public events, clinic activation and the other brand activation work.', statuses: ['Planned', 'Ongoing', 'Done', 'On hold', 'Cancelled'], done: ['Done'], stopped: ['On hold', 'Cancelled'], categoryLabel: 'Sheet', ownerLabel: 'Person in charge', dates: 'range', place: true },
  product: { title: 'Products', one: 'product', intro: 'Each product range with its images and reference files.', statuses: ['Active', 'Coming', 'Discontinued'], done: [], stopped: ['Discontinued'], categoryLabel: 'Range', ownerLabel: 'Person in charge', dates: 'none', place: false },
};
/** The steps a record goes through: those of its own segment where it has some, or a CME evening that was held would read "Planned"
    on the page of all brand activation. */
function stepsFor(cfg: Config, kind: Kind, category: string): Config {
  const flow = kind === 'activation' ? SEGMENTS.find(g => g.cats.includes(category))?.flow : undefined;
  return flow ? { ...cfg, statuses: [...flow.steps.map(x => x[0]), ...flow.stopped], done: ['Done'], stopped: flow.stopped } : cfg;
}
const flowStatus = (kind: Kind, category: string, status: string) => { const flow = kind === 'activation' ? SEGMENTS.find(g => g.cats.includes(category))?.flow : undefined; return flow ? stepOf(flow, status) : status; };
const TONE: Record<string, Tone> = { Idea: 'slate', Planning: 'blue', 'In progress': 'amber', Review: 'purple', Done: 'green', 'On hold': 'slate', Cancelled: 'red', Planned: 'blue', Confirmed: 'purple', Ongoing: 'amber', Draft: 'slate', Final: 'green', Archived: 'slate', Active: 'green', Coming: 'blue', Discontinued: 'red',
  Proposed: 'slate', 'Speaker and materials': 'blue', 'Checks and approval': 'purple', 'Logistics and payment': 'amber', 'Event held': 'amber', Lead: 'slate', Contacted: 'blue', 'Meeting arranged': 'blue', Accepted: 'purple', 'Agreement signed': 'purple', 'Samples and materials sent': 'amber', Declined: 'red',
  'Protocol and costing': 'slate', 'Internal approval': 'blue', 'Ethics approval': 'purple', Recruitment: 'amber', 'Study visits': 'amber', 'Analysis and report': 'amber', Publication: 'purple' };

/* Bahasa Malaysia for the staff pages. The statuses are kept in English in the records; only their names are shown in BM. */
const MS: Record<string, string> = {
  Projects: 'Projek', Events: 'Acara', 'Training and slides': 'Latihan dan slaid', 'Brand activation': 'Aktivasi jenama', Products: 'Produk',
  project: 'projek', event: 'acara', entry: 'entri', product: 'produk',
  Idea: 'Idea', Planning: 'Perancangan', 'In progress': 'Sedang berjalan', Review: 'Semakan', Done: 'Selesai', 'On hold': 'Ditangguh', Cancelled: 'Dibatalkan',
  Planned: 'Dirancang', Confirmed: 'Disahkan', Ongoing: 'Sedang berlangsung', Draft: 'Draf', Final: 'Muktamad', Archived: 'Diarkib', Active: 'Aktif', Coming: 'Akan datang', Discontinued: 'Dihentikan',
  ...Object.fromEntries(SEGMENTS.flatMap(g => g.flow?.steps ?? []).flatMap(x => [[x[0], x[2]], [x[1], x[3]]])), Declined: 'Ditolak',
  ...Object.fromEntries(SEGMENTS.flatMap(g => [[g.label, g.ms], [g.about, g.about_ms]])),
  Open: 'Terbuka', Overdue: 'Lewat', Pending: 'Belum selesai', All: 'Semua',
  'In progress or not yet started': 'Sedang berjalan atau belum bermula', 'Past the due date': 'Lewat tarikh akhir', 'Waiting on something': 'Menunggu sesuatu', 'Completed projects': 'Projek selesai',
  'Not yet held': 'Belum diadakan', 'Not marked done': 'Belum ditanda selesai', Completed: 'Selesai', 'Every entry': 'Setiap entri',
  'Any staff member can add a project, move it along, attach files and discuss it here.': 'Mana-mana kakitangan boleh menambah projek, menggerakkannya, melampirkan fail dan membincangkannya di sini.',
  'Every event, past and coming, with its files.': 'Setiap acara, yang lalu dan akan datang, bersama failnya.',
  'Slides and training material in one place.': 'Slaid dan bahan latihan di satu tempat.',
  'CME and public events, clinic activation and the other brand activation work.': 'Acara CME dan awam, aktivasi klinik dan kerja aktivasi jenama yang lain.',
  'Each product range with its images and reference files.': 'Setiap rangkaian produk bersama imej dan fail rujukan.',
  'Team or area': 'Pasukan atau bidang', Type: 'Jenis', Sheet: 'Helaian', Range: 'Rangkaian', Group: 'Kumpulan',
  'Person in charge': 'Orang yang bertanggungjawab', 'Speaker or author': 'Penceramah atau penulis',
};
/** The page's language for the form and the record: `L` names a status or a word of the config in BM. */
function useWorkLang() {
  const { lang } = useLang(); const ms = lang === 'ms';
  return { ms, L: (en: string) => (ms ? MS[en] ?? en : z(en)), tt: (en: string, bm: string) => (ms ? bm : z(en)) };
}
const many = (one: string) => one === 'entry' ? 'entries' : one + 's';
const today = () => new Date().toISOString().slice(0, 10);
const day = (d: string | null) => d ? new Date(d + 'T00:00:00').toLocaleDateString(curLang() === 'en' ? 'en-GB' : dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const between = (a: string, b: string) => pickOf(`${a} to ${b}`, `${a} hingga ${b}`, `${a} 至 ${b}`);
const when = (i: Item) => [i.starts_on && i.ends_on && i.ends_on !== i.starts_on ? between(day(i.starts_on), day(i.ends_on)) : day(i.starts_on) || day(i.ends_on), i.when_note].filter(Boolean).join(' · ');
const MAX_FILE = 20 * 1024 * 1024;

export default function Work({ kind, segment, startView, part }: { kind: Kind; segment?: Segment; startView?: View; /** drawn inside another page, under this heading */ part?: string }) {
  /* a segment is a page of brand activation records of its own categories, under its own name */
  const cfg = useMemo(() => segment ? { ...CONFIG[kind], title: segment.label, intro: segment.about, categoryLabel: segment.cats.length > 1 ? 'Group' : CONFIG[kind].categoryLabel,
    /* a segment with steps of its own: they are its statuses, and it gets the flow */
    ...(segment.flow ? { statuses: [...segment.flow.steps.map(x => x[0]), ...segment.flow.stopped], done: ['Done'], stopped: segment.flow.stopped, flow: true } : {}) } : CONFIG[kind], [kind, segment]);
  const sheetStatus = useMemo(() => { const flow = segment?.flow; return flow ? (x: string) => stepOf(flow, x) : undefined; }, [segment]);
  const what = (step: string) => L(segment?.flow?.steps.find(x => x[0] === step)?.[1] ?? ''); const { isStaff, isAdmin, session } = useAuth();
  const { lang } = useLang(); const ms = lang === 'ms'; const L = (en: string) => ms ? (MS[en] ?? en) : z(en); const tt = (en: string, bm: string) => ms ? bm : z(en);
  const [rows, setRows] = useState<Item[] | null>(null); const [err, setErr] = useState('');
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [cat, setCat] = useState('');
  const [open, setOpen] = useState<Item | null>(null); const [edit, setEdit] = useState<Item | 'new' | null>(null);
  const dir = useDirectory(); const me = session?.user.id ?? ''; const [who, setWho] = useState<'' | 'to' | 'by'>(''); const [undated, setUndated] = useState(false); const [nobody, setNobody] = useState(false);
  /* many at once: null while nothing is being selected */
  const [picks, setPicks] = useState<Set<string> | null>(null); const toggle = (id: string) => setPicks(o => { const n = new Set(o ?? []); if (!n.delete(id)) n.add(id); return n; });
  const [quickErr, setQuickErr] = useState('');
  /* a due date or a person, set from the card itself without opening the form */
  async function quick(r: Item, patch: Partial<Item>) {
    setQuickErr('');
    const { error } = await supabase.from('fx_items').update(patch).eq('id', r.id);
    if (error) setQuickErr(message(error)); else load();
  }

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('fx_items').select('*').eq('kind', kind).order('starts_on', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false });
    if (error) { setErr(message(error)); return; }
    const mine = (data as Item[]).filter(x => !segment || segment.cats.includes(x.category)).map(x => ({ ...x, status: flowStatus(kind, x.category, x.status) }));
    setRows(mine); setOpen(o => o ? mine.find(x => x.id === o.id) ?? null : null);
  }, [kind, segment]);
  useEffect(() => { setRows(null); setQ(''); setStatus(''); setCat(''); setOpen(null); setEdit(null); setErr(''); setPicks(null); setNobody(false); load(); }, [load]);

  /* a link that names a record (Overview) opens it, once: the name is taken out of the address */
  const [address, setAddress] = useSearchParams(); const wanted = address.get('open');
  useEffect(() => { if (!wanted || !rows) return; const r = rows.find(x => x.id === wanted); if (r) setOpen(r); setAddress(o => { const n = new URLSearchParams(o); n.delete('open'); return n; }, { replace: true }); }, [wanted, rows, setAddress]);
  useAskedTo('add', () => setEdit('new'));   // after the lines above, which close what was open when the list changes

  /* cards or a table, remembered per segment; a phone starts on cards */
  /* each segment remembers its own view; a page that opens on the flow (Projects) keeps that apart too */
  const viewKey = `fx.work.view.${kind}${segment ? '.' + segment.key : ''}${startView ? '.' + startView : ''}`;
  const [view, setViewState] = useState<View>(() => {
    try { const v = localStorage.getItem(viewKey); if (v === 'cards' || v === 'table' || (v === 'timeline' && cfg.dates !== 'none') || (v === 'flow' && cfg.flow)) return v; } catch { /* private window */ }
    if (startView && (startView !== 'flow' || cfg.flow)) return startView;
    return matchMedia('(max-width: 640px)').matches ? 'cards' : 'table';
  });
  const setView = (v: View) => { setViewState(v); try { localStorage.setItem(viewKey, v); } catch { /* ignore */ } };
  const cats = useMemo(() => segment ? (segment.cats.length > 1 ? segment.cats : []) : [...new Set((rows ?? []).map(r => r.category).filter(Boolean))].sort(), [rows, segment]);
  const shown = useMemo(() => (rows ?? []).filter(r => (!status || r.status === status) && (!cat || r.category === cat)
    && (!who || (who === 'to' ? r.assignees.includes(me) : r.assigned_by === me))
    && (!undated || (!dueOf(r, cfg) && isPending(r, cfg))) && (!nobody || hasNobody(r, cfg))
    && (!q.trim() || [r.title, r.place, r.owner_name, r.summary, r.category, names(r.assignees, dir)].join(' ').toLowerCase().includes(q.trim().toLowerCase()))), [rows, q, status, cat, who, me, dir, undated, nobody, cfg]);
  if (!isStaff) return <Navigate to="/" replace />;

  const pending = (r: Item) => isPending(r, cfg);
  /* only what is on the page counts as selected: a filter chosen afterwards takes the rest out of the change */
  const chosen = picks ? shown.filter(r => picks.has(r.id)) : []; const ways = [...new Set(chosen.map(r => stepsFor(cfg, kind, r.category).statuses.join('|')))];
  const overdue = (r: Item) => pending(r) && (dueOf(r, cfg) ?? '9999') < today();
  const all = rows ?? []; const held = kind === 'event' || segment?.key === 'cme';   // these are held on a day; the rest is work that is open until it is done
  const statuses = [...cfg.statuses, ...new Set(all.map(r => r.status).filter(x => x && !cfg.statuses.includes(x)))];
  const tiles = kind === 'project'
    ? [['Open', all.filter(pending).length, 'In progress or not yet started'], ['Overdue', all.filter(overdue).length, 'Past the due date'], ['On hold', all.filter(r => r.status === 'On hold').length, 'Waiting on something'], ['Done', all.filter(r => r.status === 'Done').length, 'Completed projects']] as const
    : kind === 'activation' && !held
      ? [['Open', all.filter(pending).length, 'In progress or not yet started'], ['Overdue', all.filter(overdue).length, 'Past the due date'], ['Done', all.filter(r => cfg.done.includes(r.status)).length, 'Completed'], ['All', all.length, 'Every entry']] as const
    : held
      ? [['Coming', all.filter(r => pending(r) && (!r.starts_on || r.starts_on >= today())).length, 'Not yet held'], ['Pending', all.filter(pending).length, 'Not marked done'], ['Done', all.filter(r => cfg.done.includes(r.status)).length, 'Completed'], ['All', all.length, 'Every entry']] as const
      : null;

  return (
    <Page title={part ?? L(cfg.title)} eyebrow={part ? undefined : tt('Work', 'Kerja')} part={Boolean(part)} wide aside={<button type="button" className="btn !py-2" onClick={() => setEdit('new')}><Plus className="h-4 w-4" aria-hidden />{tt(`Add ${cfg.one}`, `Tambah ${L(cfg.one)}`)}</button>}>
      <p className="-mt-2 mb-4 text-sm text-ink-soft">{L(cfg.intro)}</p>
      {(segment ? kind === 'activation' && segment.key !== 'people' : kind === 'event' || kind === 'training') && <Suspense fallback={null}><SheetUpload kind={kind as 'event'} slug={segment?.key ?? (kind === 'event' ? 'events' : kind)} cfg={cfg} toMs={toMs} cats={cats}
        scope={segment?.cats} statusOf={sheetStatus} isAdmin={isAdmin} onSaved={load} /></Suspense>}
      {err && <div className="mb-3">{rows ? <Note tone="error">{err}</Note> : <Failed what={tt('This list could not be read.', 'Senarai ini tidak dapat dibaca.')} why={err} again={() => { setErr(''); void load(); }} />}</div>}
      {quickErr && <div className="mb-3"><Note tone="error">{quickErr}</Note></div>}
      {!rows && !err && <Spinner label={tt('Loading', 'Memuatkan')} />}
      {rows && <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0">
        {tiles && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map(([label, n, note]) => <div key={label} className="card p-4" data-tile={label}><div className={`text-2xl font-bold ${label === 'Overdue' && n ? 'text-rose-600' : ''}`}>{n}</div><div className="text-sm font-semibold">{label === 'Open' ? pickOf('Open', 'Terbuka', '进行中') : label === 'Coming' ? pickOf('Coming', 'Akan datang', '即将举行') : L(label)}</div><div className="text-xs text-ink-mute">{L(note)}</div></div>)}
        </div>}
        {cfg.flow && view !== 'flow' && <div className="card overflow-x-auto p-4" data-testid="flow">
          <h2 className="mb-3 text-sm font-semibold">{tt(`The flow: where each ${cfg.one} stands. Click a step to list what is there.`, `Aliran: kedudukan setiap ${L(cfg.one)}. Klik satu langkah untuk senaraikannya.`)}</h2>
          <ol className="flex min-w-max items-stretch gap-2">
            {cfg.statuses.filter(s => !cfg.stopped.includes(s)).map((s, i, a) => { const n = all.filter(r => r.status === s).length; return (
              <li key={s} className="flex items-stretch gap-2">
                <button type="button" onClick={() => setStatus(v => v === s ? '' : s)} aria-pressed={status === s} data-step={s}
                  title={what(s) || undefined} className={`flex h-full w-40 flex-col justify-between rounded-xl border px-3 py-2.5 text-left transition ${status === s ? 'border-brand bg-brand-soft' : 'border-line bg-white hover:border-brand'}`}>
                  <span className="block text-[0.6562rem] font-semibold uppercase tracking-wide text-ink-mute">{tt('Step', 'Langkah')} {i + 1}</span>
                  <span className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">{L(s)}</span><span className="rounded-full bg-page px-2 py-0.5 text-xs font-bold">{n}</span></span>
                </button>
                {i < a.length - 1 && <span className="h-px w-5 self-center bg-line" aria-hidden />}
              </li>); })}
          </ol>
        </div>}
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[12.5rem] flex-1"><span className="sr-only">{tt('Search', 'Cari')}</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" aria-hidden /><input className="field !py-2 !pl-9" placeholder={tt('Search', 'Cari')} value={q} onChange={e => setQ(e.target.value)} /></label>
          <select className="field !w-auto max-w-full !py-2" aria-label={tt('Status', 'Status')} value={status} onChange={e => setStatus(e.target.value)}><option value="">{tt('Every status', 'Semua status')}</option>{statuses.map(s => <option key={s} value={s}>{L(s)}</option>)}</select>
          {kind === 'project' && <select className="field !w-auto max-w-full !py-2" aria-label={tt('Whose work', 'Kerja siapa')} value={who} onChange={e => setWho(e.target.value as '' | 'to' | 'by')}><option value="">{tt("Everyone's", 'Semua orang')}</option><option value="to">{tt('My work', 'Kerja saya')}</option><option value="by">{tt('Assigned by me', 'Diberikan oleh saya')}</option></select>}
          {cfg.dates !== 'none' && <button type="button" className={`rounded-xl border px-3 py-2 text-sm font-semibold ${undated ? 'border-brand bg-brand-soft text-brand-deep' : 'border-line bg-white text-ink-soft'}`} aria-pressed={undated} onClick={() => setUndated(v => !v)} data-testid="no-due">{tt('No due date', 'Tiada tarikh akhir')} ({all.filter(r => pending(r) && !dueOf(r, cfg)).length})</button>}
          {all.length > 0 && <button type="button" className={`rounded-xl border px-3 py-2 text-sm font-semibold ${nobody ? 'border-brand bg-brand-soft text-brand-deep' : 'border-line bg-white text-ink-soft'}`} aria-pressed={nobody} onClick={() => setNobody(v => !v)} data-testid="no-person">{tt('Nobody on it', 'Tiada orang')} ({all.filter(r => hasNobody(r, cfg)).length})</button>}
          {all.length > 1 && <button type="button" className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold ${picks ? 'border-brand bg-brand-soft text-brand-deep' : 'border-line bg-white text-ink-soft'}`} aria-pressed={Boolean(picks)} onClick={() => { if (!picks && view === 'timeline') setView('table'); setPicks(picks ? null : new Set()); }} data-testid="bulk-open"><ListChecks className="h-4 w-4" aria-hidden />{tt('Select many', 'Pilih banyak')}</button>}
          {cats.length > 0 && <select className="field !w-auto max-w-full !py-2" aria-label={L(cfg.categoryLabel)} value={cat} onChange={e => setCat(e.target.value)}><option value="">{pickOf(`Every ${cfg.categoryLabel.toLowerCase()}`, `Semua ${L(cfg.categoryLabel).toLowerCase()}`, `所有${L(cfg.categoryLabel)}`)}</option>{cats.map(s => <option key={s} value={s}>{catName(s)}</option>)}</select>}
          <span className="text-sm text-ink-mute">{shown.length} {tt('of', 'daripada')} {all.length}</span>
          <div className="ml-auto inline-flex max-w-full rounded-xl border border-line bg-white p-0.5 max-sm:w-full" role="group" aria-label={tt('Show as', 'Tunjukkan sebagai')} data-testid="view-toggle">
            {([['cards', LayoutGrid, 'Cards'], ['table', Rows3, 'Table'], ...(cfg.dates !== 'none' ? [['timeline', GanttChart, 'Timeline'] as const] : []), ...(cfg.flow ? [['flow', Workflow, 'Flow'] as const] : [])] as const).map(([v, Icon, label]) => (
              <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} data-view={v}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-semibold transition max-sm:min-w-0 max-sm:flex-1 max-sm:justify-center max-sm:px-1 ${view === v ? 'bg-brand-soft text-brand-deep' : 'text-ink-soft hover:text-ink'}`}>
                <Icon className="h-4 w-4 shrink-0 max-[400px]:hidden" aria-hidden />{({ Cards: tt('Cards', 'Kad'), Table: tt('Table', 'Jadual'), Timeline: tt('Timeline', 'Garis masa'), Flow: tt('Flow', 'Aliran') } as Record<string, string>)[label] ?? label}
              </button>
            ))}
          </div>
        </div>
        {view === 'flow' && cfg.flow && (() => {
          const main = cfg.statuses.filter(x => !cfg.stopped.includes(x)); const tones = ['violet', 'sky', 'amber', 'violet', 'emerald'] as const;
          const count = (x: string) => all.filter(r => r.status === x).length;
          const steps: FlowStep[] = [
            ...main.map((x, i) => ({ id: x, row: i, x: 0.36, w: segment?.flow ? 420 : 260, kind: `${tt('Step', 'Langkah')} ${i + 1}`, tone: tones[i % tones.length], icon: count(x), title: L(x), caption: what(x) || pickOf(`${count(x)} ${count(x) === 1 ? cfg.one : many(cfg.one)}`, `${count(x)} ${L(cfg.one)}`, `${count(x)} 项`) })),
            ...cfg.stopped.map((x, i) => ({ id: x, row: Math.min(main.length - 1, 2 + i), x: 0.8, w: 200, kind: tt('Stopped', 'Berhenti'), tone: 'rose' as const, icon: count(x), title: L(x), caption: pickOf(`${count(x)} ${count(x) === 1 ? cfg.one : many(cfg.one)}`, `${count(x)} ${L(cfg.one)}`, `${count(x)} 项`) })),
          ];
          const edges: FlowEdge[] = [...main.slice(1).map((x, i) => ({ from: main[i], to: x })), ...cfg.stopped.map((x, i) => ({ from: main[Math.min(main.length - 2, 1 + i)], to: x, label: L(x).toLowerCase() }))];
          return <div><p className="mb-2 text-sm text-ink-soft">{ms ? `Aliran ${L(cfg.one)}. Tekan satu langkah untuk senaraikan apa yang ada di situ.` : z(`The flow of ${/^[aeiou]/.test(cfg.one) ? 'an' : 'a'} ${cfg.one}. Press a step to list what stands there.`)}</p><Flowchart steps={steps} edges={edges} selected={status || null} onSelect={id => setStatus(id ?? '')} /></div>;
        })()}
        {shown.length === 0 ? (all.length ? <Empty icon={Search} title={tt('Nothing matches.', 'Tiada yang sepadan.')}>{tt('Try another word, or clear the filters.', 'Cuba perkataan lain, atau kosongkan penapis.')}</Empty>
          : <Empty icon={FolderPlus} title={tt(`Add your first ${cfg.one}`, `Tambah ${L(cfg.one)} pertama anda`)} action={<InteractiveHoverButton data-testid="work-empty-add" onClick={() => setEdit('new')}>{tt(`Add ${cfg.one}`, `Tambah ${L(cfg.one)}`)}</InteractiveHoverButton>}>{tt('Nothing here yet. What you add shows on this page, on the timeline and on the board.', 'Belum ada apa-apa. Apa yang anda tambah dipaparkan di halaman ini, pada garis masa dan pada papan.')}</Empty>) : view === 'timeline' && !picks ? (
          <ProjectTimeline today={today()} title={ms ? `Garis masa ${L(cfg.title)}` : z(`${cfg.title} timeline`)} description={tt('From start to due date. A dashed bar has no due date yet. Press a bar to open it.', 'Dari mula hingga tarikh akhir. Bar putus-putus belum ada tarikh akhir. Tekan bar untuk membukanya.')} onSelect={id => { const r = shown.find(x => x.id === id); if (r) setOpen(r); }}
            items={shown.map(r => { const start = r.starts_on ?? r.created_at.slice(0, 10); const end = r.ends_on && r.ends_on >= start ? r.ends_on : new Date(new Date(start + 'T00:00:00').getTime() + 13 * 86400000).toISOString().slice(0, 10);
              return { id: r.id, title: r.title, start, end, undated: !r.ends_on, progress: progressOf(r, stepsFor(cfg, kind, r.category)), status: L(r.status), accent: ACCENT[TONE[r.status] ?? 'slate'], owner: kind === 'project' ? <Faces ids={r.assignees} size={14} /> : undefined }; })} />
        ) : view === 'cards' || view === 'flow' ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 min-[2000px]:grid-cols-5" data-testid="work-cards">
            {shown.map(r => {
              const date = cfg.dates === 'none' ? '' : (cfg.dates === 'due' ? [day(r.ends_on), r.when_note].filter(Boolean).join(' · ') : when(r));
              const who = kind === 'project' ? (r.assignees.length ? names(r.assignees, dir, ms) : '') : r.owner_name;
              return (
                <li key={r.id} className="flex min-w-0 flex-col">
                  <button type="button" onClick={() => (picks ? toggle(r.id) : setOpen(r))} data-item={r.title} aria-pressed={picks ? picks.has(r.id) : undefined}
                    className={`${picks?.has(r.id) ? '!border-brand ring-2 ring-brand ' : ''}card relative z-[1] flex w-full flex-1 flex-col gap-2 p-4 text-left transition hover:border-brand focus:outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand`}>
                    <div className="flex items-start justify-between gap-2">
                      {picks && <Tick on={picks.has(r.id)} />}
                      <span className="line-clamp-2 min-w-0 break-words font-semibold">{r.title}</span>
                      {r.status && <Badge tone={TONE[r.status] ?? 'slate'}>{L(r.status)}</Badge>}
                    </div>
                    {r.category && <span className="min-w-0 break-words text-xs font-semibold uppercase tracking-wide text-ink-mute">{catName(r.category)}</span>}
                    {r.summary && <p className="line-clamp-3 text-sm text-ink-soft">{r.summary}</p>}
                    <dl className="mt-auto grid gap-1 text-sm">
                      {date && <div className="flex gap-2"><dt className="text-ink-mute">{cfg.dates === 'due' ? tt('Due', 'Tarikh akhir') : tt('Date', 'Tarikh')}</dt><dd className={`min-w-0 break-words ${overdue(r) ? 'font-semibold text-rose-600' : 'text-ink-soft'}`}>{date}{overdue(r) && tt(' (overdue)', ' (lewat)')}</dd></div>}
                      {cfg.place && r.place && <div className="flex gap-2"><dt className="text-ink-mute">{tt('Place', 'Tempat')}</dt><dd className="min-w-0 truncate text-ink-soft">{r.place}</dd></div>}
                      {who && <div className="flex items-center gap-2"><dt className="text-ink-mute">{kind === 'project' ? tt('Assigned to', 'Diberikan kepada') : L(cfg.ownerLabel)}</dt><dd className="flex min-w-0 items-center gap-1.5 text-ink-soft">{kind === 'project' && <Faces ids={r.assignees} size={22} />}<span className="min-w-0 truncate">{who}</span></dd></div>}
                      {r.links.length > 0 && <div className="flex items-center gap-1 text-xs text-ink-mute"><Paperclip className="h-3 w-3" aria-hidden />{r.links.length} {ms ? 'pautan' : z(`link${r.links.length > 1 ? 's' : ''}`)}</div>}
                    </dl>
                  </button>
                  {cfg.dates !== 'none' && !picks && pending(r) && <div className="-mt-2 flex flex-wrap items-center gap-2 rounded-b-2xl border border-t-0 border-line bg-page/60 px-4 pb-2.5 pt-4 text-sm" data-quick={r.title}>
                    <label className="inline-flex items-center gap-1.5 text-ink-soft">{cfg.dates === 'due' || kind === 'project' ? tt('Due', 'Tarikh akhir') : tt('Ends', 'Tamat')}
                      <DueBox value={r.ends_on ?? ''} from={cfg.dates === 'range' ? r.starts_on ?? '' : ''} label={tt(`Due date of ${r.title}`, `Tarikh akhir ${r.title}`)} onSet={v => void quick(r, { ends_on: v || null })} /></label>
                    {kind === 'project' && !r.assignees.includes(me) && me && <button type="button" className="ml-auto font-semibold text-brand-deep hover:underline" onClick={() => void quick(r, { assignees: [...r.assignees, me] })}>{tt('Take it', 'Saya ambil')}</button>}
                  </div>}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="border-b border-line bg-page/60 text-xs uppercase tracking-wide text-ink-soft"><tr>
                {picks && <th className="w-10 py-2.5 pl-3"><span className="sr-only">{tt('Selected', 'Dipilih')}</span></th>}<th className="px-3 py-2.5">{cfg.title === 'Products' ? tt('Product', 'Produk') : tt('Title', 'Tajuk')}</th><th className="px-3 py-2.5">{L(cfg.categoryLabel)}</th>
                {cfg.dates !== 'none' && <th className="px-3 py-2.5">{cfg.dates === 'due' ? tt('Due', 'Tarikh akhir') : tt('Date', 'Tarikh')}</th>}
                {cfg.place && <th className="px-3 py-2.5">{tt('Place', 'Tempat')}</th>}{kind === 'project' ? <><th className="px-3 py-2.5">{tt('Assigned to', 'Diberikan kepada')}</th><th className="px-3 py-2.5">{tt('Assigned by', 'Diberikan oleh')}</th></> : <th className="px-3 py-2.5">{L(cfg.ownerLabel)}</th>}<th className="px-3 py-2.5">{tt('Status', 'Status')}</th>
              </tr></thead>
              <tbody><AnimatePresence initial={false}>{shown.map((r, i) => (
                <AnimatedRow index={i} key={r.id} onClick={() => (picks ? toggle(r.id) : setOpen(r))} tabIndex={0} aria-selected={picks ? picks.has(r.id) : undefined} onKeyDown={e => { if (picks && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(r.id); } else if (e.key === 'Enter') setOpen(r); }} className="cursor-pointer aria-selected:bg-brand-soft/60 last:border-0 hover:bg-brand-soft/40 focus:outline-none focus-visible:bg-brand-soft/40 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand" data-item={r.title}>
                  {picks && <td className="py-2.5 pl-3"><Tick on={picks.has(r.id)} /></td>}<td className="max-w-[21.25rem] px-3 py-2.5 font-semibold"><span className="line-clamp-2 break-words">{r.title}</span>{r.links.length > 0 && <span className="ml-0 mt-0.5 flex items-center gap-1 text-xs font-normal text-ink-mute"><Paperclip className="h-3 w-3" aria-hidden />{r.links.length} {ms ? 'pautan' : z(`link${r.links.length > 1 ? 's' : ''}`)}</span>}</td>
                  <td className="px-3 py-2.5 text-ink-soft">{catName(r.category) || '-'}</td>
                  {cfg.dates !== 'none' && <td className={`whitespace-nowrap px-3 py-2.5 ${overdue(r) ? 'font-semibold text-rose-600' : 'text-ink-soft'}`}>{(cfg.dates === 'due' ? [day(r.ends_on), r.when_note].filter(Boolean).join(' · ') : when(r)) || '-'}{overdue(r) && tt(' (overdue)', ' (lewat)')}</td>}
                  {cfg.place && <td className="max-w-[12.5rem] px-3 py-2.5 text-ink-soft"><span className="line-clamp-2">{r.place || '-'}</span></td>}
                  {kind === 'project'
                    ? <><td className="max-w-[15rem] px-3 py-2.5 text-ink-soft" data-assignees><span className="flex items-center gap-2"><Faces ids={r.assignees} /><span className="line-clamp-2 min-w-0">{r.assignees.length ? names(r.assignees, dir, ms) : '-'}</span></span></td><td className="px-3 py-2.5 text-ink-soft">{r.assigned_by ? names([r.assigned_by], dir, ms) : '-'}</td></>
                    : <td className="px-3 py-2.5 text-ink-soft">{r.owner_name || '-'}</td>}
                  <td className="px-3 py-2.5">{r.status ? <Badge tone={TONE[r.status] ?? 'slate'}>{L(r.status)}</Badge> : '-'}</td>
                </AnimatedRow>))}</AnimatePresence></tbody>
            </table>
          </div>)}
        {picks && <BulkEdit picked={chosen} shown={shown.length} people={dir} steps={ways.length === 1 ? ways[0].split('|') : []} stepName={L} dates={cfg.dates !== 'none'} onClose={() => setPicks(null)} onChanged={load}
          onAll={() => setPicks(chosen.length >= shown.length ? new Set() : new Set(shown.map(r => r.id)))} />}
      </div>}
      {open && !edit && <Detail dir={dir} item={open} cfg={cfg} canRemove={isAdmin || open.created_by === session?.user.id} isAdmin={isAdmin} me={session?.user.id ?? ''} onClose={() => setOpen(null)} onEdit={() => setEdit(open)} onMoved={load} onGone={() => { setOpen(null); load(); }} />}
      {edit && <Editor dir={dir} me={me} kind={kind} cfg={cfg} item={edit === 'new' ? null : edit} cats={segment ? segment.cats : cats} fixedCats={!!segment} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </Page>
  );
}

/** The day a record is due: its last day, or, for what is held on a single day, that day. */
const dueOf = (r: Item, cfg: Config) => r.ends_on ?? (cfg.dates === 'range' ? r.starts_on : null);
/* a clinic that declined is as finished as one that is done, on the page of all brand activation too */
const isPending = (r: Item, cfg: Config) => !cfg.done.includes(r.status) && !cfg.stopped.includes(r.status) && r.status !== 'Declined';
/** open, with nobody picked from the team and no name typed (as isNobodys in lib/workFigures.ts counts it) */
const hasNobody = (r: Item, cfg: Config) => isPending(r, cfg) && !r.assignees.length && !r.owner_name?.trim();
const Tick = ({ on }: { on: boolean }) => <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 ${on ? 'border-brand-deep bg-brand-deep text-white' : 'border-ink-mute'}`} aria-hidden>{on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>;
const YEARS = { min: '2000-01-01', max: '2099-12-31' };
/** A due date on a card. It is saved when the box is left, or with Enter: while a date is being typed the browser hands out one half-typed
    date after another (the year 0002, then nothing), and each of them used to be saved. */
function DueBox({ value, from, label, onSet }: { value: string; from: string; label: string; onSet: (v: string) => void }) {
  const box = useRef<HTMLInputElement>(null); const [v, setV] = useState(value); const [n, setN] = useState(0); useEffect(() => { setV(value); }, [value]);
  function put() {
    const e = box.current; if (!e) return; const d = e.value;
    /* half typed, or not a day that can be: the box goes back to what is saved */
    if (e.validity.badInput || (d && (d < (from || YEARS.min) || d > YEARS.max))) { setV(value); setN(k => k + 1); return; }
    if (d !== value) onSet(d);
  }
  return <input key={n} ref={box} type="date" {...YEARS} min={from || YEARS.min} className="field !w-auto !py-1 text-sm" value={v} aria-label={label} onChange={e => setV(e.target.value)} onBlur={put} onKeyDown={e => { if (e.key === 'Enter') put(); }} />;
}

function Shellbox({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent aria-describedby={undefined} className="[&>button:last-child]:hidden">
        <DialogTitle className="sr-only">{label}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

function Editor({ dir, me, kind, cfg, item, cats, fixedCats, onClose, onSaved }: { dir: Dir; me: string; kind: Kind; cfg: Config; item: Item | null; cats: string[]; fixedCats?: boolean; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ title: item?.title ?? '', category: item?.category ?? (fixedCats ? cats[0] ?? '' : ''), status: item?.status || cfg.statuses[0], starts_on: item?.starts_on ?? '', ends_on: item?.ends_on ?? '', when_note: item?.when_note ?? '', place: item?.place ?? '', owner_name: item?.owner_name ?? '', summary: item?.summary ?? '' });
  const [by, setBy] = useState(item?.assigned_by ?? me); const [to, setTo] = useState<string[]>(item?.assignees ?? []); const [pick, setPick] = useState('');
  const [links, setLinks] = useState<LinkRow[]>(item?.links ?? []); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const { ms, L, tt } = useWorkLang(); const own = stepsFor(cfg, kind, f.category), status = flowStatus(kind, f.category, f.status);   // the steps follow the group chosen beside them
  const heading = item ? tt(`Edit ${cfg.one}`, `Sunting ${L(cfg.one)}`) : tt(`Add ${cfg.one}`, `Tambah ${L(cfg.one)}`);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));
  /* a new entry is taken in three short steps; editing one shows everything at once */
  const stepped = !item; const [step, setStep] = useState(0); const parts = useRef<(HTMLElement | null)[]>([]);
  const part = (i: number) => ({ ref: (el: HTMLDivElement | null) => { parts.current[i] = el; }, className: stepped && step !== i ? 'hidden' : 'contents' });
  const next = () => { if (stepValid(parts.current[step])) setStep(step + 1); };
  async function save(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (stepped && step < 2) { next(); return; }
    const clean = links.map(l => ({ label: l.label.trim(), url: l.url.trim() })).filter(l => l.url);
    if (clean.some(l => !/^https:\/\/\S+$/.test(l.url))) { setErr(tt('A link must start with https://', 'Pautan mesti bermula dengan https://')); return; }
    if (cfg.dates === 'range' && f.starts_on && f.ends_on && f.ends_on < f.starts_on) { setErr(tt('The last day is before the first day.', 'Hari terakhir lebih awal daripada hari pertama.')); if (stepped) setStep(1); return; }
    const row = { ...f, status, title: f.title.trim(), starts_on: f.starts_on || null, ends_on: f.ends_on || null, links: clean, ...(kind === 'project' ? { assignees: to, assigned_by: to.length ? (by || me) : null } : {}) };
    setBusy(true);
    const { error } = item ? await supabase.from('fx_items').update(row).eq('id', item.id) : await supabase.from('fx_items').insert({ ...row, kind });
    setBusy(false); if (error) { setErr(message(error)); return; } saidSaved(f.title); onSaved();
  }
  return (
    <Shellbox label={heading} onClose={onClose}>
      <form onSubmit={save} noValidate={stepped} className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-start justify-between gap-3 sm:col-span-2"><h2 className="text-lg font-semibold">{heading}</h2><DialogClose aria-label={tt('Close', 'Tutup')} className="rounded-lg p-1.5 text-ink-soft hover:bg-page"><X className="h-5 w-5" /></DialogClose></div>
        {stepped && <div className="sm:col-span-2"><Steps labels={[tt('The basics', 'Asas'), kind === 'project' ? tt('When and who', 'Bila dan siapa') : tt('When and where', 'Bila dan di mana'), tt('Details and links', 'Butiran dan pautan')]} current={step} /></div>}
        <div {...part(0)}>
        <div className="sm:col-span-2"><label className="label" htmlFor="w-title">{tt('Title', 'Tajuk')}</label><input id="w-title" className="field" required maxLength={300} placeholder={ms ? `cth. ${kind === 'event' ? 'Hari terbuka klinik, Kuala Lumpur' : kind === 'training' ? 'Latihan produk untuk kakitangan klinik' : kind === 'product' ? 'Ceramide B5 Moisturiser' : 'Shelf talker untuk kaunter klinik'}` : z(`e.g. ${kind === 'event' ? 'Clinic open day, Kuala Lumpur' : kind === 'training' ? 'Product training for clinic staff' : kind === 'product' ? 'Ceramide B5 Moisturiser' : 'Shelf talkers for clinic counters'}`)} value={f.title} onChange={set('title')} autoFocus /></div>
        <div><label className="label" htmlFor="w-cat">{L(cfg.categoryLabel)}</label>{fixedCats
          ? <select id="w-cat" className="field" value={f.category} onChange={set('category')}>{cats.map(c => <option key={c} value={c}>{catName(c)}</option>)}</select>
          : <><input id="w-cat" className="field" maxLength={120} placeholder={tt('Type, or choose one used before', 'Taip, atau pilih yang pernah digunakan')} list="w-cats" value={f.category} onChange={set('category')} /><datalist id="w-cats">{cats.map(c => <option key={c} value={c} />)}</datalist></>}</div>
        <div><label className="label" htmlFor="w-status">{tt('Status', 'Status')}</label><select id="w-status" className="field" value={status} onChange={set('status')}>{(own.statuses.includes(status) ? own.statuses : [status, ...own.statuses]).map(s => <option key={s} value={s}>{L(s)}</option>)}</select></div>
        </div>
        <div {...part(1)}>
        {cfg.dates === 'range' && <div><label className="label" htmlFor="w-start">{tt('Date (or first day)', 'Tarikh (atau hari pertama)')}</label><input id="w-start" type="date" className="field" value={f.starts_on} onChange={set('starts_on')} /></div>}
        {cfg.dates !== 'none' && <div><label className="label" htmlFor="w-end">{cfg.dates === 'due' ? tt('Due date', 'Tarikh akhir') : tt('Last day (if more than one)', 'Hari terakhir (jika lebih daripada sehari)')}</label><input id="w-end" type="date" className="field" value={f.ends_on} onChange={set('ends_on')} /></div>}
        {cfg.dates !== 'none' && <div><label className="label" htmlFor="w-when">{tt('Time or note on the date', 'Masa atau nota tentang tarikh')}</label><input id="w-when" className="field" maxLength={200} placeholder={tt('e.g. 9am to 4pm, or TBC', 'cth. 9 pagi hingga 4 petang, atau akan dimaklumkan')} value={f.when_note} onChange={set('when_note')} /></div>}
        {cfg.place && <div><label className="label" htmlFor="w-place">{tt('Place', 'Tempat')}</label><input id="w-place" className="field" maxLength={300} placeholder={tt('e.g. Clinic name, city, or Online', 'cth. Nama klinik, bandar, atau Dalam talian')} value={f.place} onChange={set('place')} /></div>}
        {kind === 'project' ? <>
          <div><label className="label" htmlFor="w-by">{tt('Assigned by', 'Diberikan oleh')}</label><select id="w-by" className="field" value={by} onChange={e => setBy(e.target.value)}>{Object.entries(dir).map(([id, n]) => <option key={id} value={id}>{n}{id === me ? tt(' (me)', ' (saya)') : ''}</option>)}</select></div>
          <fieldset className="sm:col-span-2"><legend className="label">{tt('Assigned to', 'Diberikan kepada')}</legend>
            <div className="flex flex-wrap gap-1.5" data-testid="assignees">{to.map(id => <span key={id} className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-sm font-semibold">{dir[id] ?? tt('Former staff', 'Bekas kakitangan')}<button type="button" aria-label={tt(`Remove ${dir[id] ?? ''}`, `Buang ${dir[id] ?? ''}`)} className="text-ink-soft hover:text-rose-700" onClick={() => setTo(v => v.filter(x => x !== id))}><X className="h-3.5 w-3.5" /></button></span>)}
              {!to.length && <span className="text-sm text-ink-mute">{tt('Nobody yet.', 'Belum ada sesiapa.')}</span>}</div>
            <div className="mt-2 flex gap-2"><select id="w-to" className="field !py-2" aria-label={tt('Add a person', 'Tambah orang')} value={pick} onChange={e => setPick(e.target.value)}><option value="">{tt('Add a person…', 'Tambah orang…')}</option>{Object.entries(dir).filter(([id]) => !to.includes(id)).map(([id, n]) => <option key={id} value={id}>{n}{id === me ? tt(' (me)', ' (saya)') : ''}</option>)}</select>
              <button type="button" className="btn-ghost !py-2" disabled={!pick} onClick={() => { setTo(v => [...v, pick]); setPick(''); }}>{tt('Add', 'Tambah')}</button></div>
          </fieldset>
        </> : <div><label className="label" htmlFor="w-owner">{L(cfg.ownerLabel)}</label><input id="w-owner" className="field" maxLength={200} placeholder={tt('Name of the person', 'Nama orang itu')} value={f.owner_name} onChange={set('owner_name')} /></div>}
        </div>
        <div {...part(2)}>
        <div className="sm:col-span-2"><label className="label" htmlFor="w-sum">{tt('Details', 'Butiran')}</label><textarea id="w-sum" className="field" rows={5} maxLength={8000} placeholder={tt('What it is for, what is needed and what done looks like', 'Tujuannya, apa yang diperlukan dan bagaimana rupanya apabila siap')} value={f.summary} onChange={set('summary')} /></div>
        <fieldset className="grid gap-2 sm:col-span-2"><legend className="label">{tt('Links (Google Drive folders, slides, sheets)', 'Pautan (folder Google Drive, slaid, helaian)')}</legend>
          {links.map((l, i) => <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] gap-2">
            <input className="field !py-2" aria-label={tt('Link label', 'Label pautan')} placeholder={tt('Label', 'Label')} maxLength={200} value={l.label} onChange={e => setLinks(v => v.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
            <input className="field !py-2" aria-label={tt('Link address', 'Alamat pautan')} placeholder="https://" maxLength={1000} value={l.url} onChange={e => setLinks(v => v.map((x, j) => j === i ? { ...x, url: e.target.value } : x))} />
            <button type="button" className="rounded-lg p-2 text-rose-700 hover:bg-page" aria-label={tt('Remove link', 'Buang pautan')} onClick={() => setLinks(v => v.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button></div>)}
          {links.length < 30 && <div><button type="button" className="text-sm font-semibold text-brand-deep hover:underline" onClick={() => setLinks(v => [...v, { label: '', url: '' }])}>{tt('+ Add a link', '+ Tambah pautan')}</button></div>}
        </fieldset>
        </div>
        {err && <div className="sm:col-span-2"><Note tone="error">{err}</Note></div>}
        <div className="flex gap-2 sm:col-span-2" data-testid="editor-buttons">
          {stepped && step > 0 && <button type="button" className="btn-ghost" onClick={() => setStep(step - 1)}>{tt('Back', 'Kembali')}</button>}
          {/* keys: without them the Next button itself would turn into the submit button mid-click and send the form */}
          {stepped && step < 2 ? <button key="next" type="button" className="btn" onClick={next}>{tt('Next', 'Seterusnya')}</button> : <button key="send" className="btn" disabled={busy}>{item ? tt('Save', 'Simpan') : heading}</button>}
          <button type="button" className="btn-ghost" onClick={onClose}>{tt('Cancel', 'Batal')}</button></div>
      </form>
    </Shellbox>
  );
}

function Detail({ dir, item, cfg, canRemove, isAdmin, me, onClose, onEdit, onGone, onMoved }: { dir: Dir; item: Item; cfg: Config; canRemove: boolean; isAdmin: boolean; me: string; onClose: () => void; onEdit: () => void; onGone: () => void; onMoved: () => void }) {
  const [posts, setPosts] = useState<Post[] | null>(null); const [urls, setUrls] = useState<Record<string, string>>({});
  const [body, setBody] = useState(''); const [file, setFile] = useState<File | null>(null); const [key, setKey] = useState(0);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const { ms, L, tt } = useWorkLang(); const own = stepsFor(cfg, item.kind, item.category);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('fx_item_posts').select('*').eq('item_id', item.id).order('created_at');
    if (error) { setErr(message(error)); return; }
    setPosts(data as Post[]);
    const paths = (data as Post[]).map(p => p.file_path).filter(Boolean) as string[];
    if (paths.length) { const s = await supabase.storage.from('fx-work').createSignedUrls(paths, 600); if (!s.error) { const m: Record<string, string> = {}; for (const x of s.data ?? []) if (x.signedUrl && x.path) m[x.path] = x.signedUrl; setUrls(m); } }
  }, [item.id]);
  useEffect(() => { load(); }, [load]);
  async function post(e: FormEvent) {
    e.preventDefault(); setErr(''); if (!body.trim() && !file) return;
    if (file && file.size > MAX_FILE) { setErr(tt('That file is larger than 20 MB. Put it in Google Drive and add its link instead.', 'Fail itu melebihi 20 MB. Letakkan dalam Google Drive dan tambah pautannya.')); return; }
    setBusy(true); let path: string | null = null;
    if (file) {
      const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8);
      path = `${item.id}/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from('fx-work').upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) { setBusy(false); setErr(message(up.error)); return; }
    }
    const { error } = await supabase.from('fx_item_posts').insert({ item_id: item.id, body: body.trim(), file_path: path, file_name: file ? file.name.slice(0, 200) : '' });
    if (error && path) await supabase.storage.from('fx-work').remove([path]);
    setBusy(false); if (error) { setErr(message(error)); return; }
    setBody(''); setFile(null); setKey(k => k + 1); load();
  }
  async function removePost(p: Post) {
    if (!confirm(tt('Remove this entry?', 'Buang entri ini?'))) return;
    const { error } = await supabase.from('fx_item_posts').delete().eq('id', p.id); if (error) { setErr(message(error)); return; }
    if (p.file_path) await supabase.storage.from('fx-work').remove([p.file_path]); load();
  }
  async function move(status: string) {
    setBusy(true); setErr(''); const { error } = await supabase.from('fx_items').update({ status }).eq('id', item.id);
    setBusy(false); if (error) setErr(message(error)); else onMoved();
  }
  async function removeItem() {
    if (!confirm(ms ? `Buang ${L(cfg.one)} ini dan perbincangannya? Ini tidak boleh dibatalkan.` : z(`Remove this ${cfg.one} and its discussion? This cannot be undone.`))) return;
    const paths = (posts ?? []).map(p => p.file_path).filter(Boolean) as string[];
    const { error } = await supabase.from('fx_items').delete().eq('id', item.id); if (error) { setErr(message(error)); return; }
    if (paths.length) await supabase.storage.from('fx-work').remove(paths); onGone();
  }
  const fact = (k: string, v: string) => v ? <div className="grid grid-cols-[8.125rem_minmax(0,1fr)] gap-2 border-b border-line/70 py-1.5 text-sm"><dt className="text-ink-soft">{k}</dt><dd className="min-w-0 whitespace-pre-line break-words">{v}</dd></div> : null;
  return (
    <Shellbox label={item.title} onClose={onClose}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><div className="mb-1 flex flex-wrap items-center gap-2">{item.status && <Badge tone={TONE[item.status] ?? 'slate'}>{L(item.status)}</Badge>}{item.category && <span className="text-xs font-semibold uppercase tracking-wide text-ink-mute">{catName(item.category)}</span>}</div>
          <h2 className="break-words text-lg font-semibold">{item.title}</h2></div>
        <DialogClose aria-label={tt('Close', 'Tutup')} className="rounded-lg p-1.5 text-ink-soft hover:bg-page"><X className="h-5 w-5" /></DialogClose>
      </div>
      {(() => { const main = own.statuses.filter(x => !own.stopped.includes(x)); const at = main.indexOf(item.status); const halted = own.stopped.includes(item.status);
        return <Tracker className="mt-3" current={halted ? 0 : Math.max(0, at)} stopped={halted ? L(item.status) : undefined}
          steps={main.map((x, i) => ({ label: L(x), note: i === 0 ? tt('Added', 'Ditambah') : i === at ? tt('Where it stands now', 'Kedudukan sekarang') : undefined, when: i === 0 ? day(item.created_at.slice(0, 10)) : i === at ? `${tt('since', 'sejak')} ${day(item.updated_at.slice(0, 10))}` : i === main.length - 1 && item.ends_on ? `${pickOf('due', 'tarikh akhir', '截止')} ${day(item.ends_on)}` : undefined }))} />; })()}
      <dl className="mt-3">{fact(cfg.dates === 'due' ? tt('Due', 'Tarikh akhir') : tt('Date', 'Tarikh'), cfg.dates === 'due' ? [day(item.ends_on), item.when_note].filter(Boolean).join(' · ') : when(item))}{fact(tt('Place', 'Tempat'), item.place)}{item.kind === 'project' ? <>{fact(tt('Assigned to', 'Diberikan kepada'), names(item.assignees, dir, ms))}{fact(tt('Assigned by', 'Diberikan oleh'), item.assigned_by ? names([item.assigned_by], dir, ms) : '')}</> : fact(L(cfg.ownerLabel), item.owner_name)}{fact(tt('Details', 'Butiran'), item.summary)}{fact(tt('Last changed', 'Kali terakhir diubah'), fmtDate(item.updated_at))}</dl>
      {item.links.length > 0 && <ul className="mt-3 grid gap-1.5" data-testid="links">{item.links.map((l, i) => <li key={i}><a href={l.url} target="_blank" rel="noreferrer noopener" className="inline-flex max-w-full items-center gap-1.5 text-sm font-semibold text-brand-deep hover:underline"><ExternalLink className="h-4 w-4 shrink-0" aria-hidden /><span className="truncate">{l.label || l.url}</span></a></li>)}</ul>}
      {/* moving it along is what is done most: one choice, saved at once, without the form */}
      <div className="mt-4 flex flex-wrap items-end gap-2"><label className="min-w-0"><span className="label">{tt('Move it to', 'Gerakkan ke')}</span><select className="field !w-auto max-w-full !py-2" value={item.status} disabled={busy} onChange={e => void move(e.target.value)} data-nosave data-testid="move-to">{(own.statuses.includes(item.status) ? own.statuses : [item.status, ...own.statuses]).map(s => <option key={s} value={s}>{L(s) || '-'}</option>)}</select></label>
        <button type="button" className="btn-ghost !py-2" onClick={onEdit}>{tt('Edit', 'Sunting')}</button>{canRemove && <button type="button" className="btn-ghost !py-2 !text-rose-700" onClick={removeItem}>{tt('Remove', 'Buang')}</button>}</div>
      <section className="mt-5 border-t border-line pt-4" data-testid="discussion">
        <h3 className="mb-2 font-semibold">{tt('Discussion and attachments', 'Perbincangan dan lampiran')}</h3>
        {err && <div className="mb-2">{posts ? <Note tone="error">{err}</Note> : <Failed what={tt('The discussion could not be read.', 'Perbincangan tidak dapat dibaca.')} why={err} again={() => { setErr(''); void load(); }} />}</div>}
        {!posts && !err && <Spinner />}
        {posts && posts.length === 0 && <p className="text-sm text-ink-mute">{tt('Nothing yet. Be the first to comment.', 'Belum ada apa-apa. Jadilah yang pertama memberi komen.')}</p>}
        {posts && posts.length > 0 && <ul className="grid gap-2">{posts.map(p => (
          <li key={p.id} className="rounded-xl border border-line bg-page/40 p-3" data-post>
            <div className="flex items-center justify-between gap-2 text-xs text-ink-mute"><span><span className="font-semibold text-ink">{p.author}</span> · {fmtDate(p.created_at)}</span>
              {(isAdmin || p.user_id === me) && <button type="button" onClick={() => removePost(p)} className="text-rose-700 hover:text-rose-900" aria-label={tt('Remove entry', 'Buang entri')}><Trash2 className="h-4 w-4" /></button>}</div>
            {p.body && <p className="mt-1 whitespace-pre-line break-words text-sm">{p.body}</p>}
            {p.file_path && <a href={urls[p.file_path] || undefined} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex max-w-full items-center gap-1.5 text-sm font-semibold text-brand-deep hover:underline"><Paperclip className="h-4 w-4 shrink-0" aria-hidden /><span className="truncate">{p.file_name || tt('Attachment', 'Lampiran')}</span></a>}
          </li>))}</ul>}
        <form key={key} onSubmit={post} className="mt-3 grid gap-2">
          <label className="sr-only" htmlFor="w-post">{tt('Comment', 'Komen')}</label><textarea id="w-post" className="field" rows={2} maxLength={4000} placeholder={tt('Write a comment or an update', 'Tulis komen atau kemas kini')} value={body} onChange={e => setBody(e.target.value)} />
          <div className="flex flex-wrap items-center gap-2"><input className="field !w-auto min-w-0 flex-1 !py-1.5 text-sm" type="file" aria-label={tt('Attachment', 'Lampiran')} accept="image/jpeg,image/png,image/webp,application/pdf,.pptx,.docx,.xlsx,.csv" onChange={e => setFile(e.target.files?.[0] ?? null)} />
            <button className="btn !py-2" disabled={busy || (!body.trim() && !file)}>{busy ? tt('Sending…', 'Menghantar…') : tt('Post', 'Hantar')}</button></div>
          <p className="text-xs text-ink-mute">{tt('Attachments up to 20 MB: pictures, PDF, PowerPoint, Word, Excel. For larger files, add a Google Drive link under Edit.', 'Lampiran sehingga 20 MB: gambar, PDF, PowerPoint, Word, Excel. Untuk fail yang lebih besar, tambah pautan Google Drive di bawah Sunting.')}</p>
        </form>
      </section>
    </Shellbox>
  );
}
