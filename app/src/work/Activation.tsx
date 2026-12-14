import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { ExternalLink, Plus, RefreshCw } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { getContent } from '../lib/content';
import { useAuth } from '../auth/AuthProvider';
import { Note, Page, Spinner } from '../components/ui';
import Work from './Work';
import { seen, keep, forgetSheets, type Book } from '../lib/sheetCache';

/* Brand activation: the workbook itself, every tab, as it is in Google Sheets, and editable from here.
   The workbook is the one copy. A small Apps Script (tools/activation-sheet.gs) reads and writes it for
   signed-in FACERINNA staff; nothing from it is kept in the portal's database. With no script address set
   (Admin > Content), the page is the portal's own list, as before. */

export type { Book };
export type Tab = { name: string; rows: number; cols: number };
export type BookInfo = { title: string; url: string; tabs: Tab[] };
export type Grid = {
  tab: string; rows: number; cols: number; values: string[][]; kinds: (string | number)[][]; lists: string[][];
  bg: string[][]; fg: string[][]; bold: number[][]; align: string[][]; merges: [number, number, number, number][];
  widths: number[]; frozenRows: number; frozenCols: number; cut: boolean;
  /** what the script calls this copy: sent back as `have`, so an unchanged tab is answered with "same" */
  stamp?: string; same?: boolean;
};
export type Reply<T> = ({ ok: true } & T) | { ok: false; error: string; now?: string };

export function useSheet(url: string, book: Book = 'activation') {
  return useCallback(async <T,>(body: Record<string, unknown>): Promise<Reply<T>> => {
    const { data } = await supabase.auth.getSession();
    const res = await fetch(url, { method: 'POST', body: JSON.stringify({ ...body, book, token: data.session?.access_token ?? '' }) });
    return await res.json() as Reply<T>;
  }, [url, book]);
}

export { seen, keep, forgetSheets };

/** Once a workbook is open, its other tabs are fetched quietly one after another, so pressing a tab shows it at
    once. A tab the browser already holds is asked for with its stamp and costs one word if it has not changed. */
export async function fetchAhead(call: ReturnType<typeof useSheet>, book: Book, tabs: string[], current: string) {
  for (const name of tabs.filter(t => t !== current).slice(0, 12)) {
    try {
      const r = await call<Grid>({ action: 'read', tab: name, have: seen<Grid>(book, 't:' + name)?.stamp });
      if (r.ok && !r.same) keep(book, 't:' + r.tab, r);
    } catch { return; }
  }
}

/** The script address and, for Events and Training, the workbook an admin connected. */
export function useBook(book: Book) {
  const [st, setSt] = useState<{ url: string; id: string } | null>(null);
  useEffect(() => {
    const keys = ['activation.sheet_url', ...(book === 'activation' ? [] : [`${book}.sheet_id`])];
    getContent(keys).then(v => setSt({ url: String(v['activation.sheet_url'] ?? ''), id: book === 'activation' ? 'set' : String(v[`${book}.sheet_id`] ?? '') })).catch(() => setSt({ url: '', id: '' }));
  }, [book]);
  return [st, setSt] as const;
}

export default function Activation() {
  const { isStaff } = useAuth();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { getContent(['activation.sheet_url']).then(v => setUrl(String(v['activation.sheet_url'] ?? ''))).catch(() => setUrl('')); }, []);
  if (!isStaff) return <Navigate to="/" replace />;
  if (url === null) return <Page title="Brand activation" eyebrow="Work" wide><Spinner label="Loading" /></Page>;
  if (!url) return <><SetUp onSet={setUrl} /><Work kind="activation" /></>;
  return <Sheet url={url} book="activation" title="Brand activation" />;
}

/** Events, and Training and slides: their own workbook both ways once an admin has connected one; until then the
    portal's own list, with a box for admins to connect the workbook. */
