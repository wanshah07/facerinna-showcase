import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, FlaskConical, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Fragment } from 'react';
import { AnimatePresence } from 'motion/react';
import { useAuth } from '../auth/AuthProvider';
import { curLang, dateLocale, useLang, z } from '../lib/i18n';
import { supabase, message } from '../lib/supabase';
import { ENDS_WITHIN, LABELS, REGISTRY, daily, endTone, endWords, endingSoon, fact, runWhy, syncProducts, syncWords, type Daily, type Product, type SyncResult } from '../lib/products';
import { REPORT_CODES, linkReports, type Report, type SkuRow } from '../lib/reportLinks';
import { registryChecks } from '../lib/registryChecks';
import { todayHere } from '../lib/visits';
import { keptRows, readRows, type VaultRows } from '../lib/vault';
import { Badge, Empty, Failed, Note, Page, Spinner, fmtDate } from '../components/ui';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog';
import { AnimatedRow, Table, TableBody, TableCell, TableHead, TableHeader } from '../components/ui/animated-table-rows';

/* The FACERINNA product list. Staff and admins may always read it; anyone else only when an admin has allowed it
   for them under Members (the database decides, not this page). Only an admin adds, changes or removes a
   product. The list follows the regulatory registry: the reports script updates it by itself once a day when an
   admin has switched that on, and an admin can update it at once. Anyone who may also open the test reports sees
   which reports back each product. */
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
type Form = { title: string; status: string; sku: string; not: string; exp: string; halal: string; codes: string };

