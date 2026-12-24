import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { message, supabase } from '../lib/supabase';
import { dropPhoto, MAX_PHOTO, shrink, storePhoto, usePhotos, type PhotoRow, type View } from '../lib/photos';
import { photoSetsOf, VIEWS } from '../lib/photoSets';
import { photoVisit, todayHere, visitOn } from '../lib/visits';
import { visitName } from '../lib/instruments';
import { two } from '../lib/i18n';
import { CAMERAS } from '../lib/reportEquipment';
import { useTt } from '../admin/words';
import { Note, fmtDate } from './ui';
import { ProgressiveFluxLoader } from '@/components/ui/progressive-flux-loader';

/* The photographs a doctor or assessor takes of a patient of their clinic: at a visit, with a named camera or machine, of a named
   view. They are laid out by equipment and view, with the visits side by side, so that a missing one is seen at once. The database
   decides who may add (migration 0060); before it knows the question, or for anybody else, nothing is drawn. */
interface Ready { key: number; blob: Blob; url: string }
export default function ClinicPhotos({ enrolmentId, visits, startedOn, open }: { enrolmentId: string; visits: number[]; startedOn: string; open: boolean }) {
  const { tt, ms } = useTt(); const [may, setMay] = useState<boolean | null>(null); const { rows, urls, err, setErr, load } = usePhotos(enrolmentId, 'clinic');
  const days = useMemo(() => [...new Set(visits.length ? visits : [0])].sort((a, b) => a - b), [visits]); const today = todayHere();
  const [adding, setAdding] = useState(false); const [visit, setVisit] = useState(() => days.filter(d => (visitOn(startedOn, d) ?? '9') <= today).pop() ?? days[0]); const [device, setDevice] = useState(''); const [view, setView] = useState<View>('');
  const [ready, setReady] = useState<Ready[]>([]); const [step, setStep] = useState<{ done: number; of: number } | null>(null); const [said, setSaid] = useState(''); const cam = useRef<HTMLInputElement>(null), files = useRef<HTMLInputElement>(null), box = useRef<HTMLDivElement>(null), n = useRef(0), held = useRef<Ready[]>([]); held.current = ready;
  useEffect(() => { let live = true; setMay(null); void supabase.rpc('fx_photo_may_add', { p_enrolment: enrolmentId }).then(({ data, error }) => { if (live) setMay(!error && data === true); }, () => { if (live) setMay(false); }); return () => { live = false; }; }, [enrolmentId]);
  useEffect(() => () => held.current.forEach(r => URL.revokeObjectURL(r.url)), []);
  const sets = photoSetsOf(rows ?? [], days, photoVisit); if (may === null || (!may && !sets.length)) return null; const canAdd = may && open;
  const name = (p: { device?: string; view?: View }) => [p.device, p.view ? two(VIEWS[p.view]) : ''].filter(Boolean).join(' · ');
  function start(v?: number, of?: PhotoRow) { const last = of ?? rows?.[0]; if (v !== undefined) setVisit(v); if (of || !device) setDevice(last?.device ?? ''); if (of) setView(of.view ?? ''); setAdding(true); setSaid(''); setTimeout(() => box.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60); }
  async function pick(list: FileList | null) {
    setErr(''); setSaid(''); let bad = 0;
    for (const f of [...(list ?? [])].slice(0, 12)) { try { if (!f.type.startsWith('image/')) throw new Error('kind'); const blob = await shrink(f, 2400); if (blob.size > MAX_PHOTO) throw new Error('big'); const r = { key: ++n.current, blob, url: URL.createObjectURL(blob) }; setReady(v => [...v, r]); } catch { bad++; } }
    if (bad) setErr(tt('A picture could not be read. Export it as JPEG or PNG and try again.', 'Satu gambar tidak dapat dibaca. Eksport sebagai JPEG atau PNG dan cuba lagi.'));
  }
  const away = (r: Ready) => { URL.revokeObjectURL(r.url); setReady(v => v.filter(x => x.key !== r.key)); };
  async function save() {
    const list = [...ready], first = visit === days[0]; setErr(''); setSaid(''); setStep({ done: 0, of: list.length }); let done = 0;
    for (const r of list) { try { await storePhoto(enrolmentId, r.blob, { kind: first ? 'before' : 'after', visit, caption: `Day ${visit}`, device: device.trim(), view }); away(r); setStep({ done: ++done, of: list.length }); } catch (e) { setErr(message(e)); break; } }
    setStep(null); if (done) { setSaid(`${done} ${tt('photographs saved.', 'gambar disimpan.')}`); if (done === list.length) setAdding(false); await load(); }
  }
  async function remove(r: PhotoRow) { if (!confirm(tt('Remove this photograph for good? A signed report keeps its own copy.', 'Buang gambar ini selama-lamanya? Laporan yang ditandatangani menyimpan salinannya sendiri.'))) return; setErr(''); try { await dropPhoto(r); } catch (e) { setErr(message(e)); } await load(); }
  return (
    <div className="seg" data-jump={tt('Clinic photos', 'Gambar klinik')} data-testid="clinic-photos"><h3 className="mb-2 font-semibold">{tt('Photographs taken at the clinic', 'Gambar yang diambil di klinik')}</h3>
      <p className="mb-3 text-sm text-ink-soft">{tt('Use the same equipment, view, light and distance at every visit: only photographs of the same kind can be compared in the report. The patient sees them on their ticket.', 'Gunakan peralatan, pandangan, cahaya dan jarak yang sama pada setiap lawatan: hanya gambar yang sejenis boleh dibandingkan dalam laporan. Pesakit melihatnya pada tiket mereka.')}</p>
      {err && <div className="mb-3"><Note tone="error">{err}</Note></div>}{said && <div className="mb-3"><Note tone="ok">{said}</Note></div>}
      <ul className="grid gap-3">{sets.map(s => <li key={s.key} className="min-w-0 rounded-xl border border-line bg-white p-3" data-set={s.key}><p className="mb-2 break-words text-sm font-semibold">{name(s.of)}</p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-3 [&>*]:min-w-0">{days.map(d => <div key={d} className="grid content-start gap-2" data-at={d}><span className="text-sm text-ink-soft">{visitName(d, ms)}</span>
          {(s.at.get(d) ?? []).map(r => <figure key={r.id} className="grid gap-1" data-photo={r.id}><a href={urls[r.id] || undefined} target="_blank" rel="noreferrer" className="block rounded-xl bg-page">{urls[r.id] ? <img src={urls[r.id]} alt={`${name(r)}, ${visitName(d, ms)}`} loading="lazy" className="h-40 w-full rounded-xl object-contain" /> : <span className="grid h-40 place-items-center px-2 text-center text-sm text-ink-mute">{tt('Loading the photo', 'Memuatkan gambar')}</span>}</a>
            <figcaption className="flex items-center justify-between gap-1 text-xs text-ink-mute">{fmtDate(r.created_at)}{canAdd && <button type="button" className="grid h-11 w-11 place-items-center rounded-lg text-rose-700 hover:bg-rose-50" aria-label={`${tt('Remove', 'Buang')}: ${name(r)}, ${visitName(d, ms)}`} onClick={() => void remove(r)}><Trash2 className="h-4 w-4" aria-hidden /></button>}</figcaption></figure>)}
          {!s.at.has(d) && (canAdd ? <button type="button" className="grid h-40 place-items-center rounded-xl border-2 border-dashed border-line px-2 text-center text-sm font-semibold text-brand-deep hover:bg-brand-soft/50" onClick={() => start(d, s.of)} data-testid="fill-visit"><span><Plus className="mx-auto h-5 w-5" aria-hidden />{tt('Add this visit', 'Tambah lawatan ini')}</span></button> : <span className="grid h-40 place-items-center rounded-xl bg-page text-sm text-ink-mute">{tt('Not added', 'Belum ada')}</span>)}</div>)}</div></li>)}</ul>
      {canAdd && !adding && <button type="button" className={`${sets.length ? 'btn-ghost mt-3' : 'btn'}`} onClick={() => start()} data-testid="clinic-photo-add"><Camera className="h-4 w-4" aria-hidden />{tt('Add photographs', 'Tambah gambar')}</button>}
      {canAdd && adding && <div ref={box} className="mt-3 grid gap-3 rounded-xl border border-line bg-page/50 p-3" data-testid="clinic-photo-form">
        <div className="grid gap-3 sm:grid-cols-3 [&>*]:min-w-0">
          <div><label className="label" htmlFor="cp-visit">{tt('Visit', 'Lawatan')}</label><select id="cp-visit" className="field !py-2" value={visit} onChange={e => setVisit(Number(e.target.value))}>{days.map(d => <option key={d} value={d}>{visitName(d, ms)}</option>)}</select></div>
          <div><label className="label" htmlFor="cp-device">{tt('Taken with', 'Diambil dengan')}</label><input id="cp-device" className="field !py-2" list="cp-cameras" maxLength={120} value={device} onChange={e => setDevice(e.target.value)} placeholder={tt('Choose or type', 'Pilih atau taip')} /><datalist id="cp-cameras">{CAMERAS.map(c => <option key={c} value={c} />)}</datalist></div>
          <div><label className="label" htmlFor="cp-view">{tt('View', 'Pandangan')}</label><select id="cp-view" className="field !py-2" value={view} onChange={e => setView(e.target.value as View)}><option value="">{tt('Not stated', 'Tidak dinyatakan')}</option>{(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map(v => <option key={v} value={v}>{two(VIEWS[v])}</option>)}</select></div>
        </div>
        {!device.trim() && <div className="flex flex-wrap gap-2">{CAMERAS.slice(0, 3).map(c => <button key={c} type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => setDevice(c)} data-camera={c}>{c}</button>)}</div>}
        <input ref={cam} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden data-testid="cp-camera" onChange={e => { const l = e.target.files; void pick(l).then(() => { if (cam.current) cam.current.value = ''; }); }} />
        <input ref={files} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden data-testid="cp-files" onChange={e => { const l = e.target.files; void pick(l).then(() => { if (files.current) files.current.value = ''; }); }} />
        <div className="grid grid-cols-2 gap-2 sm:max-w-md"><button type="button" className="btn-ghost min-h-[3.25rem] !px-2" disabled={Boolean(step)} onClick={() => cam.current?.click()}><Camera className="h-5 w-5" aria-hidden />{tt('Take a photo', 'Ambil gambar')}</button><button type="button" className="btn-ghost min-h-[3.25rem] !px-2" disabled={Boolean(step)} onClick={() => files.current?.click()}><ImagePlus className="h-5 w-5" aria-hidden />{tt('Choose pictures', 'Pilih gambar')}</button></div>
        {ready.length > 0 && <ul className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-2" data-testid="cp-ready">{ready.map(r => <li key={r.key} className="relative"><img src={r.url} alt={tt('Not saved yet', 'Belum disimpan')} className="h-32 w-full rounded-xl bg-white object-contain" />{!step && <button type="button" className="absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-full bg-white/95 text-rose-700 shadow" aria-label={tt('Take this picture out', 'Keluarkan gambar ini')} onClick={() => away(r)}><X className="h-4 w-4" aria-hidden /></button>}</li>)}</ul>}
        <p className="text-xs text-ink-mute">{tt('The pictures are made smaller, and what the camera wrote in them (place, time, name) is left out. Look that no name is shown in the picture itself.', 'Gambar dikecilkan, dan apa yang ditulis oleh kamera di dalamnya (tempat, masa, nama) tidak disertakan. Pastikan tiada nama kelihatan dalam gambar itu sendiri.')}</p>
        {step && <ProgressiveFluxLoader value={(step.done / step.of) * 100} label={tt('Saving the photographs', 'Menyimpan gambar')} phases={[{ at: 0, label: tt('Sending', 'Menghantar') }, { at: 50, label: tt('More than half way', 'Lebih separuh jalan') }, { at: 100, label: tt('All sent', 'Semua dihantar') }]} />}
        <div className="flex flex-wrap items-center gap-2"><button type="button" className="btn" disabled={!ready.length || !device.trim() || Boolean(step)} onClick={() => void save()} data-testid="cp-save">{step ? `${tt('Saving', 'Menyimpan')} ${Math.min(step.done + 1, step.of)} / ${step.of}` : `${tt('Save', 'Simpan')}${ready.length ? ` (${ready.length})` : ''}`}</button><button type="button" className="btn-ghost" disabled={Boolean(step)} onClick={() => { ready.forEach(away); setAdding(false); }}>{tt('Cancel', 'Batal')}</button>
          {ready.length > 0 && !device.trim() && <span className="text-sm text-amber-900">{tt('Say what they were taken with.', 'Nyatakan peralatan yang digunakan.')}</span>}{step && <span className="text-sm text-ink-soft" aria-live="polite">{tt('Keep this page open.', 'Jangan tutup halaman ini.')}</span>}</div>
      </div>}
    </div>);
}
