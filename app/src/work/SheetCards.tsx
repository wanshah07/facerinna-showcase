import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, ExternalLink, LayoutGrid, RefreshCw, Rows3, Search } from 'lucide-react';
import { message } from '../lib/supabase';
import { Badge, Empty, Note, Page, Spinner } from '../components/ui';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog';
import Work from './Work';
import { fetchAhead, keep, seen, useBook, useSheet, type BookInfo, type Grid } from './Activation';

/* Projects, drawn from the Brand Activation workbook: each row of a tab is a project card (or a table row), not a
   spreadsheet. The workbook stays the one copy: a card is read from it, and changing a field on a card writes that
   cell in the sheet. Nothing of it is kept in the portal's database. The portal's own project list is the second tab. */

const TITLE = /clinic|name|nama|title|event|project|program|activity|aktiviti|topic|item|brand|venue|outlet|account/i;
const STATUS = /status|progress|stage/i;
type Model = { head: number; cols: number[]; label: (c: number) => string; rows: number[]; title: number; status: number };

function model(g: Grid): Model {
  const head = Math.max(0, (g.frozenRows || 1) - 1);
  const label = (c: number) => { for (let r = head; r >= 0; r--) if (g.values[r]?.[c]) return g.values[r][c].replace(/\s+/g, ' ').trim(); return `Column ${c + 1}`; };
  const cols = Array.from({ length: g.cols }, (_, c) => c).filter(c => g.values.slice(0, head + 1).some(row => row[c] !== ''));
  const filled = (r: number, c: number) => { const v = g.values[r][c]; return v !== '' && v !== 'FALSE'; };
  const rows = Array.from({ length: g.rows }, (_, r) => r).filter(r => r > head && cols.some(c => filled(r, c) && g.kinds[r][c] !== 'c'));
  const texty = (c: number) => rows.filter(r => g.values[r][c] && !/^[\d\s.,:%/-]+$/.test(g.values[r][c]) && g.kinds[r][c] === '').length;
  const title = cols.find(c => TITLE.test(label(c)) && texty(c) > 0) ?? [...cols].sort((a, b) => texty(b) - texty(a))[0] ?? cols[0] ?? 0;
  const status = cols.find(c => c !== title && STATUS.test(label(c))) ?? -1;
  return { head, cols, label, rows, title, status };
}
const tone = (v: string): 'green' | 'amber' | 'red' | 'blue' | 'slate' =>
  /^(yes|done|complete|completed|confirmed|active|approved|selesai|closed won)\b/i.test(v) ? 'green'
    : /^(no|cancel|cancelled|rejected|declined|batal|lost)\b/i.test(v) ? 'red'
    : /tbc|pending|wait|hold|kiv|follow|progress|ongoing|planned|draft/i.test(v) ? 'amber' : v ? 'blue' : 'slate';

