import { useEffect, useMemo, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { Empty, Note, Spinner, fmtDate, Failed } from '../components/ui';
import NewsBox from './News';
import { useLang, z } from '../lib/i18n';

interface Row { id: string; email: string; lang: string; source: string; agreed_at: string; /** when its owner confirmed the address; undefined before migration 0067, when nobody was asked */ confirmed_at?: string | null }

/** People who left their e-mail in the Subscribe box on the main page. Admins only: read, remove, export.
    Each agreed to be e-mailed, at the time shown. Remove someone when they ask to stop. */
export default function Subscribers() {
  const [rows, setRows] = useState<Row[] | null>(null); const [err, setErr] = useState(''); const [q, setQ] = useState(''); const [busy, setBusy] = useState('');
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [n, setN] = useState(0);
  useEffect(() => {
    setErr(''); const read = (cols: string) => supabase.from('fx_subscribers').select(cols).order('agreed_at', { ascending: false }).limit(5000);
    void read('id,email,lang,source,agreed_at,confirmed_at').then(r => (r.error?.code === '42703' ? read('id,email,lang,source,agreed_at') : r))
      .then(({ data, error }) => { if (error) setErr(message(error)); else setRows(data as unknown as Row[]); });
  }, [n]);
  const shown = useMemo(() => (rows ?? []).filter(r => !q.trim() || r.email.includes(q.trim().toLowerCase())), [rows, q]);
  async function remove(r: Row) {
    if (!confirm(ms ? `Buang ${r.email} daripada senarai? Mereka tidak akan menerima berita lagi.` : z(`Remove ${r.email} from the list? They will get no more news.`))) return;
    setBusy(r.id); setErr('');
    const { error } = await supabase.from('fx_subscribers').delete().eq('id', r.id);
    setBusy(''); if (error) setErr(message(error)); else setRows(v => (v ?? []).filter(x => x.id !== r.id));
  }
  function exportCsv() {
    /* a cell that a spreadsheet could read as a formula is made plain text */
    const cell = (v: string) => { const s = /^[=+\-@\t\r]/.test(v) ? "'" + v : v; return `"${s.replace(/"/g, '""')}"`; };
    const csv = ['email,language,agreed_at,confirmed_at', ...shown.map(r => [r.email, r.lang, r.agreed_at, r.confirmed_at ?? ''].map(cell).join(','))].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `facerinna-subscribers-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  if (err && !rows) return <Failed what={tt('The subscribers could not be read.', 'Pelanggan tidak dapat dibaca.')} why={err} again={() => setN(x => x + 1)} />;
  if (!rows) return <Spinner label={tt('Loading subscribers', 'Memuatkan pelanggan berita')} />;
  return (
    <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0" data-testid="subscribers">
      <p className="text-sm text-ink-soft">{tt('People who left their e-mail in the Subscribe box in the footer of the main page and ticked the consent line. Each gets one e-mail with a Confirm link, and news goes only to those who pressed it; the others are removed after 30 days. The box is switched on under Main page, Subscribe. Each mail carries an unsubscribe link that takes the reader off the list; you can also remove an address here.', 'Orang yang meninggalkan e-mel mereka dalam kotak Langgan di kaki laman utama dan menanda baris persetujuan. Setiap orang menerima satu e-mel dengan pautan Sahkan, dan berita dihantar hanya kepada yang menekannya; yang lain dibuang selepas 30 hari. Kotak itu dihidupkan di bawah Laman utama, Langgan. Setiap e-mel ada pautan berhenti langgan yang mengeluarkan pembaca daripada senarai; anda juga boleh membuang alamat di sini.')}</p>
      {err && <Note tone="error">{err}</Note>}
      <NewsBox total={rows.filter(r => r.confirmed_at !== null).length} />
      <div className="flex flex-wrap items-center gap-2">
        <input className="field !w-auto min-w-0 flex-1 !py-2" type="search" placeholder={tt('Search e-mail', 'Cari e-mel')} aria-label={tt('Search subscribers', 'Cari pelanggan berita')} value={q} onChange={e => setQ(e.target.value)} />
        <span className="text-sm text-ink-soft">{shown.length} {tt('of', 'daripada')} {rows.length}</span>
        <button type="button" className="btn-ghost !py-2 text-sm" onClick={exportCsv} disabled={!shown.length}><Download className="h-4 w-4" aria-hidden />{tt('Export CSV', 'Eksport CSV')}</button>
      </div>
      {!shown.length ? <Empty>{rows.length ? tt('No address matches.', 'Tiada alamat yang sepadan.') : tt('Nobody has subscribed yet.', 'Belum ada sesiapa melanggan.')}</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[32.5rem] text-left text-sm">
            <thead className="border-b border-line bg-page/60 text-xs uppercase tracking-wide text-ink-soft"><tr><th className="px-3 py-2">{tt('E-mail', 'E-mel')}</th><th className="px-3 py-2">{tt('Language', 'Bahasa')}</th><th className="px-3 py-2">{tt('Agreed on', 'Bersetuju pada')}</th><th className="px-3 py-2">{tt('Confirmed', 'Disahkan')}</th><th className="px-3 py-2"><span className="sr-only">{tt('Remove', 'Buang')}</span></th></tr></thead>
            <tbody>{shown.map(r => (
              <tr key={r.id} className="border-b border-line/70 last:border-0">
                <td className="break-all px-3 py-2 font-semibold">{r.email}</td><td className="px-3 py-2">{r.lang === 'ms' ? 'Bahasa Malaysia' : tt('English', 'Bahasa Inggeris')}</td><td className="whitespace-nowrap px-3 py-2">{fmtDate(r.agreed_at)}</td><td className="whitespace-nowrap px-3 py-2">{r.confirmed_at ? fmtDate(r.confirmed_at) : r.confirmed_at === null ? <span className="text-amber-800">{tt('Not yet', 'Belum')}</span> : ''}</td>
                <td className="px-3 py-2 text-right"><button type="button" onClick={() => remove(r)} disabled={busy === r.id} className="rounded-lg p-1.5 text-ink-soft hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40" aria-label={tt(`Remove ${r.email}`, `Buang ${r.email}`)}><Trash2 className="h-4 w-4" /></button></td>
              </tr>))}</tbody>
          </table>
        </div>)}
    </div>
  );
}
