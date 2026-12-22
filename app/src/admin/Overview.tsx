import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Settings2, SlidersHorizontal } from 'lucide-react';
import { message } from '../lib/supabase';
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

/* The widgets of this page. Admins choose which ones staff see (kept in Content as dashboard.widgets). */
const WIDGETS = [
  ['attention', ['What needs attention', 'Perkara yang perlu perhatian'], ['Notes about staff requests, new tickets and missing set-up.', 'Nota tentang permintaan kakitangan, tiket baharu dan tetapan yang belum lengkap.']],
  ['work', ['Work figures', 'Angka kerja'], ['Open, overdue, on hold and done across the workspace.', 'Terbuka, lewat, ditangguh dan selesai di seluruh ruang kerja.']],
  ['chart', ['Work by area', 'Kerja mengikut bahagian'], ['A bar for each area: open, done and stopped.', 'Satu bar bagi setiap bahagian: terbuka, selesai dan dihentikan.']],
  ['status', ['Status', 'Status'], ['A ring: how much of the work is open, late, stopped and done.', 'Satu gelang: berapa banyak kerja yang terbuka, lewat, dihentikan dan selesai.']],
  ['heat', ['Due dates calendar', 'Kalendar tarikh akhir'], ['A heatmap of the next sixteen weeks: the darker the day, the more is due.', 'Peta haba enam belas minggu akan datang: lebih gelap harinya, lebih banyak yang perlu disiapkan.']],
  ['months', ['Due by month', 'Tarikh akhir mengikut bulan'], ['Bars for what falls due in each of the next six months.', 'Bar bagi apa yang perlu disiapkan dalam setiap enam bulan akan datang.']],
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
interface WorkRow { id: string; kind: string; title: string; status: string; category: string; ends_on: string | null; assignees: string[] | null }
interface Act { id: number; at: string; actor: string | null; action: string }
const KINDS: [string, string, string, string[], string[]][] = [  // kind, label, page, done, stopped
  ['project', 'Projects', '/work/projects/list', ['Done'], ['On hold', 'Cancelled']], ['event', 'Events', '/work/events', ['Done'], ['Cancelled']],
  ['training', 'Training', '/work/training', ['Final'], ['Archived']], ['activation', 'Brand activation', '/work/activation', ['Done'], ['On hold', 'Cancelled', 'Declined']],
  ['product', 'Products', '/products', [], ['Discontinued']]];
const ACT: Record<string, readonly [string, string]> = { 'member.access': ['A member\'s access changed', 'Akses seorang ahli diubah'], 'member.invited_join': ['An invited person joined', 'Orang yang dijemput telah menyertai'], 'content.save': ['Content saved', 'Kandungan disimpan'],
  'study.status': ['A case study changed status', 'Status kajian kes berubah'], 'enrolment.join': ['A patient joined', 'Seorang pesakit menyertai'], 'enrolment.status': ['A ticket changed status', 'Status tiket berubah'] };

/* "Open" is a button elsewhere, and one word cannot be both in Chinese */
const OPEN = () => pick('Open', 'Terbuka', '进行中');
const KIND_MS: Record<string, string> = { Projects: 'Projek', Events: 'Acara', Training: 'Latihan', 'Brand activation': 'Aktivasi jenama', Products: 'Produk' };
/* statuses are kept in English in the records: these are only their names */
const STATUS_MS: Record<string, string> = { Idea: 'Idea', Planning: 'Perancangan', 'In progress': 'Sedang berjalan', Review: 'Semakan', Active: 'Aktif', Coming: 'Akan datang', Discontinued: 'Dihentikan',
  submitted: 'dihantar', screening: 'saringan', accepted: 'diterima', active: 'aktif', completed: 'selesai', declined: 'ditolak', withdrawn: 'ditarik balik' };

interface Counts { work?: WorkRow[]; acts?: Act[]; stopping?: number; members?: Record<string, number>; asking?: number; invites?: number; studies?: Record<string, number>; tickets?: Record<string, number>; controllerReady: boolean }
const tally = (rows: { k: string }[] | null) => (rows ?? []).reduce<Record<string, number>>((a, r) => { a[r.k] = (a[r.k] ?? 0) + 1; return a; }, {});

function Stat({ value, label, to }: { value: number | string; label: string; to?: string }) {
  const body = <><div className="font-display text-3xl font-semibold text-brand-deep">{value}</div><div className="text-sm text-ink-soft">{label}</div></>;
  return to ? <Link to={to} className="card block p-4 transition hover:border-brand">{body}</Link> : <div className="card p-4">{body}</div>;
}

/* A ring in four parts. Nothing to show is an empty grey ring, not a broken one. */
function Ring({ parts }: { parts: { label: string; n: number; color: string }[] }) {
  const total = parts.reduce((a, p) => a + p.n, 0), R = 42, C = 2 * Math.PI * R; let at = 0;
  return (
    <svg width="120" height="120" viewBox="0 0 120 120" role="img" aria-label={`${two(['Status', 'Status'])}: ${parts.map(p => `${p.label} ${p.n}`).join(', ')}`} data-testid="status-ring">
      <circle cx="60" cy="60" r={R} fill="none" stroke="#E2E8F0" strokeWidth="14" />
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
  const { isAdmin, can } = useAuth(); const people = usePeople();
  const { lang } = useLang(); const tt = (en: string, ms: string) => lang === 'ms' ? ms : z(en);
  const [c, setC] = useState<Counts | null>(null);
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
        supabase.from('fx_items').select('id,kind,title,status,category,ends_on,assignees'),
        isAdmin ? supabase.from('fx_audit').select('id,at,actor,action').order('id', { ascending: false }).limit(6) : none,
        supabase.from('fx_content').select('value').eq('key', 'dashboard.widgets').maybeSingle(),
      ]);
      out.work = (Array.isArray(w.data) ? w.data : []) as WorkRow[]; out.acts = (Array.isArray(a.data) ? a.data : []) as Act[];
      const dv = (d.data as { value?: Partial<Shown> } | null)?.value;
      if (alive && dv && typeof dv === 'object') setShown({ ...ALL_ON, ...dv });
      const v = (ctl.data?.value ?? {}) as { name?: string; address?: string; contact?: string };
      out.controllerReady = Boolean(v.name?.trim() && v.address?.trim() && v.contact?.trim());
      if (isAdmin) {
        out.members = tally(m.data as { k: string }[] | null); out.asking = ((m.data ?? []) as unknown as { wants_staff: boolean }[]).filter(r => r.wants_staff).length;
        out.invites = i.count ?? 0;
      }
      if (can('case_studies')) { out.studies = tally(s.data as { k: string }[] | null); out.tickets = tally(t.data as { k: string }[] | null);
        out.stopping = ((t.data ?? []) as unknown as { stop_intent_at: string | null }[]).filter(r => r.stop_intent_at).length; }
      if (alive) setC(out);
    })();
    return () => { alive = false; };
  }, [isAdmin, can]);
  if (!c) return <Spinner label={tt('Loading overview', 'Memuatkan gambaran keseluruhan')} />;
  const sum = (r?: Record<string, number>) => Object.values(r ?? {}).reduce((a, b) => a + b, 0);
  const on = (k: WKey) => shown[k] !== false;
  const day = new Date().toISOString().slice(0, 10);
  const work = c.work ?? [];
  const per = KINDS.map(([kind, label, to, done, stopped]) => { const r = work.filter(x => x.kind === kind);
    const d = r.filter(x => done.includes(x.status)).length, st = r.filter(x => stopped.includes(x.status)).length;
    return { kind, label, to, total: r.length, done: d, stopped: st, open: r.length - d - st,
      overdue: r.filter(x => !done.includes(x.status) && !stopped.includes(x.status) && x.ends_on && x.ends_on < day).length }; });
  const tot = (k: 'open' | 'done' | 'stopped' | 'overdue') => per.reduce((n, p) => n + p[k], 0);
  const most = Math.max(1, ...per.map(p => p.total));
  /* the charts: all from the same rows, counted the same way as the figures above */
  const isOpen = (x: WorkRow) => { const k = KINDS.find(q => q[0] === x.kind); return !k || (!k[3].includes(x.status) && !k[4].includes(x.status)); };
  const openRows = work.filter(isOpen);
  const late = openRows.filter(x => x.ends_on && x.ends_on < day).length;
  const ring = [{ label: tt('Open, on time', 'Terbuka, tepat masa'), n: tot('open') - tot('overdue'), color: '#276AA5' }, { label: tt('Past the due date', 'Lewat tarikh akhir'), n: tot('overdue'), color: '#E11D48' },
    { label: tt('On hold or stopped', 'Ditangguh atau dihentikan'), n: tot('stopped'), color: '#94A3B8' }, { label: tt('Done', 'Selesai'), n: tot('done'), color: '#10B981' }];
  const dueOn = openRows.reduce<Record<string, number>>((a, x) => { if (x.ends_on) a[x.ends_on] = (a[x.ends_on] ?? 0) + 1; return a; }, {});
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 + i, 1)); const key = d.toISOString().slice(0, 7);
    return { key, label: d.toLocaleDateString(curLang() === 'en' ? 'en-GB' : dateLocale(), { month: 'short', timeZone: 'UTC' }), n: openRows.filter(x => x.ends_on?.slice(0, 7) === key).length }; });
  const monthMost = Math.max(1, ...months.map(m => m.n));
  const loadMap = openRows.reduce<Record<string, { n: number; late: number }>>((a, x) => { (x.assignees ?? []).forEach(id => { const r = a[id] ?? (a[id] = { n: 0, late: 0 }); r.n++; if (x.ends_on && x.ends_on < day) r.late++; }); return a; }, {});
  const load = Object.entries(loadMap).map(([id, v]) => ({ id, ...v })).sort((x, y) => y.n - x.n).slice(0, 8);
  const loadMost = Math.max(1, ...load.map(l => l.n));
  /* each segment, and each group inside it: how many records, how many done, how many planned */
  const segs = SEGMENTS.map(sg => { const rows = work.filter(x => x.kind === 'activation' && sg.cats.includes(x.category));
    const part = (r: WorkRow[]) => ({ total: r.length, done: r.filter(x => x.status === 'Done').length, stopped: r.filter(x => ['On hold', 'Cancelled', 'Declined'].includes(x.status)).length });
    return { sg, ...part(rows), groups: sg.cats.length > 1 ? sg.cats.map(c => ({ c, ...part(rows.filter(x => x.category === c)) })) : [] }; });
  const segMost = Math.max(1, ...segs.map(x => x.total));
  /* the FACERINNA products as the regulatory registry (MYRA) lists them, once they have been brought in; until then, the ranges */
  const allProducts = work.filter(x => x.kind === 'product'); const fromRegistry = allProducts.filter(x => x.category === REGISTRY);
  const products = (fromRegistry.length ? fromRegistry : allProducts).sort((x, y) => x.title.localeCompare(y.title));
  const active = work.filter(x => x.kind === 'project' && !['Done', 'On hold', 'Cancelled'].includes(x.status))
    .sort((x, y) => (x.ends_on ?? '9999').localeCompare(y.ends_on ?? '9999')).slice(0, 6);
  async function saveCfg() {
    if (!cfg) return; setBusy(true); setErr('');
    const { error } = await supabase.from('fx_content').update({ value: cfg }).eq('key', 'dashboard.widgets');
    setBusy(false); if (error) { setErr(message(error)); return; }
    setShown(cfg); setCfg(null);
  }
  return (
    <div className="grid grid-cols-1 gap-5 [&>*]:min-w-0" data-testid="overview">
      {isAdmin && <div className="flex justify-end"><button type="button" className="btn-ghost inline-flex items-center gap-1.5 !py-1.5 text-sm" onClick={() => { setErr(''); setCfg({ ...shown }); }} data-testid="dash-configure"><Settings2 className="h-4 w-4" aria-hidden />{tt('Configure dashboard', 'Tetapkan papan pemuka')}</button></div>}
      {cfg && <Dialog open onOpenChange={o => { if (!o) setCfg(null); }}><DialogContent>
        <DialogTitle className="text-lg font-semibold">{tt('Configure the dashboard', 'Tetapkan papan pemuka')}</DialogTitle>
        <DialogDescription className="text-sm text-ink-soft">{tt('Tick what staff see on Overview. It applies to everyone. Nobody is shown a figure for something they cannot open.', 'Tandakan apa yang dilihat kakitangan pada Gambaran keseluruhan. Ia terpakai kepada semua orang. Tiada sesiapa ditunjukkan angka bagi sesuatu yang tidak boleh mereka buka.')}</DialogDescription>
        <ul className="mt-3 grid gap-1" data-testid="dash-widgets">{WIDGETS.map(([k, label, about]) => (
          <li key={k}><label className="flex cursor-pointer items-start gap-2.5 rounded-xl p-2 hover:bg-page"><input type="checkbox" className="mt-1 h-4 w-4 accent-[#276AA5]" checked={cfg[k] !== false} onChange={e => setCfg(v => v && ({ ...v, [k]: e.target.checked }))} data-widget={k} />
            <span><span className="block text-sm font-semibold">{two(label)}</span><span className="block text-xs text-ink-soft">{two(about)}</span></span></label></li>))}</ul>
        {err && <Note tone="error">{err}</Note>}
        <div className="mt-4 flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setCfg(null)}>{tt('Cancel', 'Batal')}</button><button type="button" className="btn" disabled={busy} onClick={saveCfg}>{tt('Save', 'Simpan')}</button></div>
      </DialogContent></Dialog>}
      {on('attention') && <>
      {!c.controllerReady && can('content') && <Note tone="warn">{tt('Before a case study can open to patients, Content still needs the contact for data requests (an e-mail or phone number patients can write to).', 'Sebelum kajian kes boleh dibuka kepada pesakit, Kandungan masih memerlukan hubungan untuk permintaan data (e-mel atau nombor telefon yang boleh dihubungi pesakit).')}{' '}<Link to="/admin/content" className="font-semibold underline">{tt('Open Content', 'Buka Kandungan')}</Link></Note>}
      {isAdmin && (c.asking ?? 0) > 0 && <Note><span data-testid="asking-note">{tt(`${c.asking} ${c.asking === 1 ? 'person is' : 'people are'} waiting for you to approve their staff access.`, `${c.asking} orang menunggu anda meluluskan akses kakitangan mereka.`)}</span> <Link to="/admin/members" className="font-semibold underline">{tt('Approve or decline in Members', 'Luluskan atau tolak di Ahli')}</Link></Note>}
      {c.tickets && (c.tickets.submitted ?? 0) > 0 && <Note>{tt(`${c.tickets.submitted} new ${c.tickets.submitted === 1 ? 'ticket is' : 'tickets are'} waiting to be looked at.`, `${c.tickets.submitted} tiket baharu menunggu untuk disemak.`)} <Link to="/admin/case-studies" className="font-semibold underline">{tt('Open Case studies', 'Buka Kajian kes')}</Link></Note>}
      {(c.stopping ?? 0) > 0 && <Note tone="warn"><span data-testid="stop-alert">{tt(`${c.stopping} ${c.stopping === 1 ? 'patient says they are' : 'patients say they are'} thinking of stopping a case study. Get in touch before they drop out.`, `${c.stopping} pesakit berkata mereka sedang berfikir untuk berhenti daripada kajian kes. Hubungi mereka sebelum mereka berhenti.`)}</span> <Link to="/admin/case-studies" className="font-semibold underline">{tt('Open Case studies', 'Buka Kajian kes')}</Link></Note>}
      </>}

      {on('work') && <section data-widget="work"><h2 className="mb-2 font-semibold">{tt('Work', 'Kerja')}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat value={tot('open')} label={OPEN()} to="/work/projects" /><Stat value={tot('overdue')} label={tt('Past the due date', 'Lewat tarikh akhir')} to="/work/projects" />
          <Stat value={tot('stopped')} label={tt('On hold or stopped', 'Ditangguh atau dihentikan')} /><Stat value={tot('done')} label={tt('Done', 'Selesai')} />
        </div></section>}

      {on('chart') && <section data-widget="chart"><h2 className="mb-2 font-semibold">{tt('Work by area', 'Kerja mengikut bahagian')}</h2>
        <div className="card grid gap-3 p-4">
          {per.map(p => (
            <Link key={p.kind} to={p.to} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] min-h-[2.75rem] items-center gap-3 rounded-lg text-sm hover:bg-page/60 lg:min-h-0" aria-label={`${tt(p.label, KIND_MS[p.label] ?? p.label)}: ${tt(`${p.open} open, ${p.done} done, ${p.stopped} stopped`, `${p.open} terbuka, ${p.done} selesai, ${p.stopped} dihentikan`)}`}>
              <span className="truncate font-semibold">{tt(p.label, KIND_MS[p.label] ?? p.label)}</span>
              <span className="flex h-3 overflow-hidden rounded-full bg-page" aria-hidden>
                <span className="bg-brand" style={{ width: `${(p.open / most) * 100}%` }} /><span className="bg-emerald-500" style={{ width: `${(p.done / most) * 100}%` }} /><span className="bg-slate-400" style={{ width: `${(p.stopped / most) * 100}%` }} />
              </span>
              <span className="tabular-nums text-ink-soft">{p.total}</span>
            </Link>))}
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft"><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-brand" />{OPEN()}</span><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-emerald-500" />{tt('Done', 'Selesai')}</span><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-slate-400" />{tt('On hold or stopped', 'Ditangguh atau dihentikan')}</span></p>
        </div></section>}

      {(on('status') || on('heat')) && <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] [&>*]:min-w-0">
        {on('status') && <section data-widget="status"><h2 className="mb-2 font-semibold">{tt('Status', 'Status')}</h2>
          <div className="card flex flex-wrap items-center gap-4 p-4">
            <Ring parts={ring} />
            <ul className="grid gap-1 text-sm">{ring.map(p => <li key={p.label} className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} /><span className="text-ink-soft">{tt(p.label, KIND_MS[p.label] ?? p.label)}</span><b className="tabular-nums">{p.n}</b></li>)}</ul>
          </div></section>}
        {on('heat') && <section data-widget="heat"><h2 className="mb-2 font-semibold">{tt('Due dates calendar', 'Kalendar tarikh akhir')}</h2>
          <div className="card overflow-x-auto p-4"><Heat due={dueOn} from={day} />
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft"><span>{tt('Open work due each day, for sixteen weeks from this one.', 'Kerja terbuka yang perlu disiapkan setiap hari, untuk enam belas minggu dari minggu ini.')}</span>
              <span className="inline-flex items-center gap-1">{tt('Fewer', 'Kurang')}{[0.12, 0.35, 0.6, 0.9].map(o => <i key={o} className="h-2.5 w-2.5 rounded-[3px] bg-brand" style={{ opacity: o }} />)}{tt('More', 'Lebih')}</span>
              {late > 0 && <span className="font-semibold text-rose-700">{late} {tt('already past the due date', 'sudah lewat tarikh akhir')}</span>}</p></div></section>}
      </div>}

      {(on('months') || on('workload')) && <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        {on('months') && <section data-widget="months"><h2 className="mb-2 font-semibold">{tt('Due by month', 'Tarikh akhir mengikut bulan')}</h2>
          <div className="card p-4"><div className="flex h-36 items-end gap-2" role="img" aria-label={`${tt('Open work due by month', 'Kerja terbuka mengikut bulan tarikh akhir')}: ${months.map(m => `${m.label} ${m.n}`).join(', ')}`}>
            {months.map(m => <div key={m.key} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1"><span className="text-xs tabular-nums text-ink-soft">{m.n}</span>
              <span className="flex w-full flex-1 items-end"><span data-bar={m.n} className="block w-full rounded-t-md bg-brand" style={{ height: `${Math.max(3, (m.n / monthMost) * 100)}%`, opacity: m.n ? 0.85 : 0.2 }} /></span><span className="truncate text-xs text-ink-soft">{m.label}</span></div>)}
          </div></div></section>}
        {on('workload') && <section data-widget="workload"><h2 className="mb-2 font-semibold">{tt('Workload', 'Beban kerja')}</h2>
          <div className="card grid gap-2 p-4">{load.length === 0 ? <p className="text-sm text-ink-soft">{tt('No open work is assigned to anyone yet.', 'Belum ada kerja terbuka yang diberikan kepada sesiapa.')}</p> : load.map(l => (
            <div key={l.id} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm"><span className="truncate font-semibold">{people[l.id]?.name ?? tt('Former staff', 'Bekas kakitangan')}</span>
              <span className="flex h-3 overflow-hidden rounded-full bg-page" aria-hidden><span className="bg-brand" style={{ width: `${((l.n - l.late) / loadMost) * 100}%` }} /><span className="bg-rose-500" style={{ width: `${(l.late / loadMost) * 100}%` }} /></span>
              <span className="tabular-nums text-ink-soft">{l.n}</span></div>))}
            {load.length > 0 && <p className="flex flex-wrap gap-x-4 text-xs text-ink-soft"><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-brand" />{OPEN()}</span><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-rose-500" />{tt('Past the due date', 'Lewat tarikh akhir')}</span></p>}
          </div></section>}
      </div>}

      {(on('segments') || on('products')) && <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] [&>*]:min-w-0">
        {on('segments') && <section data-widget="segments"><h2 className="mb-2 font-semibold">{tt('Segments', 'Segmen')}</h2>
          <div className="card grid gap-2.5 p-4">
            {segs.map(({ sg, total, done, stopped, groups }) => (
              <div key={sg.key} data-seg={sg.key}>
                <Link to={`/work/seg/${sg.key}`} className="grid grid-cols-[minmax(0,12rem)_1fr_auto] min-h-[2.75rem] items-center gap-3 rounded-lg text-sm hover:bg-page/60 lg:min-h-0" aria-label={`${tt(sg.label, sg.ms)}: ${tt(`${total} records, ${done} done`, `${total} rekod, ${done} selesai`)}`}>
                  <span className="truncate font-semibold">{tt(sg.label, sg.ms)}</span>
                  <span className="flex h-3 overflow-hidden rounded-full bg-page" aria-hidden><span className="bg-brand" style={{ width: `${((total - done - stopped) / segMost) * 100}%` }} /><span className="bg-emerald-500" style={{ width: `${(done / segMost) * 100}%` }} /><span className="bg-slate-400" style={{ width: `${(stopped / segMost) * 100}%` }} /></span>
                  <span className="tabular-nums text-ink-soft">{total}</span>
                </Link>
                {groups.length > 0 && <p className="mt-1 flex flex-wrap gap-1.5 pl-1 text-xs text-ink-soft">{groups.map(g => <span key={g.c} className="rounded-full border border-line bg-white px-2 py-0.5">{catName(g.c)} <b className="tabular-nums text-ink">{g.total}</b></span>)}</p>}
              </div>))}
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft"><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-brand" />{OPEN()}</span><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-emerald-500" />{tt('Done', 'Selesai')}</span><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-slate-400" />{tt('On hold or stopped', 'Ditangguh atau dihentikan')}</span></p>
          </div></section>}
        {on('products') && <section data-widget="products"><h2 className="mb-2 font-semibold">{tt('Product list', 'Senarai produk')}{fromRegistry.length > 0 && <span className="ml-2 text-xs font-normal text-ink-mute">{tt(`FACERINNA only, from the MYRA registry: ${products.length}`, `FACERINNA sahaja, daripada daftar MYRA: ${products.length}`)}</span>}</h2>
          {products.length === 0 ? <p className="card p-4 text-sm text-ink-soft">{tt('No product is listed yet.', 'Belum ada produk disenaraikan.')}</p> : (
            <ul className="card max-h-80 divide-y divide-line/70 overflow-y-auto">{products.map(x => (
              <li key={x.id}><Link to="/products" className="flex items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-page/60"><span className="min-w-0 truncate font-semibold">{x.title}</span>
                {x.status && <Badge tone={x.status === 'Active' ? 'green' : x.status === 'Coming' ? 'blue' : 'slate'}>{tt(x.status, STATUS_MS[x.status] ?? x.status)}</Badge>}</Link></li>))}</ul>)}
        </section>}
      </div>}

      {on('active') && <section data-widget="active"><h2 className="mb-2 font-semibold">{tt('Active projects', 'Projek aktif')}</h2>
        {active.length === 0 ? <p className="card p-4 text-sm text-ink-soft">{tt('No open projects.', 'Tiada projek terbuka.')}</p> : (
          <ul className="card divide-y divide-line/70">{active.map(x => (
            <li key={x.id}><Link to="/work/projects/list" className="flex items-center gap-3 p-3 hover:bg-page/60">
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{x.title}</span>
                <span className={`block text-xs ${x.ends_on && x.ends_on < day ? 'font-semibold text-rose-700' : 'text-ink-soft'}`}>{tt(x.status, STATUS_MS[x.status] ?? x.status)}{x.ends_on ? ` · ${pick('due', 'tarikh akhir', '截止')} ${fmtDate(x.ends_on)}` : ''}</span></span>
              <AvatarGroup size={26} members={(x.assignees ?? []).map(id => ({ id, name: people[id]?.name ?? tt('Former staff', 'Bekas kakitangan'), avatar: people[id]?.avatar }))} />
            </Link></li>))}</ul>)}
      </section>}

      {on('people') && c.members && <section data-widget="people"><h2 className="mb-2 font-semibold">{tt('People', 'Orang')}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat value={c.members.admin ?? 0} label={tt('Admins', 'Admin')} to="/admin/members" /><Stat value={c.members.staff ?? 0} label={tt('FACERINNA staff', 'Kakitangan FACERINNA')} to="/admin/members" />
          <Stat value={c.members.public ?? 0} label={tt('Public users', 'Pengguna awam')} to="/admin/members" /><Stat value={c.invites ?? 0} label={tt('Invites waiting', 'Jemputan menunggu')} to="/admin/members" />
        </div></section>}

      {on('studies') && c.studies && c.tickets && <section data-widget="studies"><h2 className="mb-2 font-semibold">{tt('Case studies', 'Kajian kes')}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat value={c.studies.open ?? 0} label={tt('Open to patients', 'Dibuka kepada pesakit')} to="/admin/case-studies" /><Stat value={c.studies.draft ?? 0} label={tt('Drafts', 'Draf')} to="/admin/case-studies" />
          <Stat value={sum(c.tickets)} label={tt('Tickets issued', 'Tiket dikeluarkan')} to="/admin/case-studies" /><Stat value={c.tickets.withdrawn ?? 0} label={tt('Withdrawn', 'Menarik diri')} to="/admin/case-studies" />
        </div>
        {sum(c.tickets) > 0 && <div className="card mt-3 flex flex-wrap gap-2 p-4">{ENROL_STATUSES.map(s => <span key={s} className="inline-flex items-center gap-1.5 text-sm"><Badge tone={STATUS_TONE[s]}>{tt(s, STATUS_MS[s] ?? s)}</Badge><b>{c.tickets![s] ?? 0}</b></span>)}</div>}
      </section>}

      {on('activity') && isAdmin && (c.acts ?? []).length > 0 && <section data-widget="activity"><h2 className="mb-2 font-semibold">{tt('Recent activity', 'Aktiviti terkini')}</h2>
        <ul className="card divide-y divide-line/70">{c.acts!.map(r => (
          <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-3 p-3 text-sm"><span>{ACT[r.action] ? two(ACT[r.action]) : r.action}<span className="text-ink-soft">{r.actor && people[r.actor] ? ` · ${people[r.actor].name}` : ''}</span></span>
            <span className="text-xs text-ink-soft">{fmtWhen(r.at)}</span></li>))}</ul>
        <Link to="/admin/activity" className="link mt-1 text-sm text-brand-deep">{tt('All activity', 'Semua aktiviti')}</Link>
      </section>}

      {on('booth') && <section data-widget="booth"><h2 className="mb-2 font-semibold">{tt('Booth and site controls', 'Kawalan booth dan laman')}</h2>
        <Link to="/admin/booth" className="card flex items-start justify-between gap-3 p-4 transition hover:border-brand" data-testid="booth-link">
          <span><span className="block font-semibold">{tt('Booth controls', 'Kawalan booth')}</span><span className="block text-sm text-ink-soft">{tt('Games and gifts, sections of the main page, QR codes and posters, tournament, visitors. Opens here with your portal sign-in, no second log in.', 'Permainan dan hadiah, bahagian laman utama, kod QR dan poster, kejohanan, pelawat. Dibuka di sini dengan log masuk portal anda, tanpa log masuk kedua.')}</span></span>
          <SlidersHorizontal className="mt-1 h-5 w-5 shrink-0 text-brand-deep" aria-hidden />
        </Link>
      </section>}
    </div>
  );
}
