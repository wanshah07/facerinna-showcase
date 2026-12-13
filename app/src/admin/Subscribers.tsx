import { useEffect, useMemo, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { Empty, Note, Spinner, fmtDate } from '../components/ui';
import NewsBox from './News';

interface Row { id: string; email: string; lang: string; source: string; agreed_at: string }

/** People who left their e-mail in the Subscribe box on the main page. Admins only: read, remove, export.
    Each agreed to be e-mailed, at the time shown. Remove someone when they ask to stop. */
export default function Subscribers() {
  const [rows, setRows] = useState<Row[] | null>(null); const [err, setErr] = useState(''); const [q, setQ] = useState(''); const [busy, setBusy] = useState('');
  useEffect(() => {
    supabase.from('fx_subscribers').select('id,email,lang,source,agreed_at').order('agreed_at', { ascending: false }).limit(5000)
      .then(({ data, error }) => { if (error) setErr(message(error)); else setRows(data as Row[]); });
  }, []);
  const shown = useMemo(() => (rows ?? []).filter(r => !q.trim() || r.email.includes(q.trim().toLowerCase())), [rows, q]);
  async function remove(r: Row) {
    if (!confirm(`Remove ${r.email} from the list? They will get no more news.`)) return;
    setBusy(r.id); setErr('');
    const { error } = await supabase.from('fx_subscribers').delete().eq('id', r.id);
    setBusy(''); if (error) setErr(message(error)); else setRows(v => (v ?? []).filter(x => x.id !== r.id));
  }
  function exportCsv() {
    /* a cell that a spreadsheet could read as a formula is made plain text */
    const cell = (v: string) => { const s = /^[=+\-@\t\r]/.test(v) ? "'" + v : v; return `"${s.replace(/"/g, '""')}"`; };
    const csv = ['email,language,agreed_at', ...shown.map(r => [r.email, r.lang, r.agreed_at].map(cell).join(','))].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `facerinna-subscribers-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  if (err && !rows) return <Note tone="error">{err}</Note>;
  if (!rows) return <Spinner label="Loading subscribers" />;
  return (
    <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0" data-testid="subscribers">
      <p className="text-sm text-ink-soft">People who left their e-mail in the Subscribe box on the main page and ticked the consent line. The box is switched on under Main page, Subscribe. Each mail carries an unsubscribe link that takes the reader off the list; you can also remove an address here.</p>
      {err && <Note tone="error">{err}</Note>}
      <NewsBox total={rows.length} />
      <div className="flex flex-wrap items-center gap-2">
        <input className="field !w-auto min-w-0 flex-1 !py-2" type="search" placeholder="Search e-mail" aria-label="Search subscribers" value={q} onChange={e => setQ(e.target.value)} />
        <span className="text-sm text-ink-soft">{shown.length} of {rows.length}</span>
        <button type="button" className="btn-ghost !py-2 text-sm" onClick={exportCsv} disabled={!shown.length}><Download className="h-4 w-4" aria-hidden />Export CSV</button>
      </div>
      {!shown.length ? <Empty>{rows.length ? 'No address matches.' : 'Nobody has subscribed yet.'}</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="border-b border-line bg-page/60 text-xs uppercase tracking-wide text-ink-soft"><tr><th className="px-3 py-2">E-mail</th><th className="px-3 py-2">Language</th><th className="px-3 py-2">Agreed on</th><th className="px-3 py-2"><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>{shown.map(r => (
              <tr key={r.id} className="border-b border-line/70 last:border-0">
                <td className="break-all px-3 py-2 font-semibold">{r.email}</td><td className="px-3 py-2">{r.lang === 'ms' ? 'Bahasa Malaysia' : 'English'}</td><td className="whitespace-nowrap px-3 py-2">{fmtDate(r.agreed_at)}</td>
                <td className="px-3 py-2 text-right"><button type="button" onClick={() => remove(r)} disabled={busy === r.id} className="rounded-lg p-1.5 text-ink-soft hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40" aria-label={`Remove ${r.email}`}><Trash2 className="h-4 w-4" /></button></td>
              </tr>))}</tbody>
          </table>
        </div>)}
    </div>
  );
}
