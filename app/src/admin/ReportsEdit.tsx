import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z } from '../lib/i18n';
import { supabase } from '../lib/supabase';
import { VAULT_CHANGED, vaultOpen, vaultPost } from '../lib/vault';
import { Empty, Note, Page, Spinner } from '../components/ui';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog';
import ReportAI from './ReportAI';
import { AnimatedRow, Table, TableBody, TableCell, TableHead, TableHeader } from '../components/ui/animated-table-rows';

/* Admins add, change and remove the rows behind the test reports page: the reports, the series and the SKUs.
   The rows live in the reports workbook and nowhere else. They are read here through the reports script with
   this admin's own reports session, and every change is made BY that script, which asks the portal whether
   this person is an admin before it touches a cell and notes the change with their address. Nothing is kept
   in the portal's build or its database. */

type Row = Record<string, string | number> & { no: number };
type TabKey = 'reports' | 'series' | 'skus';
type F = { k: string; en: string; ms: string; long?: boolean; hint?: [string, string] };
const TABS: Record<TabKey, { en: string; ms: string; one: string; oneMs: string; fields: F[]; cols: string[] }> = {
  reports: { en: 'Reports', ms: 'Laporan', one: 'report', oneMs: 'laporan', cols: ['code', 'sku', 'reportNo', 'lab', 'date'], fields: [
    { k: 'code', en: 'SKU code', ms: 'Kod SKU' }, { k: 'sku', en: 'Product (SKU)', ms: 'Produk (SKU)' },
    { k: 'reportNo', en: 'Report number', ms: 'Nombor laporan' }, { k: 'lab', en: 'Laboratory', ms: 'Makmal' },
    { k: 'date', en: 'Report date', ms: 'Tarikh laporan', hint: ['As it should read, e.g. 31 March 2026', 'Seperti yang patut dibaca, cth. 31 March 2026'] },
    { k: 'subject', en: 'Test subject', ms: 'Subjek ujian', long: true }, { k: 'param', en: 'Parameters tested', ms: 'Parameter diuji', long: true },
    { k: 'claimsInstrument', en: 'Claims: instrument results', ms: 'Tuntutan: keputusan instrumen', long: true },
    { k: 'claimsPanel', en: 'Claims: panel results', ms: 'Tuntutan: keputusan panel', long: true },
    { k: 'claimsOther', en: 'Claims: other', ms: 'Tuntutan: lain-lain', long: true },
    { k: 'genericClaims', en: 'Generic claims', ms: 'Tuntutan umum', long: true }, { k: 'disclaimer', en: 'Disclaimer', ms: 'Penafian', long: true }] },
  series: { en: 'Series', ms: 'Siri', one: 'series', oneMs: 'siri', cols: ['series', 'skus'], fields: [
    { k: 'series', en: 'Series', ms: 'Siri' }, { k: 'skus', en: 'SKUs in the series', ms: 'SKU dalam siri', long: true },
    { k: 'genericClaims', en: 'Generic claims', ms: 'Tuntutan umum', long: true }, { k: 'disclaimer', en: 'Disclaimer', ms: 'Penafian', long: true }] },
  skus: { en: 'SKUs', ms: 'SKU', one: 'SKU', oneMs: 'SKU', cols: ['code', 'sku', 'series', 'reportCount'], fields: [
    { k: 'code', en: 'SKU code', ms: 'Kod SKU' }, { k: 'sku', en: 'Product (SKU)', ms: 'Produk (SKU)' }, { k: 'series', en: 'Series', ms: 'Siri' },
    { k: 'aliases', en: 'Other names', ms: 'Nama lain', long: true }, { k: 'reportCount', en: 'Number of reports', ms: 'Bilangan laporan' }] },
};
type Data = Record<TabKey, Row[]>;
const WHY: Record<string, [string, string]> = {
  noaccess: ['Only a portal admin can change the reports.', 'Hanya admin portal boleh mengubah laporan.'],
  changed: ['Someone changed this row since you opened it. The list has been read again: please check it and try once more.', 'Baris ini telah diubah oleh orang lain sejak anda membukanya. Senarai telah dibaca semula: sila semak dan cuba lagi.'],
  gone: ['This row is no longer in the workbook. The list has been read again.', 'Baris ini tiada lagi dalam buku kerja. Senarai telah dibaca semula.'],
  empty: ['The first field cannot be left empty.', 'Medan pertama tidak boleh dibiarkan kosong.'],
  toolong: ['One of the fields is too long (6,000 characters at most).', 'Salah satu medan terlalu panjang (paling banyak 6,000 aksara).'],
  busy: ['The workbook is busy with another change. Please try again in a moment.', 'Buku kerja sedang sibuk dengan perubahan lain. Sila cuba sebentar lagi.'],
  old: ['The reports script does not know editing yet. Paste tools/vault-access.gs over it and deploy a new version.', 'Skrip laporan belum mengenali penyuntingan. Tampal tools/vault-access.gs ke atasnya dan deploy versi baharu.'],
};