export default function Projects() {
  const [st] = useBook('activation');
  const [which, setWhich] = useState<'sheet' | 'portal'>(() => { try { return sessionStorage.getItem('fx.projects.tab') === 'portal' ? 'portal' : 'sheet'; } catch { return 'sheet'; } });
  if (!st) return <Page title="Projects" eyebrow="Work" wide><Spinner label="Loading" /></Page>;
  if (!st.url) return <Work kind="project" />;
  const pick = (w: 'sheet' | 'portal') => { setWhich(w); try { sessionStorage.setItem('fx.projects.tab', w); } catch { /* not kept */ } };
  return (
    <>
      <div className="px-4 pt-5 sm:px-6 2xl:px-10">
        <div className="inline-flex rounded-xl border border-line bg-white p-0.5" role="tablist" aria-label="Which projects" data-testid="projects-source">
          {([['sheet', 'Brand activation'], ['portal', 'Portal projects']] as const).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={which === k} onClick={() => pick(k)} data-source={k}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${which === k ? 'bg-brand-soft text-brand-deep' : 'text-ink-soft hover:text-ink'}`}>{l}</button>))}
        </div>
      </div>
      {which === 'portal' ? <Work kind="project" /> : <SheetCards url={st.url} />}
    </>
  );
}

function SheetCards({ url }: { url: string }) {
  const call = useSheet(url, 'activation');
  const [book, setBook] = useState<BookInfo | null>(() => seen<BookInfo>('activation'));
  const [tab, setTab] = useState(() => seen<string>('activation', '') ?? '');
  const [grid, setGridRaw] = useState<Grid | null>(() => { const t = seen<string>('activation', ''); return t ? seen<Grid>('activation', 't:' + t) : null; });
  const setGrid = useCallback((g: Grid | null | ((p: Grid | null) => Grid | null)) => setGridRaw(prev => {
    const next = typeof g === 'function' ? g(prev) : g; if (next) keep('activation', 't:' + next.tab, next); return next; }), []);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [say, setSay] = useState('');
  const [q, setQ] = useState(''); const [filter, setFilter] = useState(''); const [view, setView] = useState<'cards' | 'table'>('cards'); const [open, setOpen] = useState<number | null>(null);
  const want = useRef(tab);

  const load = useCallback(async (name: string, first = false, force = false) => {
    setBusy(true); setErr('');
    const have = name ? seen<Grid>('activation', 't:' + name)?.stamp : undefined;
    try {
      if (first) {
        const r = await call<BookInfo & { grid: Grid | null }>({ action: 'open', tab: name, have });
        if (!r.ok) setErr(r.error);
        else { const info = { title: r.title, url: r.url, tabs: r.tabs }; setBook(info); keep('activation', undefined, info);
          void fetchAhead(call, 'activation', r.tabs.map(t => t.name), r.grid?.tab ?? '');
          if (r.grid && !r.grid.same && (!want.current || want.current === r.grid.tab)) { want.current = r.grid.tab; setTab(r.grid.tab); keep('activation', '', r.grid.tab); setGrid(r.grid); } }
      } else {
        const r = await call<Grid>({ action: 'read', tab: name, have, force });
        if (!r.ok) setErr(r.error); else if (r.same) { /* unchanged */ } else if (want.current === name) setGrid(r); else keep('activation', 't:' + r.tab, r);
      }
    } catch (e) { setErr(message(e)); }
    setBusy(false);
  }, [call, setGrid]);
  useEffect(() => { void load(want.current, true); }, [load]);
  const pick = (name: string) => { want.current = name; setTab(name); keep('activation', '', name); setGridRaw(seen<Grid>('activation', 't:' + name)); setOpen(null); setFilter(''); setSay(''); void load(name); };

  async function write(r: number, c: number, value: string | boolean) {
    if (!grid) return;
    const was = grid.values[r][c], shown = typeof value === 'boolean' ? (value ? 'TRUE' : 'FALSE') : value;
    if (shown === was) return;
    const put = (v: string) => setGrid(g => g && ({ ...g, values: g.values.map((row, i) => i === r ? row.map((x, j) => j === c ? v : x) : row) }));
    put(shown); setSay('Saving…');
    try {
      const res = await call<{ now: string }>({ action: 'write', tab: grid.tab, row: r + 1, col: c + 1, value, was });
      if (res.ok) { put(res.now); setSay('Saved to the sheet.'); } else { put(res.now ?? was); setSay(''); setErr(res.error); }
    } catch (e) { put(was); setSay(''); setErr(message(e)); }
  }

  const m = useMemo(() => grid && grid.rows > 0 ? model(grid) : null, [grid]);
  const statuses = useMemo(() => m && grid && m.status >= 0 ? [...new Set(m.rows.map(r => grid.values[r][m.status]).filter(Boolean))] : [], [m, grid]);
  const shown = useMemo(() => {
    if (!m || !grid) return [];
    const needle = q.trim().toLowerCase();
    return m.rows.filter(r => (!filter || grid.values[r][m.status] === filter) && (!needle || m.cols.some(c => grid.values[r][c].toLowerCase().includes(needle))));
  }, [m, grid, q, filter]);
  const facts = (r: number, max: number) => !m || !grid ? [] : m.cols.filter(c => c !== m.title && c !== m.status && grid.kinds[r][c] !== 'c' && grid.values[r][c] !== '' && !/^(no\.?|#|bil\.?)$/i.test(m.label(c))).slice(0, max);
  const ticks = (r: number) => !m || !grid ? [] : m.cols.filter(c => grid.kinds[r][c] === 'c' && grid.values[r][c] === 'TRUE');

  return (
    <Page title="Projects" eyebrow="Work" wide aside={
      <div className="flex flex-wrap items-center gap-2">
        {say && <span className="text-sm text-ink-soft" role="status">{say}</span>}
        <button type="button" className="btn-ghost !py-2" onClick={() => tab && load(tab, false, true)} disabled={busy}><RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} aria-hidden />Reload</button>
        {book && <a className="btn-ghost !py-2" href={book.url} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" aria-hidden />Open in Google Sheets</a>}
      </div>}>
      <p className="-mt-2 mb-3 text-sm text-ink-soft">Each row of the Brand Activation workbook as a project. Open one to see and change its details; a change is written to the sheet. New rows are added on the Brand activation page or in Google Sheets.</p>
      {err && <div className="mb-3"><Note tone="error">{err}</Note></div>}
      {!book && !err && <Spinner label="Opening the workbook" />}
      {book && (
        <div className="grid grid-cols-1 gap-3 [&>*]:min-w-0" data-testid="sheet-projects">
          <div className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1" role="tablist" aria-label="Tabs of the workbook" data-testid="sheet-tabs">
            {book.tabs.map(t => <button key={t.name} type="button" role="tab" aria-selected={t.name === tab} onClick={() => pick(t.name)}
              className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition ${t.name === tab ? 'bg-brand-soft text-brand-deep' : 'text-ink-soft hover:bg-page hover:text-ink'}`}>{t.name}</button>)}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-0 flex-1"><span className="sr-only">Search</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" aria-hidden />
              <input className="field !py-2 !pl-9" type="search" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} /></label>
            {statuses.length > 0 && <select className="field !w-auto !py-2" aria-label="Status" value={filter} onChange={e => setFilter(e.target.value)}><option value="">Every status</option>{statuses.map(s => <option key={s}>{s}</option>)}</select>}
            <span className="text-sm text-ink-soft">{shown.length} of {m?.rows.length ?? 0}</span>
            <div className="inline-flex rounded-xl border border-line bg-white p-0.5" role="group" aria-label="Show as">
              {([['cards', LayoutGrid, 'Cards'], ['table', Rows3, 'Table']] as const).map(([v, Icon, l]) => <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} data-view={v}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ${view === v ? 'bg-brand-soft text-brand-deep' : 'text-ink-soft'}`}><Icon className="h-4 w-4" aria-hidden />{l}</button>)}
            </div>
          </div>
          {grid && busy && <p className="text-xs text-ink-mute" role="status">Showing what this tab last held. Checking the sheet for changes…</p>}
          {!grid && busy && <Spinner label="Loading the tab" />}
          {grid && m && !shown.length && <Empty>{m.rows.length ? 'Nothing matches.' : 'This tab has no rows yet.'}</Empty>}
          {grid && grid.rows === 0 && <Note>This tab is empty.</Note>}
          {grid && m && shown.length > 0 && view === 'cards' && (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" data-testid="sheet-cards">
              {shown.map(r => { const st = m.status >= 0 ? grid.values[r][m.status] : ''; return (
                <li key={r} className="min-w-0">
                  {/* the notched card: a corner bitten out for the way in */}
                  <button type="button" onClick={() => setOpen(r)} data-row={r + 1}
                    className="group relative block h-full w-full overflow-hidden rounded-2xl border border-line bg-white p-4 pr-12 text-left shadow-card transition hover:-translate-y-0.5 hover:border-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
                    <span className="absolute -right-px -top-px grid h-11 w-11 place-items-center rounded-bl-2xl border-b border-l border-line bg-page text-ink-soft transition group-hover:bg-brand-deep group-hover:text-white" aria-hidden><ArrowUpRight className="h-4 w-4" /></span>
                    {st && <span className="mb-1.5 block"><Badge tone={tone(st)}>{st}</Badge></span>}
                    <span className="block break-words font-semibold leading-snug">{grid.values[r][m.title] || `Row ${r + 1}`}</span>
                    <span className="mt-2 grid gap-0.5 text-[13px] text-ink-soft">
                      {facts(r, 4).map(c => <span key={c} className="block truncate"><span className="text-ink-mute">{m.label(c)}: </span>{grid.values[r][c]}</span>)}
                    </span>
                    {ticks(r).length > 0 && <span className="mt-2 flex flex-wrap gap-1">{ticks(r).slice(0, 4).map(c => <span key={c} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800"><Check className="h-3 w-3" aria-hidden />{m.label(c)}</span>)}</span>}
                  </button>
                </li>); })}
            </ul>)}
          {grid && m && shown.length > 0 && view === 'table' && (
            <div className="card overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm" data-testid="sheet-table">
              <thead className="border-b border-line bg-page/60 text-xs uppercase tracking-wide text-ink-soft"><tr>{m.cols.slice(0, 8).map(c => <th key={c} className="px-3 py-2">{m.label(c)}</th>)}</tr></thead>
              <tbody>{shown.map(r => <tr key={r} onClick={() => setOpen(r)} tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') setOpen(r); }} className="cursor-pointer border-b border-line/70 last:border-0 hover:bg-brand-soft/40 focus:bg-brand-soft/40 focus:outline-none">
                {m.cols.slice(0, 8).map(c => <td key={c} className={`max-w-[18rem] truncate px-3 py-2 ${c === m.title ? 'font-semibold' : ''}`}>{grid.kinds[r][c] === 'c' ? (grid.values[r][c] === 'TRUE' ? 'Yes' : '') : c === m.status && grid.values[r][c] ? <Badge tone={tone(grid.values[r][c])}>{grid.values[r][c]}</Badge> : grid.values[r][c]}</td>)}</tr>)}</tbody>
            </table></div>)}
        </div>
      )}
      {grid && m && open !== null && grid.values[open] && (
        <Dialog open onOpenChange={o => { if (!o) setOpen(null); }}><DialogContent wide>
          <DialogTitle className="pr-8 text-lg font-semibold">{grid.values[open][m.title] || `Row ${open + 1}`}</DialogTitle>
          <DialogDescription className="text-sm text-ink-soft">{grid.tab}, row {open + 1} of the workbook. A change here is written to the sheet.</DialogDescription>
          <div className="mt-3 grid gap-3 sm:grid-cols-2" data-testid="sheet-detail">
            {m.cols.map(c => { const k = grid.kinds[open][c], v = grid.values[open][c], id = `sd-${c}`; return (
              <div key={c} className={k === '' && v.length > 60 ? 'sm:col-span-2' : ''}>
                <label className="label" htmlFor={id}>{m.label(c)}</label>
                {k === 'c' ? <input id={id} type="checkbox" className="h-5 w-5 accent-[#276AA5]" checked={v === 'TRUE'} onChange={e => write(open, c, e.target.checked)} />
                  : typeof k === 'number' ? <select id={id} className="field !py-2" value={v} onChange={e => write(open, c, e.target.value)}><option value=""></option>{!grid.lists[k].includes(v) && v && <option value={v}>{v}</option>}{grid.lists[k].map(o => <option key={o} value={o}>{o}</option>)}</select>
                  : k === 'f' ? <p id={id} className="rounded-xl bg-page px-3 py-2 text-sm" title="Worked out by a formula in the sheet">{v || ' '}</p>
                  : <textarea id={id} key={`${open}:${c}:${v}`} className="field !py-2" rows={v.length > 60 ? 3 : 1} maxLength={2000} defaultValue={v} onBlur={e => write(open, c, e.target.value)} />}
              </div>); })}
          </div>
        </DialogContent></Dialog>)}
    </Page>
  );
}