export default function Products() {
  const { isAdmin, isStaff, profile } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms';
  const tt = (en: string, my: string) => (ms ? my : z(en));
  const allowed = isStaff || profile?.products === true;
  const [rows, setRows] = useState<Product[] | null>(null); const [err, setErr] = useState('');
  const [q, setQ] = useState(''); const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState<{ ok: boolean; warn?: boolean; text: string } | null>(null);
  const [edit, setEdit] = useState<{ row: Product | null; f: Form } | null>(null);
  const [day, setDay] = useState<Daily | null>(null); const [dayWhy, setDayWhy] = useState('');
  /* the test reports, for those who may open them: which back each product */
  const canReports = isStaff || profile?.vault === true;
  const [vault, setVault] = useState<{ reports: Report[]; skus: SkuRow[] } | null>(null); const [openId, setOpenId] = useState(''); const [noReport, setNoReport] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('fx_items').select('*').eq('kind', 'product').order('title');   // every column: missing_since is not there before migration 0069
    if (error) { setErr(message(error)); return; }
    const all = data as Product[]; const reg = all.filter(x => x.category === REGISTRY || !x.source_key && x.category === 'Added by hand');
    /* once the registry has been brought in, the list is its products and any an admin added by hand; before that, whatever is there */
    setRows(all.some(x => x.category === REGISTRY) ? reg : all);
  }, []);
  const say = useCallback((r: SyncResult, quiet = false) => {
    if (r.ok) { if (!quiet || (r.added ?? 0) + (r.changed ?? 0) + (r.missing ?? 0) + (r.back ?? 0)) setMsg({ ok: true, warn: !!r.missing, text: `${tt('Up to date with MYRA', 'Dikemas kini daripada MYRA')}: ${syncWords(r, tt)}.` }); void load(); }
    else if (!quiet || r.why !== 'down') setMsg({ ok: false, text: tt(WHY[r.why][0], WHY[r.why][1]) + (r.detail ? ` (${r.detail})` : '') });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, ms]);
  useEffect(() => { if (allowed) void load(); }, [allowed, load]);
  const dayLoad = useCallback(async (what: 'status' | 'enable' | 'off' | 'now' = 'status') => {
    const d = await daily(what); if ('why' in d) { setDayWhy(d.why); return; } setDayWhy(''); setDay(d); if (what !== 'status') void load();
  }, [load]);
  useEffect(() => { if (isAdmin) void dayLoad(); }, [isAdmin, dayLoad]);
  useEffect(() => {
    if (!allowed || !canReports || !profile?.id) return; let live = true;
    const show = (r: VaultRows) => setVault({ reports: (r.reports ?? []) as unknown as Report[], skus: (r.skus ?? []) as unknown as SkuRow[] });
    const had = keptRows(profile.id); if (had) show(had.raw); if (had && !had.old) return;
    void readRows(profile.id).then(r => { if (live && r.state === 'open') show(r.raw); });   // refused or down: the column stays away
    return () => { live = false; };
  }, [allowed, canReports, profile?.id]);
  const links = useMemo(() => vault && rows ? linkReports(rows, vault.reports, vault.skus) : null, [vault, rows]);
  const checks = useMemo(() => isAdmin && rows ? registryChecks(rows.filter(r => !r.missing_since)) : [], [isAdmin, rows]);

  /* those whose notification ends soon: Home, the calendar and the daily mail lead here with ?ends=soon */
  const [address, setAddress] = useSearchParams(); const gone = useMemo(() => (rows ?? []).filter(r => r.missing_since).length, [rows]); const askedGone = address.get('missing') === '1'; const [onlyGone, setOnlyGone] = useState(askedGone); useEffect(() => { setOnlyGone(askedGone); }, [askedGone]); const asked = address.get('ends') === 'soon'; const [onlyEnds, setOnlyEnds] = useState(asked); useEffect(() => { setOnlyEnds(asked); }, [asked]); const ends = useMemo(() => new Map(endingSoon(rows ?? [], todayHere()).map(e => [e.id, e])), [rows]);
  const shown = useMemo(() => (rows ?? []).filter(r => (!status || r.status === status) && (!onlyEnds || ends.has(r.id)) && (!onlyGone || r.missing_since) && (!noReport || (links && r.status === 'Active' && !(links.get(r.id)?.length))) && (!q.trim() || (r.title + ' ' + r.summary).toLowerCase().includes(q.trim().toLowerCase()))).sort((a, b) => (onlyEnds ? ends.get(a.id)!.days - ends.get(b.id)!.days : 0)), [rows, q, status, noReport, links, onlyEnds, onlyGone, ends]);
  async function update() { setBusy('sync'); setMsg(null); say(await syncProducts()); setBusy(''); }
  const open = (row: Product | null) => { setMsg(null); setEdit({ row, f: { title: row?.title ?? '', status: row?.status || 'Active', sku: row ? fact(row, LABELS.sku) : '', not: row ? fact(row, LABELS.not) : '', exp: row ? fact(row, LABELS.exp) : '', halal: row ? fact(row, LABELS.halal) : '', codes: row ? fact(row, REPORT_CODES) : '' } }); };
  async function save() {
    if (!edit) return; setBusy('save'); setMsg(null);
    const f = edit.f; const keep = edit.row ? edit.row.summary.split('\n').filter(l => ![LABELS.sku, LABELS.not, LABELS.exp, LABELS.halal, REPORT_CODES].some(k => l.startsWith(k + ': '))) : [];
    const one = (v: string) => v.replace(/\s+/g, ' ').trim();
    const summary = [one(f.sku) && `${LABELS.sku}: ${one(f.sku)}`, one(f.not) && `${LABELS.not}: ${one(f.not)}`, ...keep, one(f.exp) && `${LABELS.exp}: ${one(f.exp)}`, one(f.halal) && `${LABELS.halal}: ${one(f.halal)}`, one(f.codes) && `${REPORT_CODES}: ${one(f.codes)}`].filter(Boolean).join('\n');
    const { error } = edit.row
      ? await supabase.from('fx_items').update({ title: f.title.trim(), status: f.status, summary }).eq('id', edit.row.id)
      : await supabase.from('fx_items').insert({ kind: 'product', title: f.title.trim(), category: 'Added by hand', status: f.status, summary });
    setBusy('');
    if (error) { setMsg({ ok: false, text: message(error) }); return; }
    setEdit(null); setMsg({ ok: true, text: tt('Saved.', 'Disimpan.') }); void load();
  }
  async function remove(r: Product) {
    if (!confirm(tt(`Remove "${r.title}" from the product list?${r.source_key && !r.missing_since ? ' It is still in MYRA, so the next update brings it back: remove it there to keep it out.' : ''}`, `Buang "${r.title}" daripada senarai produk?${r.source_key && !r.missing_since ? ' Ia masih ada dalam MYRA, jadi kemas kini seterusnya akan membawanya semula: buang di sana untuk mengekalkannya di luar.' : ''}`))) return;
    setBusy(r.id); const { error } = await supabase.from('fx_items').delete().eq('id', r.id); setBusy('');
    if (error) setMsg({ ok: false, text: message(error) }); else { setMsg({ ok: true, text: tt('Removed.', 'Dibuang.') }); void load(); }
  }

  const title = tt('Products', 'Produk');
  if (!allowed) return <Page title={title}><div data-testid="products-locked"><Note tone="warn">{tt('The product list is open to FACERINNA staff, and to anyone else only when an admin allows it. Please ask a FACERINNA admin to give you access.', 'Senarai produk dibuka untuk staf FACERINNA, dan untuk orang lain hanya dengan kebenaran admin. Sila minta admin FACERINNA memberi anda akses.')}</Note></div></Page>;
  return (
    <Page title={title} eyebrow={tt('FACERINNA only', 'FACERINNA sahaja')} wide
      aside={isAdmin ? <div className="flex flex-wrap gap-2">
        <Link to="/admin/site?section=sheets" className="btn-ghost !py-2" data-testid="products-sheets"><FlaskConical className="h-4 w-4" aria-hidden />{tt('Edit clinical data sheets', 'Sunting helaian data klinikal')}</Link>
        <button type="button" className="btn-ghost !py-2" disabled={!!busy} onClick={update} data-testid="products-sync"><RefreshCw className={`h-4 w-4 ${busy === 'sync' ? 'animate-spin' : ''}`} aria-hidden />{busy === 'sync' ? tt('Updating…', 'Mengemas kini…') : tt('Update from MYRA', 'Kemas kini daripada MYRA')}</button>
        <button type="button" className="btn !py-2" disabled={!!busy} onClick={() => open(null)} data-testid="products-add"><Plus className="h-4 w-4" aria-hidden />{tt('Add a product', 'Tambah produk')}</button></div> : undefined}>
      <div className="grid gap-4" data-testid="products">
        <p className="-mt-2 text-sm text-ink-soft">{tt('FACERINNA\'s products as the regulatory registry (MYRA) lists them, with each notification and its expiry.', 'Produk FACERINNA seperti yang disenaraikan dalam daftar kawal selia (MYRA), bersama setiap notifikasi dan tarikh luputnya.')}</p>
        {isAdmin && <div className="card flex flex-wrap items-center gap-x-4 gap-y-2 p-3 text-sm" data-testid="products-daily">
          <span className="font-semibold">{tt('Daily update from MYRA', 'Kemas kini harian daripada MYRA')}</span>
          {dayWhy ? <span className="text-rose-700">{dayWhy === 'old' ? tt(WHY.old[0], WHY.old[1]) : dayWhy === 'noaccess' ? tt('Only a portal admin can see this.', 'Hanya admin portal boleh melihat ini.') : tt('The reports script did not answer.', 'Skrip laporan tidak menjawab.')}</span>
            : !day ? <span className="text-ink-mute">{tt('Checking…', 'Menyemak…')}</span>
            : <><Badge tone={day.on ? 'green' : 'slate'}>{day.on ? tt('On', 'Hidup') : tt('Off', 'Mati')}</Badge>
              <span className="text-ink-soft">{day.on ? tt(`Runs by itself once a day, about ${day.hour}:00 (the script's time zone), even when nobody is signed in.`, `Berjalan sendiri sekali sehari, kira-kira ${day.hour}:00 (zon waktu skrip), walaupun tiada sesiapa log masuk.`) : tt('Switch it on and the list follows MYRA by itself every day.', 'Hidupkan dan senarai akan mengikut MYRA dengan sendirinya setiap hari.')}</span>
              {day.last && <span className="text-ink-mute" data-testid="products-daily-last">{tt('Last run', 'Larian terakhir')} {new Date(day.last.at).toLocaleString(curLang() === 'en' ? 'en-GB' : dateLocale(), { dateStyle: 'medium', timeStyle: 'short' })}: {day.last.ok
                ? syncWords(day.last, tt)
                : <span className="text-rose-700">{tt('did not complete', 'tidak selesai')} ({runWhy(day.last, tt)})</span>}</span>}
              <span className="ml-auto flex gap-2">{day.on
                ? <button type="button" className="btn-ghost !py-1.5 text-sm" disabled={!!busy} onClick={async () => { setBusy('day'); await dayLoad('off'); setBusy(''); }} data-testid="daily-off">{tt('Switch off', 'Matikan')}</button>
                : <button type="button" className="btn !py-1.5 text-sm" disabled={!!busy} onClick={async () => { setBusy('day'); await dayLoad('enable'); setBusy(''); }} data-testid="daily-on">{busy === 'day' ? tt('Switching on…', 'Menghidupkan…') : tt('Switch on', 'Hidupkan')}</button>}</span></>}
        </div>}
        {checks.length > 0 && <details className="card p-3 text-sm" data-testid="registry-checks">
          <summary className="cursor-pointer font-semibold">{tt(`Registry checks: ${checks.reduce((n, c) => n + c.items.length, 0)} things to look at in MYRA`, `Semakan daftar: ${checks.reduce((n, c) => n + c.items.length, 0)} perkara untuk disemak dalam MYRA`)}</summary>
          <p className="mt-1 text-ink-soft">{tt('Put these right in the registry itself; the next update brings the fix in.', 'Betulkan dalam daftar itu sendiri; kemas kini seterusnya akan membawa pembetulan masuk.')}</p>
          <ul className="mt-2 grid gap-2">{checks.map(c => <li key={c.key} data-check={c.key}><b>{ms ? c.ms : z(c.en)}</b> ({c.items.length})<ul className="ml-4 list-disc text-ink-soft">{c.items.map(x => <li key={x}>{x}</li>)}</ul></li>)}</ul>
        </details>}
        <div className="flex flex-wrap items-center gap-2">
          <input className="field min-w-0 max-w-sm flex-1 !py-2" type="search" placeholder={tt('Search name, SKU or notification', 'Cari nama, SKU atau notifikasi')} aria-label={tt('Search', 'Cari')} value={q} onChange={e => setQ(e.target.value)} />
          <select className="field !w-auto !py-2" aria-label={tt('Status', 'Status')} value={status} onChange={e => setStatus(e.target.value)}><option value="">{tt('Every status', 'Semua status')}</option>{STATUSES.map(s => <option key={s} value={s}>{ms ? STATUS_MS[s] : z(s)}</option>)}</select>
          {(ends.size > 0 || onlyEnds) && <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={onlyEnds} onChange={e => { const on = e.target.checked; setOnlyEnds(on); setAddress(o => { const n = new URLSearchParams(o); if (on) n.set('ends', 'soon'); else n.delete('ends'); return n; }, { replace: true }); }} data-testid="ends-only" />{tt(`Notification ends within ${ENDS_WITHIN} days (${ends.size})`, `Notifikasi tamat dalam ${ENDS_WITHIN} hari (${ends.size})`)}</label>}
          {(gone > 0 || onlyGone) && <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={onlyGone} onChange={e => { const on = e.target.checked; setOnlyGone(on); setAddress(o => { const n = new URLSearchParams(o); if (on) n.set('missing', '1'); else n.delete('missing'); return n; }, { replace: true }); }} data-testid="only-missing" />{tt('Not in the registry', 'Tiada dalam daftar')} ({gone})</label>}
          {links && <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={noReport} onChange={e => setNoReport(e.target.checked)} data-testid="no-report" />{tt('Active, with no test report', 'Aktif, tanpa laporan ujian')}</label>}
          {rows && <span className="text-sm text-ink-mute">{shown.length} {tt('of', 'daripada')} {rows.length}</span>}
        </div>
        {isAdmin && gone > 0 && <Note tone="warn"><span data-testid="missing-note">{tt(`${gone} of these products are not in the registry any more. Nothing was removed: check them in MYRA, and remove a product here yourself when it is really gone.`, `${gone} daripada produk ini tiada lagi dalam daftar. Tiada yang dibuang: semak dalam MYRA, dan buang produk di sini sendiri apabila ia benar-benar tiada lagi.`)}</span></Note>}
        {msg && <Note tone={!msg.ok ? 'error' : msg.warn ? 'warn' : 'ok'}>{msg.text}</Note>}
        {err && <Failed what={tt('The products could not be read.', 'Produk tidak dapat dibaca.')} why={err} again={() => { setErr(''); void load(); }} />}
        {!rows && !err && <Spinner label={tt('Loading', 'Memuatkan')} />}
        {rows && (shown.length === 0 ? <Empty>{rows.length ? tt('Nothing matches.', 'Tiada yang sepadan.') : tt('No product is listed yet.', 'Belum ada produk disenaraikan.')}</Empty> : (
          <div className="card overflow-x-auto">
            <Table>
              <TableHeader><tr><TableHead>{tt('Product', 'Produk')}</TableHead><TableHead>SKU</TableHead><TableHead>{tt('NPRA notification', 'Notifikasi NPRA')}</TableHead><TableHead>{tt('Expiry', 'Luput')}</TableHead><TableHead>{tt('Halal ID', 'ID Halal')}</TableHead><TableHead>{tt('Status', 'Status')}</TableHead>{links && <TableHead>{tt('Test reports', 'Laporan ujian')}</TableHead>}{isAdmin && <TableHead className="w-24 text-right">{tt('Change', 'Ubah')}</TableHead>}</tr></TableHeader>
              <TableBody><AnimatePresence initial={false}>{shown.map((r, i) => (
                <Fragment key={r.id}><AnimatedRow index={Math.min(i, 12)} data-product={r.title}>
                  <TableCell className="min-w-[14rem] font-semibold">{r.title}{!r.source_key && r.category === 'Added by hand' && <span className="ml-2 text-xs font-normal text-ink-mute">{tt('added by hand', 'ditambah sendiri')}</span>}
                    {r.missing_since && <span className="mt-1 block text-xs font-normal text-amber-800" data-testid="missing-since">{tt('Not in the registry since', 'Tiada dalam daftar sejak')} {fmtDate(r.missing_since)}</span>}</TableCell>
                  <TableCell className="whitespace-nowrap text-ink-soft">{fact(r, LABELS.sku)}</TableCell>
                  <TableCell className="whitespace-nowrap">{fact(r, LABELS.not) || <span className="text-ink-mute">{tt('not yet notified', 'belum dinotifikasi')}</span>}</TableCell>
                  <TableCell className="whitespace-nowrap text-ink-soft">{fact(r, LABELS.exp)}{ends.has(r.id) && <span className="ml-2"><Badge tone={endTone(ends.get(r.id)!.days)}>{endWords(ends.get(r.id)!.days, tt)}</Badge></span>}</TableCell>
                  <TableCell className="whitespace-nowrap text-ink-soft">{fact(r, LABELS.halal)}</TableCell>
                  <TableCell><Badge tone={r.status === 'Active' ? 'green' : r.status === 'Coming' ? 'blue' : 'slate'}>{ms ? STATUS_MS[r.status] ?? r.status : z(r.status)}</Badge>{fact(r, LABELS.reg) && <span className="ml-2 text-xs text-ink-mute">{fact(r, LABELS.reg)}</span>}</TableCell>
                  {links && <TableCell className="whitespace-nowrap" data-reports={links.get(r.id)?.length ?? 0}>{(links.get(r.id)?.length ?? 0) > 0
                    ? <button type="button" className="inline-flex items-center gap-1 font-semibold text-brand-deep hover:underline" aria-expanded={openId === r.id} onClick={() => setOpenId(o => o === r.id ? '' : r.id)}>{links.get(r.id)!.length}<ChevronDown className={`h-4 w-4 transition ${openId === r.id ? 'rotate-180' : ''}`} aria-hidden /></button>
                    : <span className={r.status === 'Active' ? 'font-semibold text-amber-700' : 'text-ink-mute'}>{tt('none', 'tiada')}</span>}</TableCell>}
                  {isAdmin && <TableCell className="whitespace-nowrap text-right">
                    <button type="button" className="rounded-lg p-1.5 hover:bg-page" disabled={!!busy} aria-label={tt(`Edit ${r.title}`, `Sunting ${r.title}`)} onClick={() => open(r)}><Pencil className="h-4 w-4" /></button>
                    <button type="button" className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50" disabled={!!busy} aria-label={tt(`Remove ${r.title}`, `Buang ${r.title}`)} onClick={() => void remove(r)}><Trash2 className="h-4 w-4" /></button>
                  </TableCell>}
                </AnimatedRow>
                {links && openId === r.id && <tr data-reports-of={r.title}><td colSpan={9} className="bg-page/50 px-4 py-3"><ul className="grid gap-2 text-sm">{(links.get(r.id) ?? []).map(x => (
                  <li key={x.no}><b>{x.reportNo || tt('(no report number)', '(tiada nombor laporan)')}</b> <span className="text-ink-soft">{[x.lab, x.date].filter(Boolean).join(' · ')}</span>
                    {x.param && <span className="block text-ink-soft">{x.param}</span>}
                    {[x.claimsInstrument, x.claimsPanel, x.claimsOther].filter(Boolean).map((c, k) => <span key={k} className="block">{c}</span>)}</li>))}</ul>
                  <p className="mt-2 text-xs text-ink-mute">{tt('Confidential: for your own use. Do not share or publish.', 'Sulit: untuk kegunaan anda sahaja. Jangan kongsi atau siarkan.')}</p></td></tr>}
                </Fragment>))}</AnimatePresence></TableBody>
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
            <div><label className="label" htmlFor="pr-status">{tt('Status', 'Status')}</label><select id="pr-status" className="field" value={edit.f.status} onChange={e => setEdit({ ...edit, f: { ...edit.f, status: e.target.value } })}>{STATUSES.map(s => <option key={s} value={s}>{ms ? STATUS_MS[s] : z(s)}</option>)}</select></div>
            <div><label className="label" htmlFor="pr-not">{tt('NPRA notification number', 'Nombor notifikasi NPRA')}</label><input id="pr-not" className="field" maxLength={60} value={edit.f.not} onChange={e => setEdit({ ...edit, f: { ...edit.f, not: e.target.value } })} /></div>
            <div><label className="label" htmlFor="pr-exp">{tt('Notification expiry', 'Tarikh luput notifikasi')}</label><input id="pr-exp" className="field" maxLength={40} placeholder="DD/MM/YYYY" value={edit.f.exp} onChange={e => setEdit({ ...edit, f: { ...edit.f, exp: e.target.value } })} /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="pr-codes">{tt('Report codes (to link test reports)', 'Kod laporan (untuk memautkan laporan ujian)')}</label><input id="pr-codes" className="field" maxLength={200} placeholder={tt('SKU codes as the reports book has them, comma between', 'Kod SKU seperti dalam buku laporan, dipisahkan koma')} value={edit.f.codes} onChange={e => setEdit({ ...edit, f: { ...edit.f, codes: e.target.value } })} />
              <p className="mt-1 text-xs text-ink-mute">{tt('Only needed when the product\'s name differs from the reports book. Kept through updates from MYRA.', 'Hanya perlu apabila nama produk berbeza daripada buku laporan. Dikekalkan semasa kemas kini daripada MYRA.')}</p></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="pr-halal">{tt('Halal ID', 'ID Halal')}</label><input id="pr-halal" className="field" maxLength={60} value={edit.f.halal} onChange={e => setEdit({ ...edit, f: { ...edit.f, halal: e.target.value } })} /></div>
            {msg && !msg.ok && <div className="sm:col-span-2"><Note tone="error">{msg.text}</Note></div>}
            <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="btn-ghost" disabled={!!busy} onClick={() => setEdit(null)}>{tt('Cancel', 'Batal')}</button>
              <button type="submit" className="btn" disabled={!!busy || !edit.f.title.trim()} data-testid="products-save">{busy === 'save' ? tt('Saving…', 'Menyimpan…') : tt('Save', 'Simpan')}</button></div>
          </form>
        </DialogContent>}
      </Dialog>
    </Page>
  );
}