export default function ReportsEdit() {
  const { isAdmin, profile } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms';
  const tt = (en: string, my: string) => (ms ? my : z(en));
  const uid = profile?.id ?? '';
  const [data, setData] = useState<Data | null>(null); const [state, setState] = useState<'loading' | 'ready' | 'down' | 'noaccess'>('loading');
  const [tab, setTab] = useState<TabKey>('reports'); const [q, setQ] = useState('');
  const [edit, setEdit] = useState<{ row: Row | null; f: Record<string, string>; ai?: string } | null>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async (fresh = false) => {
    const v = await vaultOpen(uid, fresh);
    if (v.state !== 'open') { setState(v.state === 'noaccess' ? 'noaccess' : 'down'); return; }
    try {
      const j = await vaultPost<{ ok?: boolean; reason?: string } & Partial<Data>>({ action: 'data', token: v.token });
      if (j.ok !== true) { if (!fresh && j.reason === 'unknown') { await load(true); return; } setState('down'); return; }
      setData({ reports: j.reports ?? [], series: j.series ?? [], skus: j.skus ?? [] }); setState('ready');
    } catch { setState('down'); }
  }, [uid]);
  useEffect(() => { if (isAdmin) void load(); }, [isAdmin, load]);

  const spec = TABS[tab];
  const rows = useMemo(() => {
    const all = data?.[tab] ?? []; const s = q.trim().toLowerCase();
    return s ? all.filter(r => spec.fields.some(f => String(r[f.k] ?? '').toLowerCase().includes(s))) : all;
  }, [data, tab, q, spec]);

  async function send(op: 'add' | 'update' | 'remove', row: Row | null, f?: Record<string, string>) {
    setBusy(true); setMsg(null);
    try {
      const sb = (await supabase.auth.getSession()).data.session?.access_token;
      if (!sb) throw new Error(tt('You are signed out. Please log in again.', 'Anda telah log keluar. Sila log masuk semula.'));
      const j = await vaultPost<{ ok?: boolean; reason?: string; error?: string; no?: number }>({ action: 'edit', sb, tab, op, no: row?.no, expect: row ? String(row[spec.fields[0].k] ?? '') : undefined, row: f });
      if (j.ok !== true) {
        const why = WHY[j.error === 'unknown action' ? 'old' : (j.reason ?? '')];
        if (j.reason === 'changed' || j.reason === 'gone') void load();
        throw new Error(why ? tt(why[0], why[1]) : tt('The change could not be saved. Please try again.', 'Perubahan tidak dapat disimpan. Sila cuba lagi.'));
      }
      setEdit(null);
      setMsg({ ok: true, text: op === 'add' ? tt(`Added as No. ${j.no}.`, `Ditambah sebagai No. ${j.no}.`) : op === 'update' ? tt('Saved.', 'Disimpan.') : tt('Removed.', 'Dibuang.') });
      await load(); window.dispatchEvent(new Event(VAULT_CHANGED));
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }); }
    setBusy(false);
  }
  const open = (row: Row | null) => { setMsg(null); setEdit({ row, f: Object.fromEntries(spec.fields.map(x => [x.k, row ? String(row[x.k] ?? '') : ''])) }); };
  const remove = (row: Row) => {
    const name = String(row[spec.fields[0].k] ?? ''); const extra = tab === 'reports' ? ` (${String(row.reportNo ?? '')})` : '';
    if (confirm(tt(`Remove No. ${row.no}: ${name}${extra}? It leaves the workbook and the reports page.`, `Buang No. ${row.no}: ${name}${extra}? Ia akan hilang daripada buku kerja dan halaman laporan.`))) void send('remove', row);
  };

  if (!isAdmin) return <Page title={tt('Edit the test reports', 'Sunting laporan ujian')}><Note tone="warn">{tt(WHY.noaccess[0], WHY.noaccess[1])}</Note></Page>;
  return (
    <Page title={tt('Edit the test reports', 'Sunting laporan ujian')} eyebrow={tt('Admin', 'Admin')}
      aside={<Link to="/reports" className="btn-ghost"><ArrowLeft className="h-4 w-4" aria-hidden />{tt('Back to the reports', 'Kembali ke laporan')}</Link>}>
      <div className="grid gap-4" data-testid="reports-edit">
        <p className="text-sm text-ink-soft">{tt('Changes go straight into the reports workbook and show on the reports page at once. Each one is noted with your address in the workbook\'s "Vault edits" tab. Confidential: do not copy these rows anywhere public.',
          'Perubahan terus masuk ke buku kerja laporan dan dipaparkan di halaman laporan serta-merta. Setiap satu dicatat bersama alamat anda dalam tab "Vault edits". Sulit: jangan salin baris ini ke mana-mana tempat awam.')}</p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-line bg-white p-0.5" role="tablist">{(Object.keys(TABS) as TabKey[]).map(k => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} data-tab={k} onClick={() => { setTab(k); setQ(''); }}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${tab === k ? 'bg-brand-deep text-white' : 'text-ink-soft hover:bg-page'}`}>{tt(TABS[k].en, TABS[k].ms)}{data ? ` (${data[k].length})` : ''}</button>))}</div>
          <input className="field min-w-0 max-w-xs flex-1 !py-2" type="search" placeholder={tt('Search', 'Cari')} aria-label={tt('Search', 'Cari')} value={q} onChange={e => setQ(e.target.value)} />
          <button type="button" className="btn ml-auto !py-2" disabled={state !== 'ready' || busy} onClick={() => open(null)} data-testid="reports-add"><Plus className="h-4 w-4" aria-hidden />{tt(`Add a ${spec.one}`, `Tambah ${spec.oneMs}`)}</button>
        </div>
        {state === 'ready' && <ReportAI onRow={(row, file) => { setTab('reports'); setQ(''); setMsg(null); setEdit({ row: null, ai: file, f: Object.fromEntries(TABS.reports.fields.map(x => [x.k, String(row[x.k] ?? '')])) }); }} />}
        {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
        {state === 'loading' && <Spinner label={tt('Reading the reports', 'Membaca laporan')} />}
        {state === 'down' && <div><Note tone="error">{tt('The reports could not be read just now.', 'Laporan tidak dapat dibaca sekarang.')}</Note>
          <button type="button" className="btn-ghost mt-3" onClick={() => { setState('loading'); void load(true); }}>{tt('Try again', 'Cuba lagi')}</button></div>}
        {state === 'noaccess' && <Note tone="warn">{tt(WHY.noaccess[0], WHY.noaccess[1])}</Note>}
        {state === 'ready' && (rows.length === 0 ? <Empty>{q ? tt('Nothing matches.', 'Tiada yang sepadan.') : tt('No rows yet.', 'Belum ada baris.')}</Empty> : (
          <div className="card overflow-x-auto">
            <Table>
              <TableHeader><tr><TableHead className="w-14">{tt('No.', 'No.')}</TableHead>{spec.cols.map(c => { const f = spec.fields.find(x => x.k === c)!; return <TableHead key={c}>{tt(f.en, f.ms)}</TableHead>; })}<TableHead className="w-24 text-right">{tt('Change', 'Ubah')}</TableHead></tr></TableHeader>
              <TableBody><AnimatePresence initial={false}>{rows.map((r, i) => (
                <AnimatedRow key={`${tab}-${r.no}`} index={Math.min(i, 12)} data-row={r.no}>
                  <TableCell className="tabular-nums text-ink-mute">{r.no}</TableCell>
                  {spec.cols.map(c => <TableCell key={c} className="max-w-[22rem] truncate">{String(r[c] ?? '')}</TableCell>)}
                  <TableCell className="text-right">
                    <button type="button" className="rounded-lg p-1.5 hover:bg-page" disabled={busy} aria-label={tt(`Edit No. ${r.no}`, `Sunting No. ${r.no}`)} onClick={() => open(r)}><Pencil className="h-4 w-4" /></button>
                    <button type="button" className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50" disabled={busy} aria-label={tt(`Remove No. ${r.no}`, `Buang No. ${r.no}`)} onClick={() => remove(r)}><Trash2 className="h-4 w-4" /></button>
                  </TableCell>
                </AnimatedRow>))}</AnimatePresence></TableBody>
            </Table>
          </div>))}
      </div>
      <Dialog open={!!edit} onOpenChange={o => { if (!o && !busy) setEdit(null); }}>
        {edit && <DialogContent>
          <DialogTitle className="pr-8 text-lg font-semibold">{edit.row ? tt(`Edit No. ${edit.row.no}`, `Sunting No. ${edit.row.no}`) : tt(`Add a ${spec.one}`, `Tambah ${spec.oneMs}`)}</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-ink-soft">{tt('Type each field as it should read on the reports page. Only what the report itself supports.', 'Taip setiap medan seperti yang patut dibaca di halaman laporan. Hanya apa yang disokong oleh laporan itu sendiri.')}</DialogDescription>
          {edit.ai && <div className="mt-3" data-testid="ai-proposed"><Note tone="warn">{tt(`Proposed by AI from "${edit.ai}". Check every field against the report itself before saving: the AI can misread a figure or leave one out.`, `Dicadangkan oleh AI daripada "${edit.ai}". Semak setiap medan dengan laporan itu sendiri sebelum menyimpan: AI boleh tersalah baca angka atau tertinggal.`)}</Note></div>}
          <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void send(edit.row ? 'update' : 'add', edit.row, edit.f); }}>
            {spec.fields.map((f, i) => (
              <div key={f.k} className={f.long ? 'sm:col-span-2' : ''}>
                <label className="label" htmlFor={`re-${f.k}`}>{tt(f.en, f.ms)}</label>
                {f.long
                  ? <textarea id={`re-${f.k}`} className="field" rows={3} maxLength={6000} value={edit.f[f.k]} onChange={e => setEdit({ ...edit, f: { ...edit.f, [f.k]: e.target.value } })} />
                  : <input id={`re-${f.k}`} className="field" maxLength={300} required={i === 0} value={edit.f[f.k]} onChange={e => setEdit({ ...edit, f: { ...edit.f, [f.k]: e.target.value } })} />}
                {f.hint && <p className="mt-1 text-xs text-ink-mute">{tt(f.hint[0], f.hint[1])}</p>}
              </div>))}
            {msg && !msg.ok && <div className="sm:col-span-2"><Note tone="error">{msg.text}</Note></div>}
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => setEdit(null)}>{tt('Cancel', 'Batal')}</button>
              <button type="submit" className="btn" disabled={busy} data-testid="reports-save">{busy ? tt('Saving…', 'Menyimpan…') : tt('Save', 'Simpan')}</button>
            </div>
          </form>
        </DialogContent>}
      </Dialog>
    </Page>
  );
}
