import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useAuth } from '../auth/AuthProvider';
import { useLang } from '../lib/i18n';
import { supabase, message } from '../lib/supabase';
import { LABELS, REGISTRY, autoSync, fact, lastSync, syncProducts, type Product, type SyncResult } from '../lib/products';
import { Badge, Empty, Note, Page, Spinner } from '../components/ui';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog';
import { AnimatedRow, Table, TableBody, TableCell, TableHead, TableHeader } from '../components/ui/animated-table-rows';

/* The FACERINNA product list. Staff and admins may always read it; anyone else only when an admin has allowed it
   for them under Members (the database decides, not this page). Only an admin adds, changes or removes a
   product, and only an admin's portal brings the list in from the regulatory registry: by itself every six
   hours while an admin has the portal open, or at once with the button. */
const STATUSES = ['Active', 'Coming', 'Discontinued'] as const;
const STATUS_MS: Record<string, string> = { Active: 'Aktif', Coming: 'Akan datang', Discontinued: 'Dihentikan' };
const WHY: Record<string, [string, string]> = {
  signedout: ['You are signed out. Please log in again.', 'Anda telah log keluar. Sila log masuk semula.'],
  noaccess: ['Only a portal admin can bring the list in.', 'Hanya admin portal boleh mengemas kini senarai.'],
  old: ['The reports script does not know the product list yet. Paste tools/vault-access.gs over it and deploy a new version.', 'Skrip laporan belum mengenali senarai produk. Tampal tools/vault-access.gs ke atasnya dan deploy versi baharu.'],
  readfail: ['The registry could not be read. Check that the account the reports script runs as can open the registry sheet.', 'Daftar tidak dapat dibaca. Pastikan akaun skrip laporan boleh membuka helaian daftar.'],
  down: ['The reports script did not answer. Please try again.', 'Skrip laporan tidak menjawab. Sila cuba lagi.'],
  save: ['The list was read but could not be saved.', 'Senarai telah dibaca tetapi tidak dapat disimpan.'],
};
type Form = { title: string; status: string; sku: string; not: string; exp: string; halal: string };