export function SheetOr({ kind, book, title }: { kind: 'event' | 'training'; book: 'events' | 'training'; title: string }) {
  const { isStaff, isAdmin } = useAuth(); const [st, setSt] = useBook(book);
  const [v, setV] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [view, setView] = useState<'list' | 'sheet'>(() => { try { return sessionStorage.getItem(`fx.bookview.${book}`) === 'sheet' ? 'sheet' : 'list'; } catch { return 'list'; } });
  const pickView = (k: 'list' | 'sheet') => { setView(k); try { sessionStorage.setItem(`fx.bookview.${book}`, k); } catch { /* not kept */ } };
  if (!isStaff) return <Navigate to="/" replace />;
  if (!st) return <Page title={title} eyebrow="Work" wide><Spinner label="Loading" /></Page>;
  /* with a workbook connected the page has both: the portal's own dashboard (figures, cards, table, timeline) and
     the workbook. Connecting a workbook takes nothing away. */
  if (st.url && st.id) return (
    <>
      <div className="px-4 pt-5 sm:px-6 2xl:px-10">
        <div className="inline-flex rounded-xl border border-line bg-white p-0.5" role="tablist" aria-label={`${title}: dashboard or workbook`} data-testid="book-views">
          {([['list', 'Dashboard'], ['sheet', 'Workbook']] as const).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => pickView(k)} data-bookview={k}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${view === k ? 'bg-brand-soft text-brand-deep' : 'text-ink-soft hover:text-ink'}`}>{l}</button>))}
        </div>
      </div>
      {view === 'list' ? <Work kind={kind} /> : <Sheet url={st.url} book={book} title={title} onDisconnect={isAdmin ? async () => {
        if (!confirm(`Disconnect the workbook from ${title}? The Workbook tab goes away; the dashboard stays. Nothing in Google Sheets is changed.`)) return;
        const { error } = await supabase.from('fx_content').update({ value: '' }).eq('key', `${book}.sheet_id`);
        if (!error) { forgetSheets(); setSt({ ...st, id: '' }); }
      } : undefined} />}
    </>
  );
  return (
    <>
      {isAdmin && (
        <form className="mx-4 mt-6 grid gap-2 rounded-2xl border border-brand/40 bg-brand-soft/40 p-4 sm:mx-6 2xl:mx-10" data-testid="book-setup" onSubmit={async e => {
          e.preventDefault(); setErr('');
          const id = (/\/d\/([A-Za-z0-9_-]{25,80})/.exec(v) ?? /^([A-Za-z0-9_-]{25,80})$/.exec(v.trim()))?.[1];
          if (!id) { setErr('Paste the link of the Google Sheets workbook (it has /d/ and a long id in it).'); return; }
          setBusy(true);
          const { error } = await supabase.from('fx_content').update({ value: id }).eq('key', `${book}.sheet_id`);
          setBusy(false); if (error) setErr(message(error)); else { pickView('sheet'); setSt({ ...st, id }); }
        }}>
          <h2 className="font-semibold">Connect a Google Sheets workbook to {title}</h2>
          <p className="text-sm text-ink-soft">{st.url ? 'Paste the link of the workbook. The page then gets a Workbook tab showing every tab of it, editable both ways, like Brand activation. The dashboard below stays as it is. The workbook must be one that the Google account running the sheet script can open. Only admins see this box.'
            : 'First connect the sheet script on the Brand activation page. Then a workbook can be connected here.'}</p>
          {st.url && <div className="flex flex-wrap gap-2"><label className="sr-only" htmlFor="book-link">Google Sheets link</label>
            <input id="book-link" className="field min-w-0 flex-1 font-mono !text-sm" required maxLength={400} placeholder="https://docs.google.com/spreadsheets/d/…/edit" value={v} onChange={e => setV(e.target.value)} />
            <button className="btn" disabled={busy}>Connect</button></div>}
          {err && <Note tone="error">{err}</Note>}
        </form>
      )}
      <Work kind={kind} />
    </>
  );
}

/** Shown to admins while no script address is set: paste it here, no need to find it under Content. */
function SetUp({ onSet }: { onSet: (u: string) => void }) {
  const { isAdmin } = useAuth(); const [v, setV] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  if (!isAdmin) return null;
  return (
    <form className="mx-4 mt-6 grid gap-2 rounded-2xl border border-brand/40 bg-brand-soft/40 p-4 sm:mx-6 2xl:mx-10" data-testid="sheet-setup" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setErr('');
      const { error } = await supabase.from('fx_content').update({ value: v.trim() }).eq('key', 'activation.sheet_url');
      setBusy(false); if (error) setErr(message(error)); else onSet(v.trim());
    }}>
      <h2 className="font-semibold">Connect the Brand Activation workbook</h2>
      <p className="text-sm text-ink-soft">Paste the web app address of the deployed <span className="font-mono">activation-sheet.gs</span> script (it ends in /exec). The page then shows every tab of the workbook, editable both ways. Only admins see this box.</p>
      <div className="flex flex-wrap gap-2"><label className="sr-only" htmlFor="sheet-url">Script address</label>
        <input id="sheet-url" className="field min-w-0 flex-1 font-mono !text-sm" required maxLength={300} placeholder="https://script.google.com/macros/s/…/exec" value={v} onChange={e => setV(e.target.value)} />
        <button className="btn" disabled={busy}>Connect</button></div>
      {err && <Note tone="error">{err}</Note>}
    </form>
  );
}

/** The workbook as it is. `only` shows just those tabs (the People page shows its directory tabs this way), and `memo`
    keeps that page's last tab apart from the full workbook's. */
export function Sheet({ url, book: which, title, onDisconnect, only, memo = '', eyebrow = 'Work', intro, head }: { url: string; book: Book; title: string; onDisconnect?: () => void;
  only?: string[]; memo?: string; eyebrow?: string; intro?: React.ReactNode; head?: React.ReactNode }) {
  const call = useSheet(url, which);
  /* what this tab last saw comes up at once; the fresh copy replaces it when it lands */
  const [book, setBook] = useState<BookInfo | null>(() => seen<BookInfo>(which));
  const first = (t: string) => (only && !only.includes(t) ? only[0] ?? '' : t);
  const [tab, setTab] = useState(() => first(seen<string>(which, memo) ?? ''));
  const [grid, setGridRaw] = useState<Grid | null>(() => { const t = first(seen<string>(which, memo) ?? ''); return t ? seen<Grid>(which, 't:' + t) : null; });
  const setGrid = useCallback((g: Grid | null | ((p: Grid | null) => Grid | null)) => setGridRaw(prev => {
    const next = typeof g === 'function' ? g(prev) : g; if (next) keep(which, 't:' + next.tab, next); return next; }), [which]);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [say, setSay] = useState('');
  const [adding, setAdding] = useState(false);

  const want = useRef(tab);   // the tab on screen: an answer for a tab since left is kept for later, not shown
  const load = useCallback(async (name: string, force = false) => {
    setBusy(true); setErr('');
    try {
      const r = await call<Grid>({ action: 'read', tab: name, have: seen<Grid>(which, 't:' + name)?.stamp, force });
      if (!r.ok) { setErr(r.error); if (want.current === name) setGridRaw(null); }
      else if (r.same) { /* nothing changed: what is on screen is the sheet */ }
      else if (want.current === name) setGrid(r); else keep(which, 't:' + r.tab, r);
    } catch (e) { setErr(message(e)); }
    setBusy(false);
  }, [call, setGrid, which]);

  useEffect(() => {
    /* one round trip: the tab list and the tab last looked at (or the first) together */
    if (only && only.length === 0) return;
    want.current = first(want.current);
    setBusy(true);
    call<BookInfo & { grid: Grid | null }>({ action: 'open', tab: want.current, have: want.current ? seen<Grid>(which, 't:' + want.current)?.stamp : undefined }).then(r => {
      setBusy(false);
      if (!r.ok) { setErr(r.error); return; }
      const info = { title: r.title, url: r.url, tabs: r.tabs }; setBook(info); keep(which, undefined, info);
      void fetchAhead(call, which, r.tabs.map(t => t.name).filter(n => !only || only.includes(n)), r.grid?.tab ?? '');
      if (r.grid && !r.grid.same) { if (!want.current || want.current === r.grid.tab) { want.current = r.grid.tab; setTab(r.grid.tab); keep(which, memo, r.grid.tab); setGrid(r.grid); } else keep(which, 't:' + r.grid.tab, r.grid); }
      /* the answer was for another tab than the one wanted (it was not there, or a newer list): ask for the wanted one */
      if (want.current && r.grid?.tab !== want.current && r.tabs.some(t => t.name === want.current)) void load(want.current);
    }).catch(e => { setBusy(false); setErr(message(e)); });
  }, [call, setGrid, which]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (name: string) => { want.current = name; setTab(name); keep(which, memo, name); setGridRaw(seen<Grid>(which, 't:' + name)); setAdding(false); setSay(''); void load(name); };

  async function write(r: number, c: number, value: string | boolean) {
    if (!grid) return;
    const was = grid.values[r][c];
    const shown = typeof value === 'boolean' ? (value ? 'TRUE' : 'FALSE') : value;
    if (shown === was) return;
    const put = (v: string) => setGrid(g => g && ({ ...g, values: g.values.map((row, i) => i === r ? row.map((x, j) => j === c ? v : x) : row) }));
    put(shown); setSay('Saving…');
    try {
      const res = await call<{ now: string }>({ action: 'write', tab: grid.tab, row: r + 1, col: c + 1, value, was });
      if (res.ok) { put(res.now); setSay('Saved to the sheet.'); }
      else { put(res.now ?? was); setSay(''); setErr(res.error); }
    } catch (e) { put(was); setSay(''); setErr(message(e)); }
  }

  return (
    <Page title={title} eyebrow={eyebrow} wide aside={
      <div className="flex flex-wrap items-center gap-2">
        {say && <span className="text-sm text-ink-soft" role="status">{say}</span>}
        <button type="button" className="btn-ghost !py-2" onClick={() => tab && load(tab, true)} disabled={busy}><RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} aria-hidden />Reload</button>
        {book && <a className="btn-ghost !py-2" href={book.url} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" aria-hidden />Open in Google Sheets</a>}
        {onDisconnect && <button type="button" className="btn-ghost !py-2 text-sm" onClick={onDisconnect}>Disconnect</button>}
      </div>}>
      {intro ?? <p className="-mt-2 mb-3 text-sm text-ink-soft">The workbook itself, every tab. Change a cell here and it is written to the sheet; what is changed in Google Sheets shows when the page is opened or Reload is pressed. Heading rows and formulas are changed in Google Sheets.</p>}
      {head}
      {err && <div className="mb-3"><Note tone="error">{err}</Note></div>}
      {!book && !err && !(only && only.length === 0) && <Spinner label="Opening the workbook" />}
      {book && (
        <div className="grid grid-cols-1 gap-3 [&>*]:min-w-0">
          <div className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1" role="tablist" aria-label="Tabs of the workbook" data-testid="sheet-tabs">
            {book.tabs.filter(t => !only || only.includes(t.name)).map(t => (
              <button key={t.name} type="button" role="tab" aria-selected={t.name === tab} onClick={() => pick(t.name)}
                className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition ${t.name === tab ? 'bg-brand-soft text-brand-deep' : 'text-ink-soft hover:bg-page hover:text-ink'}`}>{t.name}</button>
            ))}
          </div>
          {!grid && busy && <Spinner label="Loading the tab" />}
          {grid && busy && <p className="text-xs text-ink-mute" role="status" data-testid="sheet-refreshing">Showing what this tab last held. Checking the sheet for changes…</p>}
          {grid && grid.rows === 0 && <Note>This tab is empty.</Note>}
          {grid && grid.rows > 0 && <>
            {grid.cut && <Note tone="warn">This tab is longer than the portal shows. The rest is in Google Sheets.</Note>}
            <GridView grid={grid} onWrite={write} />
            <div>
              {adding
                ? <AddRow grid={grid} onCancel={() => setAdding(false)} onAdd={async values => {
                    try {
                      const r = await call<{ row: number }>({ action: 'append', tab: grid.tab, values });
                      if (!r.ok) { setErr(r.error); return; }
                      setAdding(false); setSay('Row added to the sheet.'); void load(grid.tab, true);
                    } catch (e) { setErr(message(e)); }
                  }} />
                : <button type="button" className="btn-ghost" onClick={() => setAdding(true)}><Plus className="h-4 w-4" aria-hidden />Add a row</button>}
            </div>
          </>}
        </div>
      )}
    </Page>
  );
}

