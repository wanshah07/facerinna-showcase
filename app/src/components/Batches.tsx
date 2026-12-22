import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { PackageCheck, Trash2 } from 'lucide-react';
import { message } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z } from '../lib/i18n';
import { addBatch, batches, onDay, removeBatch, type Batch } from '../lib/clinicDay';
import { todayHere } from '../lib/visits';
import { Badge, Note, fmtDate } from './ui';

/** Which batch of the product this participant was given, and when it expires: written by the clinic or the team, read by the
    participant. With it a reaction can be traced to a batch, and to everybody else who has it. Draws nothing before
    migration 0058, and nothing for a participant until there is one. */
export default function ProductBatches({ enrolmentId, products, canWrite, team = false }: { enrolmentId: string; products: string[]; canWrite: boolean; team?: boolean }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en)); const uid = useAuth().session?.user.id;
  const [rows, setRows] = useState<Batch[] | null>(null); const [open, setOpen] = useState(false); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const blank = () => ({ product: products[0] ?? '', batch: '', expires: '', given: todayHere() }); const [f, setF] = useState(blank);
  const load = useCallback(() => { void batches(enrolmentId).then(setRows); }, [enrolmentId]);
  useEffect(() => { load(); return onDay(load); }, [load]);
  if (!rows || (!rows.length && !canWrite)) return null; const today = todayHere();
  const set = (k: keyof ReturnType<typeof blank>) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));
  async function save(e: FormEvent) { e.preventDefault(); setBusy(true); setErr(''); try { await addBatch(enrolmentId, { ...f, product: f.product.trim(), batch: f.batch.trim() }); setF(blank()); setOpen(false); } catch (x) { setErr(message(x)); } setBusy(false); }
  async function drop(b: Batch) { if (!confirm(ms ? `Buang kelompok ${b.batch} daripada tiket ini?` : z(`Remove batch ${b.batch} from this ticket?`))) return; setErr(''); try { await removeBatch(b.id); } catch (x) { setErr(message(x)); } }
  return (
    <div className="mt-3 grid gap-2" data-testid="batches">
      <p className="flex items-center gap-2 text-sm font-semibold"><PackageCheck className="h-4 w-4 text-brand-deep" aria-hidden />{tt('Batch on the pack', 'Kelompok pada bungkusan')}</p>
      {rows.length > 0 && <ul className="fill [--least:18rem]">{rows.map(b => (
        <li key={b.id} className="flex min-w-0 items-start justify-between gap-2 rounded-xl border border-line bg-white p-3 text-sm" data-batch={b.batch}>
          <span className="min-w-0"><span className="block break-words font-semibold">{b.batch} {b.expires_on && b.expires_on < today && <Badge tone="red">{tt('expired', 'tamat tempoh')}</Badge>}</span>
            <span className="block break-words text-ink-soft">{b.product}</span>
            <span className="block text-ink-soft">{[`${tt('Given', 'Diberi')}: ${fmtDate(b.given_on)}`, b.expires_on ? `${tt('Expires', 'Tamat tempoh')}: ${fmtDate(b.expires_on)}` : ''].filter(Boolean).join(' · ')}</span></span>
          {canWrite && (team || b.by_user === uid) && <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-rose-700 hover:bg-page" aria-label={ms ? `Buang kelompok ${b.batch}` : z(`Remove batch ${b.batch}`)} onClick={() => void drop(b)}><Trash2 className="h-4 w-4" aria-hidden /></button>}
        </li>))}</ul>}
      {canWrite && !open && <div><button type="button" className="btn-ghost min-h-[2.75rem] !py-2 text-sm" onClick={() => { setF(blank()); setOpen(true); }} data-testid="batch-open">{rows.length ? tt('Add another batch', 'Tambah kelompok lain') : tt('Write the batch and expiry', 'Tulis kelompok dan tarikh luput')}</button></div>}
      {canWrite && open && <form onSubmit={save} className="grid gap-3 rounded-xl border border-line bg-white p-3 sm:grid-cols-2" data-testid="batch-form">
        <div><label className="label" htmlFor={`bt-p-${enrolmentId}`}>{tt('Product', 'Produk')}</label>{products.length
          ? <select id={`bt-p-${enrolmentId}`} className="field" value={f.product} onChange={set('product')}>{products.map(p => <option key={p}>{p}</option>)}</select>
          : <input id={`bt-p-${enrolmentId}`} className="field" required maxLength={120} placeholder={tt('Name on the pack', 'Nama pada bungkusan')} value={f.product} onChange={set('product')} />}</div>
        <div><label className="label" htmlFor={`bt-b-${enrolmentId}`}>{tt('Batch number', 'Nombor kelompok')}</label><input id={`bt-b-${enrolmentId}`} className="field uppercase" required maxLength={60} placeholder={tt('As printed on the pack', 'Seperti yang dicetak pada bungkusan')} value={f.batch} onChange={set('batch')} /></div>
        <div><label className="label" htmlFor={`bt-e-${enrolmentId}`}>{tt('Expiry date', 'Tarikh luput')}</label><input id={`bt-e-${enrolmentId}`} type="date" className="field" value={f.expires} onChange={set('expires')} /></div>
        <div><label className="label" htmlFor={`bt-g-${enrolmentId}`}>{tt('Given on', 'Diberi pada')}</label><input id={`bt-g-${enrolmentId}`} type="date" className="field" required max={today} value={f.given} onChange={set('given')} /></div>
        <div className="flex flex-wrap gap-2 sm:col-span-2"><button className="btn" disabled={busy} data-testid="batch-save">{tt('Save the batch', 'Simpan kelompok')}</button><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>{tt('Cancel', 'Batal')}</button></div>
      </form>}
      {err && <Note tone="error">{err}</Note>}
    </div>
  );
}
