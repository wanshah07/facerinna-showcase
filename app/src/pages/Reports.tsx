import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FileText, FlaskConical, Lock, Package, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z } from '../lib/i18n';
import { keptRows, readRows, type VaultRows } from '../lib/vault';
import { buildView, firstPercent, itemByName, itemHas, parseList, reportHas, takingPart, type VItem, type VReport, type VSeries, type VaultView } from '../lib/reportsView';
import { Empty, Note, Page, Spinner } from '../components/ui';

/* The test reports and claims, read inside the portal. FACERINNA staff and admins may always open them; anyone
   else only when an admin has allowed it for them under Members. The portal's word is checked by the reports
   script itself (it asks the portal with this person's own sign-in), so nothing here decides access: this page
   asks the script for a session, then for the rows, and draws what it is given.

   Neither the rows nor any workbook is in the portal's build. The rows are held in this tab's memory only, for
   the person they were read for, and are read again after an admin changes one. */

/* the comparison chart and the glossary are fetched only when one of them is opened */
const Compare = lazy(() => import('./ReportsExtras').then(m => ({ default: m.Compare })));
const Glossary = lazy(() => import('./ReportsExtras').then(m => ({ default: m.Glossary })));
/* The two benchmark pages are for FACERINNA staff and admins only: not for a member an admin has let into the
   reports, and not for a doctor. The tab is not drawn for anyone else, so its code is never fetched and the
   stored pages are never asked for; the database refuses them in any case (fx_private_pages). */
const Benchmark = lazy(() => import('./ReportsBenchmark').then(m => ({ default: m.Benchmark })));
type Tab = 'products' | 'compare' | 'glossary' | 'benchmark';