const WHITE = /^#?f{3,6}$/i;

export function GridView({ grid, onWrite }: { grid: Grid; onWrite: (r: number, c: number, v: string | boolean) => void }) {
  const [edit, setEdit] = useState<[number, number] | null>(null);
  // cells swallowed by a merge, and the span of the cell that owns it
  const { skip, span } = useMemo(() => {
    const skip = new Set<string>(), span = new Map<string, [number, number]>();
    for (const [r, c, h, w] of grid.merges) {
      span.set(`${r}:${c}`, [h, w]);
      for (let i = r; i < r + h; i++) for (let j = c; j < c + w; j++) if (i !== r || j !== c) skip.add(`${i}:${j}`);
    }
    return { skip, span };
  }, [grid.merges]);
  // columns with nothing in them at all are left out; the rest keep the sheet's own widths
  const cols = useMemo(() => Array.from({ length: grid.cols }, (_, c) => c).filter(c => grid.values.some(row => row[c] !== '')), [grid]);
  const head = grid.frozenRows || 1;
  const left = useMemo(() => { const o: number[] = []; let x = 0; for (const c of cols) { o[c] = x; x += Math.max(60, Math.min(360, grid.widths[c] ?? 100)); } return o; }, [cols, grid.widths]);

  return (
    <div className="max-h-[calc(100vh-250px)] min-h-[320px] overflow-auto rounded-xl border border-line bg-white shadow-card" data-testid="sheet-grid">
      <table className="border-separate border-spacing-0 text-[13px] leading-snug" style={{ tableLayout: 'fixed', width: cols.reduce((n, c) => n + Math.max(60, Math.min(360, grid.widths[c] ?? 100)), 0) }}>
        <colgroup>{cols.map(c => <col key={c} style={{ width: Math.max(60, Math.min(360, grid.widths[c] ?? 100)) }} />)}</colgroup>
        <tbody>
          {grid.values.map((row, r) => (
            <tr key={r}>
              {cols.map(c => {
                if (skip.has(`${r}:${c}`)) return null;
                const [h, w] = span.get(`${r}:${c}`) ?? [1, 1];
                const shownW = cols.filter(x => x >= c && x < c + w).length || 1;
                const isHead = r < head, kind = grid.kinds[r][c], v = row[c];
                const bg = grid.bg[r][c], fg = grid.fg[r][c];
                const sticky = isHead || c < grid.frozenCols;
                const style: React.CSSProperties = {
                  background: WHITE.test(bg) ? (sticky ? '#fff' : undefined) : bg, color: /^#?0{3,6}$/.test(fg) ? undefined : fg,
                  fontWeight: grid.bold[r][c] || isHead ? 600 : undefined, textAlign: (grid.align[r][c].replace('general-', '') as 'left' | 'center' | 'right') || undefined,
                  ...(isHead ? { position: 'sticky', top: r * 30, zIndex: c < grid.frozenCols ? 3 : 2 } : c < grid.frozenCols ? { position: 'sticky', left: left[c], zIndex: 1 } : {}),
                  ...(isHead && c < grid.frozenCols ? { left: left[c] } : {}),
                };
                const editing = edit && edit[0] === r && edit[1] === c;
                const can = !isHead && kind !== 'f';
                const Cell = isHead ? 'th' : 'td';
                return (
                  <Cell key={c} rowSpan={h} colSpan={shownW} style={style} data-cell={`${r + 1}:${c + 1}`}
                    className={`border-b border-r border-line/80 px-2 py-1.5 align-middle ${can && kind === '' ? 'cursor-text hover:outline hover:outline-1 hover:-outline-offset-1 hover:outline-brand' : ''}`}
                    onClick={() => { if (can && kind === '' && !editing) setEdit([r, c]); }}>
                    {kind === 'c' && !isHead
                      ? <input type="checkbox" aria-label={`Row ${r + 1}`} checked={v === 'TRUE'} onChange={e => onWrite(r, c, e.target.checked)} className="h-4 w-4 accent-[#276AA5]" />
                      : typeof kind === 'number' && !isHead
                        ? <select aria-label={`Row ${r + 1}`} value={v} onChange={e => onWrite(r, c, e.target.value)}
                            className="w-full cursor-pointer rounded-full border border-line bg-white/80 px-2 py-0.5 text-[12px] font-semibold text-ink">
                            <option value=""></option>{!grid.lists[kind].includes(v) && v && <option value={v}>{v}</option>}
                            {grid.lists[kind].map(o => <option key={o} value={o}>{o}</option>)}
                          </select>
                        : editing
                          ? <CellInput value={v} onDone={nv => { setEdit(null); if (nv !== null) onWrite(r, c, nv); }} />
                          : <span className="block whitespace-pre-wrap break-words">{v}</span>}
                  </Cell>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CellInput({ value, onDone }: { value: string; onDone: (v: string | null) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = ref.current; if (el) { el.focus(); el.select(); } }, []);
  return (
    <textarea ref={ref} defaultValue={value} rows={Math.min(6, Math.max(1, value.split('\n').length))} maxLength={2000}
      className="block w-full resize-y rounded border border-brand bg-white px-1 py-0.5 text-[13px] text-ink outline-none"
      onBlur={e => onDone(e.target.value)}
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); onDone(null); } if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onDone((e.target as HTMLTextAreaElement).value); } }} />
  );
}

function AddRow({ grid, onAdd, onCancel }: { grid: Grid; onAdd: (values: string[]) => Promise<void>; onCancel: () => void }) {
  const headRow = Math.max(0, (grid.frozenRows || 1) - 1);
  // a column's heading: its own heading cell, else the nearest one above it
  const label = (c: number) => { for (let r = headRow; r >= 0; r--) if (grid.values[r][c]) return grid.values[r][c]; return `Column ${c + 1}`; };
  const cols = Array.from({ length: grid.cols }, (_, c) => c).filter(c => grid.values.slice(0, headRow + 1).some(row => row[c] !== ''));
  const last = grid.kinds[grid.rows - 1] ?? [];
  const [vals, setVals] = useState<Record<number, string>>({}); const [busy, setBusy] = useState(false);
  return (
    <form className="card grid gap-3 p-4" onSubmit={async e => { e.preventDefault(); setBusy(true); const out = Array.from({ length: grid.cols }, (_, c) => vals[c] ?? ''); try { await onAdd(out); } finally { setBusy(false); } }}>
      <h2 className="font-semibold">A new row in "{grid.tab}"</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cols.map(c => { const k = last[c]; return (
          <div key={c}><label className="label" htmlFor={`ar-${c}`}>{label(c)}</label>
            {typeof k === 'number'
              ? <select id={`ar-${c}`} className="field !py-2" value={vals[c] ?? ''} onChange={e => setVals(v => ({ ...v, [c]: e.target.value }))}><option value=""></option>{grid.lists[k].map(o => <option key={o}>{o}</option>)}</select>
              : k === 'c' || k === 'f' ? <p className="text-xs text-ink-mute">Set in the sheet after adding.</p>
              : <input id={`ar-${c}`} className="field !py-2" maxLength={2000} value={vals[c] ?? ''} onChange={e => setVals(v => ({ ...v, [c]: e.target.value }))} />}
          </div>); })}
      </div>
      <div className="flex gap-2"><button className="btn" disabled={busy}>Add to the sheet</button><button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}
