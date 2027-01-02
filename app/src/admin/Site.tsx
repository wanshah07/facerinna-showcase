import { useCallback, createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useUnsaved } from './unsaved';
import { ArrowDown, ArrowUp, ExternalLink, Eye, EyeOff, FileText, LayoutGrid, Pencil, Plus, Rows3, Trash2, Upload } from 'lucide-react';
import { ZoomThumb } from '../components/ui/zoom';
import { ToastSave } from '../components/ui/toast-save';
import { AnimatePresence } from 'motion/react';
import { DEFAULTS } from 'virtual:fx-site-defaults';
import { supabase, message } from '../lib/supabase';
import { Badge, Note, Spinner, Failed } from '../components/ui';
import { BoothFrame } from './Booth';
import { DOC, SECTIONS, SETTINGS, TR_LANGS, TR_NAMES, cleanSection, type Field, type Opt, type Section, type SiteData, type TrLang } from '../site/schema';
import { curLang, useLang, z } from '../lib/i18n';

/* The main page, section by section, from the hero to the footer. Each section starts from what the page
   shows today (read from the page's own code at build time), and nothing reaches the public page until the
   section is switched on. Saving clears the main page's copy in this browser, so the next visit to the main
   page shows the change. */

type Row = { key: string; live: boolean; data: SiteData; updated_at: string };
const BUCKET = 'fx-site', LAB = 'fx-lab-reports';
/** the names a product may have, and the row of a list to open first: both for the clinical data sheets */
const Names = createContext<string[]>([]); const First = createContext('');
/** Every private report a section names, however deep. */
const docsOf = (v: unknown): string[] => (Array.isArray(v) ? v.flatMap(docsOf) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => (k === 'doc' && typeof x === 'string' && DOC.test(x) ? [x] : docsOf(x))) : []);
const SITE_ROOT = new URL('../', location.origin + location.pathname).href;
const abs = (u: string) => { try { return new URL(u, SITE_ROOT).href; } catch { return u; } };
const starting = (key: string): SiteData => structuredClone({ ...(SETTINGS[key] ?? {}), ...(DEFAULTS[key] ?? {}) });
function forgetMainPageCopy() { try { localStorage.removeItem('fx.site.v1'); } catch { /* private window */ } }
/* Bahasa Malaysia for the editor: its own words, and each section's and field's label from the schema */
function useBm() {
  const { lang } = useLang(); const ms = lang === 'ms';
  return {
    ms, tt: (en: string, my: string) => (ms ? my : z(en)),
    lab: (x: { label: string; ms?: string }) => (ms ? x.ms ?? x.label : z(x.label)),
    opt: (o: Opt) => (ms ? o[2] ?? o[1] : z(o[1])),
  };
}