type State = 'asking' | 'open' | 'noaccess' | 'old' | 'down';
export default function Reports() {
  const { isStaff, isAdmin, profile } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms';
  const tt = (en: string, my: string) => (ms ? my : z(en));
  const allowed = isStaff || profile?.vault === true;
  const uid = profile?.id ?? '';
  const [state, setState] = useState<State>(() => (!allowed ? 'noaccess' : keptRows(uid) ? 'open' : 'asking'));
  const [raw, setRaw] = useState<VaultRows | null>(() => (allowed ? keptRows(uid)?.raw ?? null : null));
  const view = useMemo(() => (raw ? buildView(raw) : null), [raw]);
  const [round, setRound] = useState(0); const [again, setAgain] = useState(false);
  useEffect(() => {
    if (!allowed) { setRaw(null); setState('noaccess'); return; }
    const had = keptRows(uid); if (had) { setRaw(had.raw); setState('open'); if (!had.old && round === 0) return; } else setState('asking');
    /* what this tab has is on the screen already; the script is asked behind it, and only a refusal takes it away */
    let live = true; setAgain(Boolean(had));
    void readRows(uid, round > 0).then(r => { if (!live) return; setAgain(false); if (r.state === 'open') { setRaw(r.raw); setState('open'); } else if (!had || r.state === 'noaccess') { setRaw(null); setState(r.state); } });
    return () => { live = false; };
  }, [allowed, round, uid]);

  const title = tt('Test reports and claims', 'Laporan ujian dan tuntutan');
  return (
    <Page title={title} wide
      aside={isAdmin && state === 'open' ? <Link className="btn-ghost" to="/reports/edit" data-testid="reports-edit-link">{tt('Add, edit or remove reports', 'Tambah, ubah atau buang laporan')}</Link> : undefined}>
      {state === 'asking' && <Spinner label={tt('Opening the reports', 'Membuka laporan')} />}
      {state === 'open' && view && <Viewer view={view} ms={ms} staff={isStaff} />}
      {state === 'open' && <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-mute" role="status" data-testid="reports-fresh">{again ? tt('Checking for changes', 'Menyemak perubahan') : <button type="button" className="inline-flex min-h-[2.75rem] items-center gap-2 font-semibold text-brand-deep underline-offset-2 hover:underline" onClick={() => setRound(x => x + 1)}><RefreshCw className="h-4 w-4" aria-hidden />{tt('Read the workbook again', 'Baca buku kerja semula')}</button>}</p>}
      {state === 'noaccess' && <div data-testid="reports-locked"><Note tone="warn">{tt(
        'The test reports are open to FACERINNA staff, and to anyone else only when an admin allows it. Please ask a FACERINNA admin to give you access.',
        'Laporan ujian dibuka untuk staf FACERINNA, dan untuk orang lain hanya dengan kebenaran admin. Sila minta admin FACERINNA memberi anda akses.')}</Note></div>}
      {state === 'old' && <Note tone="warn">{tt('The reports script does not know the portal yet. Paste tools/vault-access.gs over it and deploy a new version.', 'Skrip laporan belum mengenali portal. Tampal tools/vault-access.gs ke atasnya dan deploy versi baharu.')}</Note>}
      {state === 'down' && <div><Note tone="error">{tt('The reports could not be opened just now. Please try again.', 'Laporan tidak dapat dibuka sekarang. Sila cuba lagi.')}</Note>
        <button type="button" className="btn-ghost mt-3" onClick={() => setRound(x => x + 1)}>{tt('Try again', 'Cuba lagi')}</button></div>}
    </Page>
  );
}

function Viewer({ view, ms, staff }: { view: VaultView; ms: boolean; staff: boolean }) {
  const tt = (en: string, my: string) => (ms ? my : z(en));
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(''); const [series, setSeries] = useState(''); const [lab, setLab] = useState(''); const [chosen, setTab] = useState<Tab>('products');
  const tabs: [Tab, string][] = [['products', tt('Products', 'Produk')], ['compare', tt('Compare', 'Banding')], ['glossary', tt('Glossary', 'Glosari')], ...(staff ? [['benchmark', tt('Benchmark', 'Penanda aras')] as [Tab, string]] : [])];
  const tab: Tab = chosen === 'benchmark' && !staff ? 'products' : chosen;
  const picked = sp.get('p') || ''; const asked = sp.get('name') || ''; /* from the product's sheet on the main page, which knows it by name only */
  const item = picked ? view.items.find(x => x.key === picked) ?? null : asked ? itemByName(view, asked) : null;
  const pick = (key: string) => { setSp(key ? { p: key } : {}); window.scrollTo({ top: 0 }); };
  const needle = q.trim().toLowerCase();
  const shown = useMemo(() => view.items.filter(it => (!series || it.series === series) && (!lab || it.reports.some(r => r.lab === lab)) && itemHas(it, needle)), [view, series, lab, needle]);
  const hits = useMemo(() => !needle ? [] : shown.flatMap(it => it.reports.filter(r => (!lab || r.lab === lab) && reportHas(r, needle)).map(r => ({ it, r }))), [shown, needle, lab]);
  const ser = (name: string) => view.series.find(x => x.series === name) ?? null;
  const count = (name: string) => view.items.filter(x => x.series === name).length;

  return (
    <div className="grid gap-4" data-testid="reports-open">
      <p className="flex items-start gap-2 rounded-xl border border-line bg-white/80 px-3 py-2 text-sm text-ink-soft" data-testid="reports-confidential">
        <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>{tt('Confidential: for your own use. Do not share or publish.', 'Sulit: untuk kegunaan anda sahaja. Jangan kongsi atau siarkan.')}</span>
      </p>

      {item ? (
        <Detail key={item.key} item={item} series={ser(item.series)} siblings={view.items.filter(x => item.series && x.series === item.series)} onPick={pick} ms={ms} />
      ) : (<>
        {(picked || asked) && <Note tone="warn">{tt('That product is no longer in the reports.', 'Produk itu tiada lagi dalam laporan.')}</Note>}
        <div className="-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0" role="group" aria-label={tt('Parts of the reports', 'Bahagian laporan')} data-testid="reports-tabs">
          {tabs.map(([k, label]) => <button key={k} type="button" aria-pressed={tab === k} data-reports-tab={k} onClick={() => setTab(k)}
            className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-semibold ${tab === k ? 'border-brand-deep text-brand-deep' : 'border-transparent text-ink-soft hover:text-brand-deep'}`}>{label}</button>)}
        </div>
        {tab === 'compare' && <Suspense fallback={<Spinner />}><Compare view={view} ms={ms} onPick={pick} /></Suspense>}
        {tab === 'glossary' && <Suspense fallback={<Spinner />}><Glossary ms={ms} /></Suspense>}
        {tab === 'benchmark' && staff && <Suspense fallback={<Spinner />}><Benchmark ms={ms} /></Suspense>}
        {tab === 'products' && <>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" aria-hidden />
            <input className="field !py-2 !pl-9" type="search" data-testid="reports-search" value={q} onChange={e => setQ(e.target.value)}
              placeholder={tt('Search a product, report number, laboratory or claim', 'Cari produk, nombor laporan, makmal atau tuntutan')} aria-label={tt('Search the reports', 'Cari dalam laporan')} />
          </div>
          {view.labs.length > 1 && <select className="field !w-auto max-w-full !py-2" value={lab} onChange={e => setLab(e.target.value)} aria-label={tt('Laboratory', 'Makmal')} data-testid="reports-lab">
            <option value="">{tt('All laboratories', 'Semua makmal')}</option>{view.labs.map(l => <option key={l} value={l}>{l}</option>)}</select>}
        </div>
        {view.seriesNames.length > 0 && <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" role="group" aria-label={tt('Series', 'Siri')}>
          <Chip on={!series} onClick={() => setSeries('')} name="">{tt('All', 'Semua')} ({view.items.length})</Chip>
          {view.seriesNames.map(name => <Chip key={name} on={series === name} onClick={() => setSeries(series === name ? '' : name)} name={name}>{name} ({count(name)})</Chip>)}
        </div>}
        {series && ser(series) && <SeriesBlock series={ser(series)!} ms={ms} />}

        <p className="text-sm text-ink-mute" data-testid="reports-count">{tt(
          `${shown.length} of ${view.items.length} products, ${view.reportCount} reports in all`,
          `${shown.length} daripada ${view.items.length} produk, ${view.reportCount} laporan kesemuanya`)}</p>
        {shown.length === 0 ? <Empty>{tt('Nothing matches.', 'Tiada yang sepadan.')}</Empty> : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
            {shown.map(it => (
              <li key={it.key} className="min-w-0">
                <button type="button" onClick={() => pick(it.key)} data-sku={it.code || it.name}
                  className="card flex h-full w-full flex-col overflow-hidden text-left transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-deep">
                  <Shot item={it} className="aspect-square w-full border-b border-line" />
                  <span className="flex flex-1 flex-col gap-1 p-3">
                    <span className="break-words text-sm font-semibold leading-snug text-ink">{it.name}</span>
                    {it.code && <span className="text-xs text-ink-mute">{it.code}</span>}
                    {it.series && <span className="break-words text-xs text-ink-soft">{it.series}</span>}
                    <span className="mt-auto pt-1 text-xs font-semibold text-brand-deep">{it.reports.length === 0 ? tt('No report yet', 'Belum ada laporan') : tt(`${it.reports.length} report${it.reports.length === 1 ? '' : 's'}`, `${it.reports.length} laporan`)}</span>
                  </span>
                </button>
              </li>))}
          </ul>)}
        {hits.length > 0 && <section className="grid gap-3" data-testid="reports-hits">
          <h2 className="font-display text-lg font-semibold text-ink">{tt(`Reports that match (${hits.length})`, `Laporan yang sepadan (${hits.length})`)}</h2>
          {hits.map(({ it, r }) => <ReportCard key={`${it.key}-${r.no}`} r={r} ms={ms} of={<button type="button" className="font-semibold text-brand-deep hover:underline" onClick={() => pick(it.key)}>{it.name}</button>} />)}
        </section>}
        </>}
      </>)}
    </div>
  );
}

function Chip({ on, onClick, name, children }: { on: boolean; onClick: () => void; name: string; children: ReactNode }) {
  return <button type="button" aria-pressed={on} data-series={name} onClick={onClick}
    className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold sm:shrink ${on ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white text-ink-soft hover:bg-page'}`}>{children}</button>;
}

/** The pack shot the reports script names for this product; a plain tile when there is none or it will not load. */
function Shot({ item, className }: { item: Pick<VItem, 'img'>; className: string }) {
  const [bad, setBad] = useState(false);
  return (
    <span className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-white ${className}`} data-shot>
      {item.img && !bad
        ? <img src={item.img} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBad(true)} className="absolute inset-0 h-full w-full object-contain p-3" />
        : <Package className="h-8 w-8 text-ink-mute" aria-hidden />}
    </span>
  );
}

function Lines({ label, text }: { label: string; text: string }) {
  const items = parseList(text); if (!items.length) return null;
  return (
    <div className="min-w-0">
      <h4 className="label !mb-1">{label}</h4>
      {items.length === 1 ? <p className="whitespace-pre-line break-words text-sm text-ink">{items[0]}</p>
        : <ol className="grid list-decimal gap-1 pl-5 text-sm text-ink">{items.map((x, i) => <li key={i} className="whitespace-pre-line break-words">{x}</li>)}</ol>}
    </div>
  );
}

/** The instrument's results: every line in full, with a bar for its first figure so the large ones stand out. */
function Results({ label, text, note }: { label: string; text: string; note: string }) {
  const items = parseList(text); if (!items.length) return null;
  return (
    <div className="min-w-0" data-testid="report-results">
      <h4 className="label !mb-1">{label}</h4>
      <ol className="grid gap-2 text-sm text-ink sm:grid-cols-2 sm:gap-x-6">{items.map((x, i) => { const v = firstPercent(x); return (
        <li key={i} className="min-w-0"><span className="whitespace-pre-line break-words">{i + 1}. {x}</span>
          {v !== null && <span aria-hidden data-bar={v} className="mt-1 block h-1.5 overflow-hidden rounded-full bg-brand-soft"><span className="block h-full rounded-full bg-brand-deep" style={{ width: `${Math.min(100, v)}%` }} /></span>}</li>); })}</ol>
      <p className="mt-2 text-xs text-ink-mute">{note}</p>
    </div>
  );
}

/** Every test of a product in one table: what, where, when and who. Pressing a row goes to its card. */
function Summary({ reports, ms }: { reports: VReport[]; ms: boolean }) {
  const tt = (en: string, my: string) => (ms ? my : z(en)); const go = (no: number) => document.getElementById(`report-${no}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const th = 'px-3 py-2 text-left font-semibold';
  return (
    <section className="card p-4 sm:p-5" data-testid="reports-summary">
      <h3 className="mb-2 font-display text-lg font-semibold text-ink">{tt('Summary of the tests', 'Ringkasan ujian')}</h3>
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" tabIndex={0} role="group" aria-label={tt('Summary of the tests', 'Ringkasan ujian')}>
        <table className="w-full min-w-[46rem] text-sm">
          <thead><tr className="border-b border-line text-xs uppercase tracking-wide text-ink-soft"><th className={th}>{tt('Report', 'Laporan')}</th><th className={th}>{tt('What was tested', 'Apa yang diuji')}</th><th className={th}>{tt('Laboratory', 'Makmal')}</th><th className={th}>{tt('Date', 'Tarikh')}</th><th className={th}>{tt('People in the test', 'Peserta ujian')}</th></tr></thead>
          <tbody>{reports.map(r => { const what = parseList(r.param); return (
            <tr key={r.no} className="border-b border-line align-top last:border-0">
              <td className="px-3 py-2"><button type="button" className="break-words text-left font-semibold text-brand-deep hover:underline" onClick={() => go(r.no)}>{r.reportNo || r.no}</button></td>
              <td className="px-3 py-2 text-ink">{what.slice(0, 3).join('; ')}{what.length > 3 ? ` +${what.length - 3}` : ''}</td><td className="px-3 py-2 text-ink-soft">{r.lab}</td><td className="px-3 py-2 text-ink-soft">{r.date}</td><td className="px-3 py-2 text-ink-soft">{takingPart(r.subject)}</td>
            </tr>); })}</tbody>
        </table>
      </div>
    </section>
  );
}

function ReportCard({ r, ms, of }: { r: VReport; ms: boolean; of?: ReactNode }) {
  const tt = (en: string, my: string) => (ms ? my : z(en));
  const claims = r.claimsInstrument || r.claimsPanel || r.claimsOther;
  return (
    <article id={`report-${r.no}`} className="card grid scroll-mt-24 gap-3 p-4 sm:p-5" data-report={r.reportNo || String(r.no)}>
      <header className="flex items-start gap-3">
        <FileText className="mt-0.5 h-5 w-5 shrink-0 text-brand-deep" aria-hidden />
        <div className="min-w-0">
          {of && <div className="text-sm">{of}</div>}
          <h3 className="break-words font-semibold text-ink">{r.reportNo || tt('(no report number)', '(tiada nombor laporan)')}</h3>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-soft">
            {r.lab && <span className="inline-flex items-center gap-1"><FlaskConical className="h-3.5 w-3.5" aria-hidden />{r.lab}</span>}
            {r.date && <span>{r.date}</span>}
          </p>
        </div>
      </header>
      {(r.subject || r.param) && <div className="grid gap-3 md:grid-cols-2">
        <Lines label={tt('Test subject', 'Subjek ujian')} text={r.subject} />
        <Lines label={tt('Parameters tested', 'Parameter diuji')} text={r.param} />
      </div>}
      {claims && <div className="grid gap-3 rounded-xl border border-line bg-page/50 p-3 md:grid-cols-2" data-testid="report-claims">
        {r.claimsInstrument && <div className="min-w-0 md:col-span-2"><Results label={tt('Claims: instrument results', 'Tuntutan: keputusan instrumen')} text={r.claimsInstrument} note={tt('The longer the bar, the larger the first figure of that line.', 'Semakin panjang bar, semakin besar angka pertama pada baris itu.')} /></div>}
        <Lines label={tt('Claims: panel results', 'Tuntutan: keputusan panel')} text={r.claimsPanel} />
        <Lines label={tt('Claims: other', 'Tuntutan: lain-lain')} text={r.claimsOther} />
      </div>}
      {(r.genericClaims || r.disclaimer) && <div className="grid gap-3 md:grid-cols-2">
        <Lines label={tt('Generic claims', 'Tuntutan umum')} text={r.genericClaims} />
        <Lines label={tt('Disclaimer', 'Penafian')} text={r.disclaimer} />
      </div>}
    </article>
  );
}

function SeriesBlock({ series, ms, children }: { series: VSeries; ms: boolean; children?: ReactNode }) {
  const tt = (en: string, my: string) => (ms ? my : z(en));
  return (
    <section className="card grid gap-3 p-4 sm:p-5" data-testid="series-claims" data-series-of={series.series}>
      <div><div className="eyebrow mb-1">{tt('Series', 'Siri')}</div><h3 className="break-words font-display text-lg font-semibold text-ink">{series.series}</h3></div>
      {!series.genericClaims && !series.disclaimer && <p className="text-sm text-ink-mute">{tt('No generic claims are written for this series yet.', 'Belum ada tuntutan umum ditulis untuk siri ini.')}</p>}
      {(series.genericClaims || series.disclaimer) && <div className="grid gap-3 md:grid-cols-2">
        <Lines label={tt('Generic claims for the series', 'Tuntutan umum untuk siri')} text={series.genericClaims} />
        <Lines label={tt('Disclaimer', 'Penafian')} text={series.disclaimer} />
      </div>}
      {children}
    </section>
  );
}

function Detail({ item, series, siblings, onPick, ms }: { item: VItem; series: VSeries | null; siblings: VItem[]; onPick: (key: string) => void; ms: boolean }) {
  const tt = (en: string, my: string) => (ms ? my : z(en)); const [shade, setShade] = useState(-1); const now = item.shades[shade] as VItem['shades'][number] | undefined;
  return (
    <div className="grid gap-4" data-testid="reports-product" data-product={item.code || item.name}>
      <div><button type="button" className="btn-ghost" onClick={() => onPick('')} data-testid="reports-back"><ArrowLeft className="h-4 w-4" aria-hidden />{tt('All products', 'Semua produk')}</button></div>
      <div className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
        <Shot key={now?.img ?? item.img} item={now ?? item} className="h-36 w-36 shrink-0 self-center overflow-hidden rounded-xl sm:h-40 sm:w-40" />
        <div className="min-w-0">
          {item.series && <div className="eyebrow mb-1 break-words">{item.series}</div>}
          <h2 className="break-words font-display text-xl font-semibold text-ink sm:text-2xl">{item.name}</h2>
          <dl className="mt-2 grid gap-1 text-sm text-ink-soft">
            {item.code && <div><dt className="inline font-semibold">{tt('SKU code', 'Kod SKU')}: </dt><dd className="inline">{item.code}</dd></div>}
            {item.aliases && <div><dt className="inline font-semibold">{tt('Also known as', 'Juga dikenali sebagai')}: </dt><dd className="inline break-words">{item.aliases}</dd></div>}
            {item.variants.length > 0 && <div><dt className="inline font-semibold">{tt('Same SKU code', 'Kod SKU yang sama')}: </dt><dd className="inline break-words">{item.variants.join('; ')}</dd></div>}
            <div><dt className="inline font-semibold">{tt('Test reports', 'Laporan ujian')}: </dt><dd className="inline">{item.reports.length}</dd></div>
          </dl>
          {item.shades.length > 1 && <div className="mt-3" role="group" aria-label={tt('Shades', 'Tona')} data-testid="reports-shades">
            <div className="label !mb-1">{tt('Shades', 'Tona')}</div>
            <div className="flex flex-wrap gap-2">{item.shades.map((x, i) => <button key={x.name + i} type="button" aria-pressed={shade === i} onClick={() => setShade(shade === i ? -1 : i)}
              className={`flex w-24 flex-col items-center gap-1 rounded-xl border p-1.5 text-xs font-semibold ${shade === i ? 'border-brand-deep bg-brand-soft text-brand-deep' : 'border-line bg-white text-ink-soft hover:bg-page'}`}>
              <Shot item={x} className="h-20 w-full rounded-lg" />{x.name}</button>)}</div>
          </div>}
        </div>
      </div>
      {item.reports.length === 0
        ? <Empty>{tt('No test report is recorded for this product yet.', 'Belum ada laporan ujian direkodkan untuk produk ini.')}</Empty>
        : <>{item.reports.length > 1 && <Summary reports={item.reports} ms={ms} />}{item.reports.map(r => <ReportCard key={r.no} r={r} ms={ms} />)}</>}
      {series && <SeriesBlock series={series} ms={ms}>
        {siblings.length > 1 && <div>
          <h4 className="label !mb-1">{tt('Products in this series', 'Produk dalam siri ini')}</h4>
          <ul className="flex flex-wrap gap-2">{siblings.map(x => <li key={x.key}>{x.key === item.key
            ? <span className="inline-block rounded-full bg-brand-deep px-3 py-1 text-xs font-semibold text-white">{x.name}</span>
            : <button type="button" className="rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-ink-soft hover:bg-page" onClick={() => onPick(x.key)}>{x.name}</button>}</li>)}</ul>
        </div>}
      </SeriesBlock>}
    </div>
  );
}