export default function Products() {
  const { isAdmin, isStaff, profile } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms';
  const tt = (en: string, my: string) => (ms ? my : en);
  const allowed = isStaff || profile?.products === true;
  const [rows, setRows] = useState<Product[] | null>(null); const [err, setErr] = useState('');
  const [q, setQ] = useState(''); const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [edit, setEdit] = useState<{ row: Product | null; f: Form } | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('fx_items').select('id,title,category,status,summary,source_key,updated_at').eq('kind', 'product').order('title');
    if (error) { setErr(message(error)); return; }
    const all = data as Product[]; const reg = all.filter(x => x.category === REGISTRY || !x.source_key && x.category === 'Added by hand');
    /* once the registry has been brought in, the list is its products and any an admin added by hand; before that, whatever is there */
    setRows(all.some(x => x.category === REGISTRY) ? reg : all);
  }, []);
  const say = useCallback((r: SyncResult, quiet = false) => {
    if (r.ok) { if (!quiet || r.added + r.changed + r.removed) setMsg({ ok: true, text: tt(`Up to date with MYRA: ${r.total} products (${r.added} new, ${r.changed} changed, ${r.removed} removed).`, `Dikemas kini daripada MYRA: ${r.total} produk (${r.added} baharu, ${r.changed} berubah, ${r.removed} dibuang).`) }); void load(); }
    else if (!quiet || r.why !== 'down') setMsg({ ok: false, text: tt(WHY[r.why][0], WHY[r.why][1]) + (r.detail ? ` (${r.detail})` : '') });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, ms]);
  useEffect(() => { if (allowed) { void load(); autoSync(isAdmin, r => say(r, true)); } }, [allowed, isAdmin, load, say]);

  const shown = useMemo(() => (rows ?? []).filter(r => (!status || r.status === status) && (!q.trim() || (r.title + ' ' + r.summary).toLowerCase().includes(q.trim().toLowerCase()))), [rows, q, status]);
  async function update() { setBusy('sync'); setMsg(null); say(await syncProducts()); setBusy(''); }
  const open = (row: Product | null) => { setMsg(null); setEdit({ row, f: { title: row?.title ?? '', status: row?.status || 'Active', sku: row ? fact(row, LABELS.sku) : '', not: row ? fact(row, LABELS.not) : '', exp: row ? fact(row, LABELS.exp) : '', halal: row ? fact(row, LABELS.halal) : '' } }); };
  async function save() {
    if (!edit) return; setBusy('save'); setMsg(null);
    const f = edit.f; const keep = edit.row ? edit.row.summary.split('\n').filter(l => ![LABELS.sku, LABELS.not, LABELS.exp, LABELS.halal].some(k => l.startsWith(k + ': '))) : [];
    const one = (v: string) => v.replace(/\s+/g, ' ').trim();
    const summary = [one(f.sku) && `${LABELS.sku}: ${one(f.sku)}`, one(f.not) && `${LABELS.not}: ${one(f.not)}`, ...keep, one(f.exp) && `${LABELS.exp}: ${one(f.exp)}`, one(f.halal) && `${LABELS.halal}: ${one(f.halal)}`].filter(Boolean).join('\n');
    const { error } = edit.row
      ? await supabase.from('fx_items').update({ title: f.title.trim(), status: f.status, summary }).eq('id', edit.row.id)
      : await supabase.from('fx_items').insert({ kind: 'product', title: f.title.trim(), category: 'Added by hand', status: f.status, summary });
    setBusy('');
    if (error) { setMsg({ ok: false, text: message(error) }); return; }
    setEdit(null); setMsg({ ok: true, text: tt('Saved.', 'Disimpan.') }); void load();
  }
  async function remove(r: Product) {
    if (!confirm(tt(`Remove "${r.title}" from the product list?${r.source_key ? ' It is still in MYRA, so the next update brings it back: remove it there to keep it out.' : ''}`, `Buang "${r.title}" daripada senarai produk?${r.source_key ? ' Ia masih ada dalam MYRA, jadi kemas kini seterusnya akan membawanya semula: buang di sana untuk mengekalkannya di luar.' : ''}`))) return;
    setBusy(r.id); const { error } = await supabase.from('fx_items').delete().eq('id', r.id); setBusy('');
    if (error) setMsg({ ok: false, text: message(error) }); else { setMsg({ ok: true, text: tt('Removed.', 'Dibuang.') }); void load(); }
  }

  const title = tt('Products', 'Produk');
  if (!allowed) return <Page title={title}><div data-testid="products-locked"><Note tone="warn">{tt('The product list is open to FACERINNA staff, and to anyone else only when an admin allows it. Please ask a FACERINNA admin to give you access.', 'Senarai produk dibuka untuk staf FACERINNA, dan untuk orang lain hanya dengan kebenaran admin. Sila minta admin FACERINNA memberi anda akses.')}</Note></div></Page>;
  const when = lastSync();
  return (
    <Page title={title} eyebrow={tt('FACERINNA only', 'FACERINNA sahaja')} wide
      aside={isAdmin ? <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost !py-2" disabled={!!busy} onClick={update} data-testid="products-sync"><RefreshCw className={`h-4 w-4 ${busy === 'sync' ? 'animate-spin' : ''}`} aria-hidden />{busy === 'sync' ? tt('Updating…', 'Mengemas kini…') : tt('Update from MYRA', 'Kemas kini daripada MYRA')}</button>
        <button type="button" className="btn !py-2" disabled={!!busy} onClick={() => open(null)} data-testid="products-add"><Plus className="h-4 w-4" aria-hidden />{tt('Add a product', 'Tambah produk')}</button></div> : undefined}>
      <div className="grid gap-4" data-testid="products">
        <p className="-mt-2 text-sm text-ink-soft">{tt('FACERINNA\'s products as the regulatory registry (MYRA) lists them, with each notification and its expiry.', 'Produk FACERINNA seperti yang disenaraikan dalam daftar kawal selia (MYRA), bersama setiap notifikasi dan tarikh luputnya.')}
          {isAdmin && <> {tt('It updates by itself once every 24 hours, when an admin has the portal open.', 'Ia dikemas kini sendiri sekali setiap 24 jam, apabila admin membuka portal.')}{when > 0 && <> {tt('Last checked from this browser:', 'Semakan terakhir dari pelayar ini:')} {new Date(when).toLocaleString(ms ? 'ms-MY' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.</>}</>}</p>
        <div className="flex flex-wrap items-center gap-2">
          <input className="field min-w-0 max-w-sm flex-1 !py-2" type="search" placeholder={tt('Search name, SKU or notification', 'Cari nama, SKU atau notifikasi')} aria-label={tt('Search', 'Cari')} value={q} onChange={e => setQ(e.target.value)} />
          <select className="field !w-auto !py-2" aria-label="Status" value={status} onChange={e => setStatus(e.target.value)}><option value="">{tt('Every status', 'Semua status')}</option>{STATUSES.map(s => <option key={s} value={s}>{ms ? STATUS_MS[s] : s}</option>)}</select>
          {rows && <span className="text-sm text-ink-mute">{shown.length} {tt('of', 'daripada')} {rows.length}</span>}
        </div>
        {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
        {err && <Note tone="error">{err}</Note>}
        {!rows && !err && <Spinner label={tt('Loading', 'Memuatkan')} />}
        {rows && (shown.length === 0 ? <Empty>{rows.length ? tt('Nothing matches.', 'Tiada yang sepadan.') : tt('No product is listed yet.', 'Belum ada produk disenaraikan.')}</Empty> : (
          <div className="card overflow-x-auto">
            <Table>
              <TableHeader><tr><TableHead>{tt('Product', 'Produk')}</TableHead><TableHead>SKU</TableHead><TableHead>{tt('NPRA notification', 'Notifikasi NPRA')}</TableHead><TableHead>{tt('Expiry', 'Luput')}</TableHead><TableHead>Halal ID</TableHead><TableHead>Status</TableHead>{isAdmin && <TableHead className="w-24 text-right">{tt('Change', 'Ubah')}</TableHead>}</tr></TableHeader>
              <TableBody><AnimatePresence initial={false}>{shown.map((r, i) => (
                <AnimatedRow key={r.id} index={Math.min(i, 12)} data-product={r.title}>
                  <TableCell className="min-w-[14rem] font-semibold">{r.title}{!r.source_key && r.category === 'Added by hand' && <span className="ml-2 text-xs font-normal text-ink-mute">{tt('added by hand', 'ditambah sendiri')}</span>}</TableCell>
                  <TableCell className="whitespace-nowrap text-ink-soft">{fact(r, LABELS.sku)}</TableCell>
                  <TableCell className="whitespace-nowrap">{fact(r, LABELS.not) || <span className="text-ink-mute">{tt('not yet notified', 'belum dinotifikasi')}</span>}</TableCell>
                  <TableCell className="whitespace-nowrap text-ink-soft">{fact(r, LABELS.exp)}</TableCell>
                  <TableCell className="whitespace-nowrap text-ink-soft">{fact(r, LABELS.halal)}</TableCell>
                  <TableCell><Badge tone={r.status === 'Active' ? 'green' : r.status === 'Coming' ? 'blue' : 'slate'}>{ms ? STATUS_MS[r.status] ?? r.status : r.status}</Badge>{fact(r, LABELS.reg) && <span className="ml-2 text-xs text-ink-mute">{fact(r, LABELS.reg)}</span>}</TableCell>
                  {isAdmin && <TableCell className="whitespace-nowrap text-right">
                    <button type="button" className="rounded-lg p-1.5 hover:bg-page" disabled={!!busy} aria-label={tt(`Edit ${r.title}`, `Sunting ${r.title}`)} onClick={() => open(r)}><Pencil className="h-4 w-4" /></button>
                    <button type="button" className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50" disabled={!!busy} aria-label={tt(`Remove ${r.title}`, `Buang ${r.title}`)} onClick={() => void remove(r)}><Trash2 className="h-4 w-4" /></button>
                  </TableCell>}
                </AnimatedRow>))}</AnimatePresence></TableBody>
            </Table>
          </div>))}
      </div>
      <Dialog open={!!edit} onOpenChange={o => { if (!o && !busy) setEdit(null); }}>
        {edit && <DialogContent>
          <DialogTitle className="pr-8 text-lg font-semibold">{edit.row ? tt('Edit the product', 'Sunting produk') : tt('Add a product', 'Tambah produk')}</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-ink-soft">{edit.row?.source_key
            ? tt('This product comes from MYRA. A change made here lasts until the next update from MYRA; to change it for good, change it in the registry.', 'Produk ini datang daripada MYRA. Perubahan di sini kekal sehingga kemas kini seterusnya; untuk mengubahnya secara kekal, ubah dalam daftar.')
            : tt('A product added here stays as typed: updates from MYRA do not touch it.', 'Produk yang ditambah di sini kekal seperti ditaip: kemas kini daripada MYRA tidak menyentuhnya.')}</DialogDescription>
          <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void save(); }}>
            <div className="sm:col-span-2"><label className="label" htmlFor="pr-title">{tt('Product name', 'Nama produk')}</label><input id="pr-title" className="field" required maxLength={300} value={edit.f.title} onChange={e => setEdit({ ...edit, f: { ...edit.f, title: e.target.value } })} /></div>
            <div><label className="label" htmlFor="pr-sku">SKU</label><input id="pr-sku" className="field" maxLength={60} value={edit.f.sku} onChange={e => setEdit({ ...edit, f: { ...edit.f, sku: e.target.value } })} /></div>
            <div><label className="label" htmlFor="pr-status">Status</label><select id="pr-status" className="field" value={edit.f.status} onChange={e => setEdit({ ...edit, f: { ...edit.f, status: e.target.value } })}>{STATUSES.map(s => <option key={s} value={s}>{ms ? STATUS_MS[s] : s}</option>)}</select></div>
            <div><label className="label" htmlFor="pr-not">{tt('NPRA notification number', 'Nombor notifikasi NPRA')}</label><input id="pr-not" className="field" maxLength={60} value={edit.f.not} onChange={e => setEdit({ ...edit, f: { ...edit.f, not: e.target.value } })} /></div>
            <div><label className="label" htmlFor="pr-exp">{tt('Notification expiry', 'Tarikh luput notifikasi')}</label><input id="pr-exp" className="field" maxLength={40} placeholder="DD/MM/YYYY" value={edit.f.exp} onChange={e => setEdit({ ...edit, f: { ...edit.f, exp: e.target.value } })} /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="pr-halal">Halal ID</label><input id="pr-halal" className="field" maxLength={60} value={edit.f.halal} onChange={e => setEdit({ ...edit, f: { ...edit.f, halal: e.target.value } })} /></div>
            {msg && !msg.ok && <div className="sm:col-span-2"><Note tone="error">{msg.text}</Note></div>}
            <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="btn-ghost" disabled={!!busy} onClick={() => setEdit(null)}>{tt('Cancel', 'Batal')}</button>
              <button type="submit" className="btn" disabled={!!busy || !edit.f.title.trim()} data-testid="products-save">{busy === 'save' ? tt('Saving…', 'Menyimpan…') : tt('Save', 'Simpan')}</button></div>
          </form>
        </DialogContent>}
      </Dialog>
    </Page>
  );
}