export default function SiteEditor() {
  const [rows, setRows] = useState<Record<string, Row> | null>(null);
  const [err, setErr] = useState('');
  /* ?section= and ?product= lead here from a product's sheet on the main page */
  const [q] = useSearchParams(); const wanted = q.get('section') ?? '', product = q.get('product') ?? '';
  const [key, setKey] = useState(SECTIONS.some(s => s.key === wanted) ? wanted : SECTIONS[0].key); const { tt, lab } = useBm();
  const LOCK = '__lock';   // not a section of the page: the page lock and each section's show, lock or hide
  const [unsaved, setUnsaved] = useState(false); useUnsaved(unsaved);
  const pick = (k: string) => {
    if (k === key) return;
    if (unsaved && !confirm(tt('Leave this section without saving? Your changes here will be lost.', 'Tinggalkan bahagian ini tanpa menyimpan? Perubahan anda di sini akan hilang.'))) return;
    setUnsaved(false); setKey(k);
  };
  const load = useCallback(() => {
    setErr(''); supabase.from('fx_site').select('key,live,data,updated_at').then(({ data, error }) => {
      if (error) { setErr(message(error)); return; }
      setRows(Object.fromEntries((data as Row[]).map(r => [r.key, r])));
    });
  }, []);
  useEffect(load, [load]);
  if (err) return <Failed what={tt('The main page could not be read.', 'Laman utama tidak dapat dibaca.')} why={err} again={load} />;
  if (!rows) return <Spinner label={tt('Loading the main page', 'Memuatkan laman utama')} />;
  const sec = SECTIONS.find(s => s.key === key) ?? SECTIONS[0];
  return (
    <div className="grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)] [&>*]:min-w-0">
      <nav aria-label={tt('Sections of the main page', 'Bahagian laman utama')} className="card h-fit p-2">
        <p className="px-2 pb-2 pt-1 text-xs font-bold uppercase tracking-wide text-ink-mute">{tt('From the top of the page', 'Dari bahagian atas halaman')}</p>
        <ul className="grid gap-1" data-testid="site-sections">
          {SECTIONS.map(s => {
            const r = rows[s.key];
            return (
              <li key={s.key}>
                <button type="button" onClick={() => pick(s.key)} aria-current={s.key === key ? 'true' : undefined} data-key={s.key}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold transition ${s.key === key ? 'bg-brand-soft text-brand-deep' : 'hover:bg-page'}`}>
                  <span>{lab(s)}</span>
                  {r ? (r.live ? <Badge tone="green">{tt('Live', 'Dipaparkan')}</Badge> : <Badge tone="amber">{tt('Draft', 'Draf')}</Badge>) : null}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 border-t border-line px-2 pb-2 pt-3 text-xs font-bold uppercase tracking-wide text-ink-mute">{tt('The whole page', 'Seluruh halaman')}</p>
        <button type="button" onClick={() => pick(LOCK)} aria-current={key === LOCK ? 'true' : undefined} data-key="lock"
          className={`flex w-full items-center rounded-xl px-3 py-2 text-left text-sm font-semibold transition ${key === LOCK ? 'bg-brand-soft text-brand-deep' : 'hover:bg-page'}`}>{tt('Page lock and sections', 'Kunci halaman dan bahagian')}</button>
      </nav>
      {key === LOCK ? (
        <section className="grid gap-3" data-testid="site-lock">
          <div className="card p-4"><h2 className="text-lg font-semibold">{tt('Page lock and sections', 'Kunci halaman dan bahagian')}</h2>
            <p className="text-sm text-ink-soft">{tt('Open, lock or hide the whole main page, show the welcome strip, and show, lock behind a passcode or hide each section. These take effect on the page\'s next load, without the draft and live step above.', 'Buka, kunci atau sembunyikan seluruh laman utama, tunjukkan jalur alu-aluan, dan tunjukkan, kunci dengan kod laluan atau sembunyikan setiap bahagian. Perubahan ini berkuat kuasa apabila halaman dimuatkan semula, tanpa langkah draf dan siaran di atas.')}</p></div>
          <BoothFrame part="page" title={tt('Page lock and sections', 'Kunci halaman dan bahagian')} />
        </section>
      ) : <SectionEditor key={sec.key} sec={sec} product={sec.key === 'sheets' ? product : ''} names={sec.key === 'sheets' ? ((rows.range?.data.products ?? DEFAULTS.range?.products ?? []) as { name?: string }[]).map(p => p.name ?? '').filter(Boolean) : []} row={rows[sec.key]} onDirty={setUnsaved} onSaved={r => setRows(v => {
        const next = { ...v }; if (r) next[sec.key] = r; else delete next[sec.key]; return next;
      })} />}
    </div>
  );
}

function SectionEditor({ sec, row, product, names, onSaved, onDirty }: { sec: Section; row?: Row; product: string; names: string[]; onSaved: (r: Row | null) => void; onDirty: (d: boolean) => void }) {
  const [data, setData] = useState<SiteData>(() => { const d: SiteData = row ? { ...starting(sec.key), ...row.data } : starting(sec.key); const list = d.sheets as SiteData[] | undefined; return product && names.includes(product) && Array.isArray(list) && !list.some(x => x.name === product) ? { ...d, sheets: [...list, { name: product, studies: [] }] } : d; });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [toast, setToast] = useState<'hidden' | 'initial' | 'loading' | 'success'>('hidden'); const { ms, tt, lab } = useBm();
  const set = (k: string, v: unknown) => { onDirty(true); setToast('initial'); setData(d => ({ ...d, [k]: v })); };
  /* the same field in the page's other languages: data.tr[lang][field] */
  type Tr = Partial<Record<TrLang, Record<string, string>>>;
  const trOf = (l: TrLang, k: string) => ((data.tr as Tr | undefined)?.[l]?.[k]) ?? '';
  const setTr = (l: TrLang, k: string, v: string) => { const tr = (data.tr as Tr | undefined) ?? {}; set('tr', { ...tr, [l]: { ...(tr[l] ?? {}), [k]: v } }); };

  async function save(live: boolean) {
    setBusy(true); setMsg(null);
    /* the last save wins, so whoever is about to write over somebody else's is told first */
    const { data: there } = await supabase.from('fx_site').select('key,updated_at').eq('key', sec.key); const theirs = (there as { key: string; updated_at: string }[] | null)?.find(r => r.key === sec.key)?.updated_at;
    if (theirs && theirs !== row?.updated_at && !confirm(tt('Somebody else saved this section after you opened it. Save yours over it? To see theirs first, press Cancel and load the page again.', 'Orang lain telah menyimpan bahagian ini selepas anda membukanya. Simpan versi anda di atasnya? Untuk melihat versi mereka dahulu, tekan Batal dan muat semula halaman.'))) { setBusy(false); return; }
    setToast(t => (t === 'hidden' ? t : 'loading'));
    const clean = cleanSection(sec.key, data);
    const { data: saved, error } = await supabase.from('fx_site').upsert({ key: sec.key, live, data: clean }).select('key,live,data,updated_at').single();
    setBusy(false);
    if (error) { setMsg({ ok: false, text: message(error) }); setToast(t => (t === 'hidden' ? t : 'initial')); return; }
    /* a private report that no study names any more is not kept */
    const gone = docsOf(row?.data).filter(x => !docsOf(clean).includes(x)); if (gone.length) void supabase.storage.from(LAB).remove(gone);
    onDirty(false); forgetMainPageCopy(); onSaved(saved as Row);
    setToast(t => (t === 'hidden' ? t : 'success')); setTimeout(() => setToast(t => (t === 'success' ? 'hidden' : t)), 2000);
    /* a sheet hangs on the name of its product: one that no product has is saved, and seen by nobody */
    const stray = sec.key === 'sheets' && names.length ? ((clean.sheets ?? []) as SiteData[]).filter(x => x.off !== true && !names.includes(String(x.name ?? ''))).map(x => String(x.name || tt('(untitled)', '(tiada tajuk)'))) : [];
    if (live && stray.length) { setMsg({ ok: false, text: tt(`Saved, and on the main page now, except the sheets that no product of the range has the name of: ${stray.join(', ')}.`, `Disimpan, dan kini di laman utama, kecuali helaian yang namanya tidak sepadan dengan mana-mana produk dalam rangkaian: ${stray.join(', ')}.`) }); return; }
    setMsg({ ok: true, text: live ? tt('Saved. It is on the main page now.', 'Disimpan. Ia kini dipaparkan di laman utama.') : tt('Saved as a draft. The main page still shows what it showed before.', 'Disimpan sebagai draf. Laman utama masih memaparkan apa yang dipaparkan sebelum ini.') });
  }
  async function reset() {
    const pdfs = docsOf(row?.data).length;
    if (!confirm((ms ? `Kembalikan "${lab(sec)}" kepada apa yang ditunjukkan oleh kod halaman itu sendiri? Apa yang disimpan di sini akan dibuang.` : z(`Put "${curLang() === 'zh' ? lab(sec) : sec.label}" back to what the page's own code shows? What was saved here is removed.`)) + (pdfs ? ` ${tt(`Laboratory reports (PDF) deleted for good with it: ${pdfs}.`, `Laporan makmal (PDF) yang turut dipadam selama-lamanya: ${pdfs}.`)}` : ''))) return;
    setBusy(true); setMsg(null);
    const { error } = await supabase.from('fx_site').delete().eq('key', sec.key);
    setBusy(false);
    if (error) { setMsg({ ok: false, text: message(error) }); return; }
    const gone = docsOf(row?.data); if (gone.length) void supabase.storage.from(LAB).remove(gone);
    forgetMainPageCopy(); onSaved(null); setData(starting(sec.key)); onDirty(false); setToast('hidden');
    setMsg({ ok: true, text: tt('Back to the page\'s own.', 'Kembali kepada asal halaman.') });
  }
  function preview() {
    try { localStorage.setItem('fx.site.preview', JSON.stringify({ [sec.key]: cleanSection(sec.key, data) })); } catch { /* ignore */ }
    window.open(SITE_ROOT + '?site-preview#' + (sec.anchor || ''), '_blank', 'noopener');
  }

  return (<Names.Provider value={names}><First.Provider value={product}>
    <section className="grid gap-4" aria-labelledby="site-sec-title" data-testid="site-editor" data-section={sec.key}>
      <div className="card grid gap-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="site-sec-title" className="text-lg font-semibold">{lab(sec)}</h2>
            <p className="text-sm text-ink-soft">{ms ? sec.aboutMs ?? sec.about : z(sec.about)}</p>
          </div>
          <div className="flex items-center gap-2">
            {row ? (row.live ? <Badge tone="green">{tt('On the main page', 'Di laman utama')}</Badge> : <Badge tone="amber">{tt('Draft, not shown', 'Draf, tidak dipaparkan')}</Badge>) : <Badge>{tt('The page\'s own', 'Asal halaman')}</Badge>}
          </div>
        </div>
        {sec.hideable && (
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={data.hidden === true} onChange={e => set('hidden', e.target.checked)} data-testid="site-hidden" />
            {tt('Take this section off the main page', 'Keluarkan bahagian ini dari laman utama')}
          </label>
        )}
      </div>

      <div className="card grid gap-4 p-4">
        {sec.fields.map(f => <div key={f.k} className="grid gap-1.5">
          <FieldEdit f={f} value={data[f.k]} onChange={v => set(f.k, v)} sec={sec.key} />
          {(f.type === 'text' || f.type === 'textarea') && f.site === true && (
            <details className="rounded-xl border border-line/70 bg-page/40 px-3 py-2" data-testid={`site-tr-${f.k}`} open={TR_LANGS.some(l => trOf(l, f.k))}>
              <summary className="cursor-pointer text-xs font-semibold text-ink-soft">{tt('In Bahasa Malaysia and Chinese (optional)', 'Dalam Bahasa Malaysia dan bahasa Cina (pilihan)')}</summary>
              <p className="mt-1 text-xs text-ink-mute">{tt('Shown to visitors who read the main page in that language. Left empty, they see the text above.', 'Dipaparkan kepada pelawat yang membaca laman utama dalam bahasa itu. Jika dibiarkan kosong, mereka melihat teks di atas.')}</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {TR_LANGS.map(l => <div key={l}><label className="label !text-xs" htmlFor={`tr-${sec.key}-${f.k}-${l}`} lang={l === 'zh' ? 'zh-Hans' : l}>{TR_NAMES[l]}</label>
                  {f.type === 'textarea'
                    ? <textarea id={`tr-${sec.key}-${f.k}-${l}`} className="field !text-sm" rows={2} maxLength={f.max} lang={l === 'zh' ? 'zh-Hans' : l} value={trOf(l, f.k)} onChange={e => setTr(l, f.k, e.target.value)} data-tr={`${f.k}.${l}`} />
                    : <input id={`tr-${sec.key}-${f.k}-${l}`} className="field !text-sm" maxLength={f.max} lang={l === 'zh' ? 'zh-Hans' : l} value={trOf(l, f.k)} onChange={e => setTr(l, f.k, e.target.value)} data-tr={`${f.k}.${l}`} />}</div>)}
              </div>
            </details>)}
        </div>)}
      </div>

      {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
      <div className="sticky bottom-3 z-30 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white/95 p-3 shadow-card backdrop-blur">
      {/* the floating reminder: Save keeps the section as it is (live stays live, a draft stays a draft).
          It stands on the bar, never over its buttons */}
      <div className="pointer-events-none absolute inset-x-0 bottom-full mb-2 flex justify-center px-3">
        <AnimatePresence>{toast !== 'hidden' && <ToastSave className="pointer-events-auto" state={toast} saveText={tt('Save', 'Simpan')} resetText={tt('Reset', 'Set semula')} initialText={tt('Unsaved changes', 'Perubahan belum disimpan')} loadingText={tt('Saving', 'Menyimpan')} successText={tt('Changes saved', 'Perubahan disimpan')} onSave={() => save(row?.live === true)}
          onReset={() => { setData(row ? { ...starting(sec.key), ...row.data } : starting(sec.key)); onDirty(false); setToast('hidden'); }} />}</AnimatePresence>
      </div>
        <button type="button" className="btn" disabled={busy} onClick={() => save(true)} data-testid="site-live">
          {row?.live ? tt('Save, on the main page', 'Simpan, di laman utama') : tt('Save and show on the main page', 'Simpan dan paparkan di laman utama')}
        </button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={() => save(false)} data-testid="site-draft">
          {row?.live ? tt('Save and take off the main page', 'Simpan dan keluarkan dari laman utama') : tt('Save as a draft', 'Simpan sebagai draf')}
        </button>
        <button type="button" className="btn-ghost" onClick={preview} data-testid="site-preview"><ExternalLink size={16} aria-hidden /> {tt('Preview', 'Pratonton')}</button>
        {row && <button type="button" className="btn-ghost ml-auto text-rose-700" disabled={busy} onClick={reset} data-testid="site-reset">{tt('Back to the page\'s own', 'Kembali kepada asal halaman')}</button>}
      </div>
    </section>
  </First.Provider></Names.Provider>);
}

/* ── fields ──────────────────────────────────────────────────────────────────────────────────────── */

let uid = 0;
const useId = (p: string) => useMemo(() => `${p}-${++uid}`, [p]);

function FieldEdit({ f, value, onChange, sec }: { f: Field; value: unknown; onChange: (v: unknown) => void; sec: string }) {
  const id = useId('sf-' + f.k); const { ms, tt, lab, opt } = useBm(); const names = useContext(Names);
  const label = <label className="label" htmlFor={id}>{lab(f)}</label>;
  const hint = f.hint ? <p className="mt-1 text-xs text-ink-mute">{ms ? f.hintMs ?? f.hint : z(f.hint)}</p> : null;
  const str = typeof value === 'string' ? value : value == null ? '' : String(value);
  switch (f.type) {
    case 'text':
      return <div>{label}<input id={id} className="field" maxLength={f.max} value={str} onChange={e => onChange(e.target.value)} data-field={f.k} list={f.suggest ? id + '-l' : undefined} />{f.suggest && <datalist id={id + '-l'}>{names.map(n => <option key={n} value={n} />)}</datalist>}{f.suggest && str && names.length > 0 && !names.includes(str) && <p className="mt-1 text-xs font-semibold text-amber-800">{tt('No product of the range has this name, so the sheet would not be shown.', 'Tiada produk dalam rangkaian dengan nama ini, jadi helaian ini tidak akan dipaparkan.')}</p>}{hint}</div>;
    case 'textarea':
      return <div>{label}<textarea id={id} className="field" rows={Math.min(8, Math.max(2, Math.ceil(str.length / 90)))} maxLength={f.max} value={str} onChange={e => onChange(e.target.value)} data-field={f.k} />{hint}</div>;
    case 'url':
      return <div>{label}<input id={id} className="field font-mono !text-sm" maxLength={600} value={str} onChange={e => onChange(e.target.value)} placeholder={tt('https://… or #contact', 'https://… atau #contact')} data-field={f.k} />{hint}</div>;
    case 'number':
      return <div className="max-w-[12rem]">{label}<input id={id} type="number" step="any" className="field" min={f.min} max={f.max} value={str} onChange={e => onChange(e.target.value === '' ? undefined : Number(e.target.value))} data-field={f.k} /></div>;
    case 'bool':
      return <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={value === true} onChange={e => onChange(e.target.checked)} data-field={f.k} />{lab(f)}</label>;
    case 'select':
      return <div>{label}<select id={id} className="field" value={str || f.options[0][0]} onChange={e => onChange(e.target.value)} data-field={f.k}>{f.options.map(o => <option key={o[0]} value={o[0]}>{opt(o)}</option>)}</select></div>;
    case 'color':
      return (
        <div>{label}
          <div className="flex items-center gap-2">
            <input type="color" aria-label={lab(f)} className="h-10 w-12 cursor-pointer rounded-lg border border-line bg-white" value={/^#[0-9a-f]{6}$/i.test(str) ? str : '#4898d8'} onChange={e => onChange(e.target.value)} />
            <input id={id} className="field max-w-[8rem] font-mono !text-sm" maxLength={9} value={str} onChange={e => onChange(e.target.value)} data-field={f.k} />
          </div>
        </div>
      );
    case 'tags': {
      const list = Array.isArray(value) ? (value as string[]) : [];
      return (
        <div>{label}
          <textarea id={id} className="field" rows={Math.max(2, list.length + 1)} value={list.join('\n')} onChange={e => onChange(e.target.value.split('\n').slice(0, f.max ?? 12))} data-field={f.k} />
          <p className="mt-1 text-xs text-ink-mute">{ms ? `Satu setiap baris${f.max ? `, sehingga ${f.max}` : ''}.` : z(f.max ? `One per line, up to ${f.max}.` : 'One per line.')}</p>
        </div>
      );
    }
    case 'image': case 'file':
      return <Upload_ id={id} f={f} value={str} onChange={onChange} sec={sec} label={label} />;
    case 'doc':
      return <Doc_ id={id} value={str} onChange={onChange} label={label} hint={hint} />;
    case 'images':
      return <Spin_ f={f} value={Array.isArray(value) ? (value as unknown[]).filter((x): x is string => typeof x === 'string') : []} onChange={onChange} sec={sec} label={label} />;
    case 'list':
      return <ListEdit f={f} value={Array.isArray(value) ? (value as SiteData[]) : []} onChange={onChange} sec={sec} />;
  }
}

function Upload_({ id, f, value, onChange, sec, label }: { id: string; f: Field; value: string; onChange: (v: unknown) => void; sec: string; label: ReactNode }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const { tt, lab } = useBm();
  const pic = f.type === 'image';
  async function upload(file: File) {
    setErr('');
    const okType = pic ? /^image\/(jpeg|png|webp)$/.test(file.type) : file.type === 'application/pdf';
    if (!okType) { setErr(pic ? tt('A JPEG, PNG or WebP picture, please.', 'Sila gunakan gambar JPEG, PNG atau WebP.') : tt('A PDF, please.', 'Sila gunakan PDF.')); return; }
    if (file.size > (pic ? 5 : 15) * 1024 * 1024) { setErr(pic ? tt('Pictures up to 5 MB.', 'Gambar sehingga 5 MB.') : tt('PDFs up to 15 MB.', 'PDF sehingga 15 MB.')); return; }
    setBusy(true);
    const name = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '').slice(-60) || 'file';
    const path = `${sec}/${Date.now().toString(36)}-${name}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    setBusy(false);
    if (error) { setErr(message(error)); return; }
    onChange(supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
  }
  return (
    <div>{label}
      <div className="flex flex-wrap items-center gap-3">
        {pic && value && <ZoomThumb src={abs(value)} alt={lab(f)} className="h-16 w-16 rounded-lg border border-line bg-page" />}
        <input id={id} className="field min-w-0 flex-1 font-mono !text-sm" maxLength={600} value={value} onChange={e => onChange(e.target.value)} placeholder={pic ? tt('products/name.webp or https://…', 'products/name.webp atau https://…') : tt('document.pdf or https://…', 'document.pdf atau https://…')} data-field={f.k} />
        <label className={`btn-ghost cursor-pointer ${busy ? 'pointer-events-none opacity-50' : ''}`}>
          <Upload size={16} aria-hidden /> {busy ? tt('Uploading…', 'Memuat naik…') : pic ? tt('Upload a picture', 'Muat naik gambar') : tt('Upload a PDF', 'Muat naik PDF')}
          <input type="file" className="sr-only" accept={pic ? 'image/jpeg,image/png,image/webp' : 'application/pdf'} onChange={e => { const x = e.target.files?.[0]; e.target.value = ''; if (x) void upload(x); }} />
        </label>
      </div>
      {pic && <p className="mt-1 text-xs text-ink-mute">{tt('Everything uploaded here is public: never a patient\'s photograph.', 'Semua yang dimuat naik di sini adalah awam: jangan sekali-kali gambar pesakit.')}</p>}
      {err && <p className="mt-1 text-sm text-rose-700" role="alert">{err}</p>}
    </div>
  );
}

/* A laboratory's report: a PDF in the private bucket, under a name that says nothing. Only who may edit the main page opens it. */
function Doc_({ id, value, onChange, label, hint }: { id: string; value: string; onChange: (v: unknown) => void; label: ReactNode; hint: ReactNode }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const { tt } = useBm();
  async function upload(file: File) {
    setErr(''); if (file.type !== 'application/pdf') { setErr(tt('A PDF, please.', 'Sila gunakan PDF.')); return; } if (file.size > 25 * 1024 * 1024) { setErr(tt('PDFs up to 25 MB.', 'PDF sehingga 25 MB.')); return; }
    setBusy(true); const name = `${crypto.randomUUID()}.pdf`; const { error } = await supabase.storage.from(LAB).upload(name, file, { contentType: 'application/pdf', upsert: false }); setBusy(false);
    if (error) setErr(message(error)); else onChange(name);
  }
  async function open() {
    const w = window.open('', '_blank'); if (w) w.opener = null; const { data, error } = await supabase.storage.from(LAB).createSignedUrl(value, 300);
    if (error || !data?.signedUrl) { w?.close(); setErr(error ? message(error) : tt('The report could not be opened.', 'Laporan tidak dapat dibuka.')); return; } if (w) w.location.href = data.signedUrl; else location.assign(data.signedUrl);
  }
  return (
    <div data-field="doc">{label}
      <div className="flex flex-wrap items-center gap-2">
        {value && <button type="button" className="btn-ghost" onClick={() => void open()} data-testid="doc-open"><FileText size={16} aria-hidden /> {tt('Open the report', 'Buka laporan')}</button>}
        <label className={`btn-ghost cursor-pointer ${busy ? 'pointer-events-none opacity-50' : ''}`}><Upload size={16} aria-hidden /> {busy ? tt('Uploading…', 'Memuat naik…') : value ? tt('Replace it', 'Gantikan') : tt('Upload the test report', 'Muat naik laporan ujian')}
          <input id={id} type="file" className="sr-only" accept="application/pdf" onChange={e => { const x = e.target.files?.[0]; e.target.value = ''; if (x) void upload(x); }} data-testid="doc-file" /></label>
        {value && !busy && <button type="button" className="btn-ghost text-rose-700" onClick={() => { if (confirm(tt('Take this report off the study? The file is deleted when you save.', 'Keluarkan laporan ini daripada kajian? Fail dipadam apabila anda menyimpan.'))) onChange(''); }}><Trash2 size={16} aria-hidden /> {tt('Remove', 'Buang')}</button>}
        {!value && !busy && <span className="text-sm text-ink-mute">{tt('No report yet', 'Belum ada laporan')}</span>}
      </div>{hint}{err && <p className="mt-1 text-sm text-rose-700" role="alert">{err}</p>}
    </div>);
}

/* The frames of a turntable: many pictures chosen at once, kept in the order of their file names. */
function Spin_({ f, value, onChange, sec, label }: { f: Extract<Field, { type: 'images' }>; value: string[]; onChange: (v: unknown) => void; sec: string; label: ReactNode }) {
  const [busy, setBusy] = useState(''); const [err, setErr] = useState(''); const [at, setAt] = useState(0); const { ms, tt } = useBm();
  const min = f.min ?? 2, max = f.max ?? 72;
  async function upload(files: File[]) {
    setErr('');
    const list = files.slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
    if (list.length < min || list.length > max) { setErr(ms ? `Sila pilih antara ${min} dan ${max} gambar untuk satu pusingan penuh: ${list.length} dipilih.` : z(`Between ${min} and ${max} pictures for one full turn, please: ${list.length} chosen.`)); return; }
    if (list.some(x => !/^image\/(jpeg|png|webp)$/.test(x.type))) { setErr(tt('JPEG, PNG or WebP pictures only, please.', 'Gambar JPEG, PNG atau WebP sahaja.')); return; }
    if (list.some(x => x.size > 2 * 1024 * 1024)) { setErr(tt('Each picture up to 2 MB, please: a turn is many pictures, so keep them light (about 1200 pixels tall is plenty).', 'Setiap gambar sehingga 2 MB: satu pusingan ada banyak gambar, jadi pastikan ia ringan (tinggi kira-kira 1200 piksel sudah cukup).')); return; }
    const stamp = Date.now().toString(36); const out: string[] = [];
    for (let i = 0; i < list.length; i++) {
      setBusy(ms ? `Memuat naik ${i + 1} daripada ${list.length}…` : z(`Uploading ${i + 1} of ${list.length}…`));
      const ext = list[i].type === 'image/png' ? 'png' : list[i].type === 'image/webp' ? 'webp' : 'jpg';
      const path = `${sec}/spin-${stamp}/${String(i + 1).padStart(3, '0')}.${ext}`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, list[i], { contentType: list[i].type, upsert: false });
      if (error) { setBusy(''); setErr(`${message(error)} ${tt('Nothing was changed: please try again.', 'Tiada apa-apa diubah: sila cuba lagi.')}`); return; }
      out.push(supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
    }
    setBusy(''); setAt(0); onChange(out);
  }
  const n = value.length; const shown = n ? value[Math.min(at, n - 1)] : '';
  return (
    <div data-field={f.k}>{label}
      <div className="flex flex-wrap items-center gap-3">
        {n > 0 && <img src={abs(shown)} alt="" className="h-20 w-20 rounded-lg border border-line bg-page object-contain" />}
        {n > 1 && <input type="range" min={0} max={n - 1} value={Math.min(at, n - 1)} onChange={e => setAt(Number(e.target.value))} className="w-40" aria-label={tt('Turn the pack to check the order', 'Pusing pek untuk menyemak urutan')} />}
        <span className="text-sm text-ink-soft" data-spin-count>{n ? (ms ? `${n} gambar` : z(`${n} pictures`)) : tt('No turntable photos yet', 'Belum ada foto meja putar')}</span>
        <label className={`btn-ghost cursor-pointer ${busy ? 'pointer-events-none opacity-50' : ''}`}>
          <Upload size={16} aria-hidden /> {busy || (n ? tt('Replace them all', 'Ganti semuanya') : tt('Upload the photos', 'Muat naik foto'))}
          <input type="file" multiple className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={e => { const x = Array.from(e.target.files ?? []); e.target.value = ''; if (x.length) void upload(x); }} />
        </label>
        {n > 0 && !busy && <button type="button" className="btn-ghost text-rose-700" onClick={() => { if (confirm(tt('Take the turntable photos off this product?', 'Buang foto meja putar daripada produk ini?'))) onChange([]); }}>{tt('Remove', 'Buang')}</button>}
      </div>
      {f.hint && <p className="mt-1 text-xs text-ink-mute">{ms ? f.hintMs ?? f.hint : z(f.hint)}</p>}
      <p className="mt-1 text-xs text-ink-mute">{tt('Slide to check the pack turns smoothly and the right way. Everything uploaded here is public.', 'Luncurkan untuk menyemak pek berpusing dengan lancar dan ke arah yang betul. Semua yang dimuat naik di sini adalah awam.')}</p>
      {err && <p className="mt-1 text-sm text-rose-700" role="alert">{err}</p>}
    </div>
  );
}

function ListEdit({ f, value, onChange, sec }: { f: Extract<Field, { type: 'list' }>; value: SiteData[]; onChange: (v: unknown) => void; sec: string }) {
  const first = useContext(First); const [open, setOpen] = useState<number | null>(() => { const i = first && f.k === 'sheets' ? value.findIndex(r => r.name === first) : -1; return i < 0 ? null : i; }); const { ms, tt, lab, opt } = useBm();
  /* the form opens under the whole list, far below the card that was pressed: brought into view, with the keyboard, each time one is opened (not
     when the one that is open only moves up or down) */
  const at = useRef<HTMLDivElement>(null); const show_ = useRef(open !== null);
  useEffect(() => { if (open === null || !show_.current) return; show_.current = false; at.current?.scrollIntoView({ block: 'start' }); at.current?.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true }); }, [open]);
  const toggle = (i: number) => { show_.current = open !== i; setOpen(open === i ? null : i); };
  /* cards or a table, remembered for every list */
  const [view, setViewState] = useState<'cards' | 'table'>(() => { try { return localStorage.getItem('fx.site.view') === 'table' ? 'table' : 'cards'; } catch { return 'cards'; } });
  const setView = (v: 'cards' | 'table') => { setViewState(v); try { localStorage.setItem('fx.site.view', v); } catch { /* ignore */ } };
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= value.length) return; const n = value.slice(); [n[i], n[j]] = [n[j], n[i]]; onChange(n); setOpen(o => (o === i ? j : o === j ? i : o)); };
  const remove = (i: number) => { const row = value[i]; const name = String(row?.[f.title] || tt('this one', 'yang ini')); const pdfs = docsOf(row).length; if (!confirm(tt(`Remove "${name}"?`, `Buang "${name}"?`) + (pdfs ? ` ${tt(`Its laboratory reports (PDF) are deleted for good when you save: ${pdfs}.`, `Laporan makmalnya (PDF) dipadam selama-lamanya apabila anda menyimpan: ${pdfs}.`)}` : ''))) return; onChange(value.filter((_, k) => k !== i)); setOpen(null); };
  const add = () => {
    const blank: SiteData = {};
    for (const g of f.item) blank[g.k] = g.type === 'tags' || g.type === 'images' ? [] : g.type === 'bool' ? false : g.type === 'select' ? g.options[0][0] : '';
    onChange([...value, blank]); show_.current = true; setOpen(value.length);
  };
  const full = f.max != null && value.length >= f.max;
  const picKey = f.item.find(g => g.type === 'image')?.k;
  // the two short fields worth seeing at a glance, after the title
  const glance = f.item.filter(g => g.k !== f.title && (g.type === 'text' || g.type === 'select' || g.type === 'color')).slice(0, 2);
  const show = (g: Field, v: unknown) => { if (g.type !== 'select') return String(v ?? ''); const o = g.options.find(x => x[0] === v); return o ? opt(o) : ''; };
  const title = (row: SiteData) => String(row[f.title] || tt('(untitled)', '(tiada tajuk)'));
  const tools = (i: number) => (
    <div className="flex items-center gap-0.5">
      <button type="button" className={`rounded-lg p-1.5 hover:bg-page ${value[i].off === true ? 'text-amber-700' : ''}`} aria-pressed={value[i].off === true} data-hide
        aria-label={value[i].off === true ? tt(`Show ${title(value[i])} on the page`, `Tunjukkan ${title(value[i])} di halaman`) : tt(`Hide ${title(value[i])} from the page`, `Sembunyikan ${title(value[i])} dari halaman`)} title={value[i].off === true ? tt('Hidden from the page: press to show', 'Disembunyikan dari halaman: tekan untuk tunjukkan') : tt('Hide from the page', 'Sembunyikan dari halaman')}
        onClick={() => onChange(value.map((r, k) => (k === i ? { ...r, off: r.off !== true } : r)))}>{value[i].off === true ? <EyeOff size={16} /> : <Eye size={16} />}</button>
      <button type="button" className="rounded-lg p-1.5 hover:bg-page disabled:opacity-30" aria-label={tt('Move up', 'Naik')} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
      <button type="button" className="rounded-lg p-1.5 hover:bg-page disabled:opacity-30" aria-label={tt('Move down', 'Turun')} disabled={i === value.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
      <button type="button" className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50" aria-label={tt(`Remove ${title(value[i])}`, `Buang ${title(value[i])}`)} onClick={() => remove(i)}><Trash2 size={16} /></button>
    </div>
  );
  const pic = (row: SiteData, size: string) => picKey && row[picKey]
    ? <ZoomThumb src={abs(String(row[picKey]))} alt={title(row)} className={`${size} rounded-lg border border-line bg-page`} />
    : picKey ? <span className={`${size} shrink-0 rounded-lg border border-dashed border-line bg-page`} aria-hidden /> : null;
  /* a list of a name and a figure: a line each, typed where it stands */
  if (f.item.length <= 2 && f.item.every(g => g.type === 'text' || g.type === 'number')) return (
    <fieldset className="grid gap-2" data-list={f.k}><legend className="label">{lab(f)} <span className="font-normal text-ink-mute">({value.length})</span></legend>
      {value.map((row, i) => <div key={i} data-row={i} className="grid grid-cols-[minmax(0,1fr)_minmax(5rem,9rem)_auto] items-center gap-2">
        {[...f.item].sort((a, b) => Number(b.k === f.title) - Number(a.k === f.title)).map(g => <input key={g.k} className="field !py-2" aria-label={`${lab(g)}, ${i + 1}`} placeholder={lab(g)} type={g.type === 'number' ? 'number' : 'text'} step={g.type === 'number' ? 'any' : undefined} maxLength={g.type === 'text' ? g.max : undefined} data-field={g.k} value={String(row[g.k] ?? '')}
          onChange={e => onChange(value.map((r, k) => (k === i ? { ...r, [g.k]: g.type === 'number' ? (e.target.value === '' ? undefined : Number(e.target.value)) : e.target.value } : r)))} />)}
        <button type="button" className="grid h-11 w-11 place-items-center rounded-lg text-rose-700 hover:bg-rose-50" aria-label={tt(`Remove ${title(row)}`, `Buang ${title(row)}`)} onClick={() => onChange(value.filter((_, k) => k !== i))}><Trash2 size={16} /></button></div>)}
      <div><button type="button" className="btn-ghost !py-1.5 text-sm" disabled={full} onClick={add} data-testid={`add-${f.k}`}><Plus size={16} aria-hidden /> {tt('Add', 'Tambah')}</button></div></fieldset>);
  return (
    <fieldset className="grid gap-2" data-list={f.k} data-view={view}>
      <legend className="label flex w-full items-center justify-between gap-2">
        <span>{lab(f)} <span className="font-normal text-ink-mute">({value.length}){value.some(r => r.off === true) ? `, ${value.filter(r => r.off === true).length} ${tt('hidden', 'disembunyikan')}` : ''}</span></span>
      </legend>
      <div className="-mt-1 flex justify-end">
        <div className="inline-flex rounded-xl border border-line bg-white p-0.5" role="group" aria-label={ms ? `Tunjukkan ${lab(f).toLowerCase()} sebagai` : z(`Show ${curLang() === 'zh' ? lab(f) : f.label.toLowerCase()} as`)}>
          {([['cards', LayoutGrid, 'Cards'], ['table', Rows3, 'Table']] as const).map(([v, Icon, label]) => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} data-view-btn={v}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${view === v ? 'bg-brand-soft text-brand-deep' : 'text-ink-soft hover:text-ink'}`}><Icon size={14} aria-hidden />{label === 'Cards' ? tt('Cards', 'Kad') : tt('Table', 'Jadual')}</button>
          ))}
        </div>
      </div>
      {value.length === 0 && <p className="text-sm text-ink-mute">{tt('None yet.', 'Belum ada.')}</p>}
      {value.length > 0 && view === 'cards' && (
        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {value.map((row, i) => (
            <li key={i} data-row={i} data-off={row.off === true ? '' : undefined} className={`flex min-w-0 flex-col gap-2 rounded-xl border p-2.5 ${row.off === true ? 'opacity-55' : ''} ${open === i ? 'border-brand bg-brand-soft/30' : 'border-line bg-white'}`}>
              <div className="flex min-w-0 items-start gap-2.5">
                {pic(row, 'h-16 w-16')}
                <button type="button" data-title className="min-w-0 flex-1 rounded-lg text-left hover:text-brand-deep" aria-expanded={open === i} onClick={() => toggle(i)}>
                  <span className="block text-xs text-ink-mute">{i + 1}</span>
                  <span data-name className="line-clamp-2 break-words text-sm font-semibold">{title(row)}</span>
                  {glance.map(g => row[g.k] ? <span key={g.k} className="block truncate text-xs text-ink-soft">{show(g, row[g.k])}</span> : null)}
                </button>
              </div>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-1">
                <button type="button" className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-deep hover:bg-page" onClick={() => toggle(i)}><Pencil size={13} aria-hidden />{open === i ? tt('Close', 'Tutup') : tt('Edit', 'Sunting')}</button>
                {tools(i)}
              </div>
            </li>
          ))}
        </ol>
      )}
      {value.length > 0 && view === 'table' && (
        <div className="relative overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[32.5rem] text-left text-sm">
            <thead className="border-b border-line bg-page/60 text-xs uppercase tracking-wide text-ink-soft"><tr>
              <th className="w-10 px-2 py-2">#</th>{picKey && <th className="px-2 py-2">{tt('Picture', 'Gambar')}</th>}<th className="px-2 py-2">{(() => { const g = f.item.find(x => x.k === f.title); return g ? lab(g).split(' (')[0] : tt('Title', 'Tajuk'); })()}</th>
              {glance.map(g => <th key={g.k} className="px-2 py-2">{lab(g).split(' (')[0]}</th>)}<th className="px-2 py-2"><span className="sr-only">{tt('Actions', 'Tindakan')}</span></th>
            </tr></thead>
            <tbody>{value.map((row, i) => (
              <tr key={i} data-row={i} data-off={row.off === true ? '' : undefined} className={`border-b border-line/70 last:border-0 ${row.off === true ? 'opacity-55' : ''} ${open === i ? 'bg-brand-soft/30' : ''}`}>
                <td className="px-2 py-1.5 text-ink-mute">{i + 1}</td>
                {picKey && <td className="px-2 py-1.5">{pic(row, 'h-11 w-11')}</td>}
                <td className="max-w-[16.25rem] px-2 py-1.5"><button type="button" data-title className="line-clamp-2 text-left font-semibold hover:text-brand-deep" aria-expanded={open === i} onClick={() => toggle(i)}>{title(row)}</button></td>
                {glance.map(g => <td key={g.k} className="max-w-[12.5rem] truncate px-2 py-1.5 text-ink-soft">{show(g, row[g.k]) || '-'}</td>)}
                <td className="px-2 py-1.5"><div className="flex justify-end">{tools(i)}</div></td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {open != null && value[open] && (
        <div ref={at} className="grid scroll-mt-20 gap-3 rounded-xl border border-brand bg-white p-3" data-editing={open}>
          <div className="flex items-center justify-between gap-2"><h3 tabIndex={-1} className="min-w-0 truncate text-sm font-semibold outline-none">{tt('Editing', 'Menyunting')} {open + 1}. {title(value[open])}</h3>
            <button type="button" className="btn-ghost !px-3 !py-1 text-sm" onClick={() => setOpen(null)}>{tt('Done', 'Selesai')}</button></div>
          {f.item.map(g => <FieldEdit key={g.k} f={g} value={value[open][g.k]} sec={sec} onChange={v => onChange(value.map((r, k) => (k === open ? { ...r, [g.k]: v } : r)))} />)}
        </div>
      )}
      <div><button type="button" className="btn-ghost" disabled={full} onClick={add} data-testid={`add-${f.k}`}><Plus size={16} aria-hidden /> {tt('Add', 'Tambah')} {full ? (ms ? `(sehingga ${f.max})` : z(`(up to ${f.max})`)) : ''}</button></div>
    </fieldset>
  );
}
