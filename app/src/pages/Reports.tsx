import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, FileText, FlaskConical, Lock, Package, Search } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useLang } from '../lib/i18n';
import { VAULT_CHANGED, vaultOpen, vaultPost } from '../lib/vault';
import { buildView, itemHas, parseList, reportHas, type VItem, type VReport, type VSeries, type VaultRaw, type VaultView } from '../lib/reportsView';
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
/* The two benchmark pages are plain pages of the site, beside the portal. They are not under the retired reports
   address, so they open as they always have; the way to them is shown only to someone who may read the reports. */
const SITE = new URL('../', location.origin + location.pathname).href;
type Tab = 'products' | 'compare' | 'glossary' | 'benchmark';

type State = 'asking' | 'open' | 'noaccess' | 'old' | 'down';
let kept: { uid: string; view: VaultView } | null = null;
if (typeof window !== 'undefined') window.addEventListener(VAULT_CHANGED, () => { kept = null; });

async function read(uid: string, fresh: boolean): Promise<{ state: State; view?: VaultView }> {
  const v = await vaultOpen(uid, fresh);
  if (v.state !== 'open') return { state: v.state };
  try {
    const j = await vaultPost<{ ok?: boolean; reason?: string } & VaultRaw>({ action: 'data', token: v.token });
    if (j.ok !== true) return !fresh && j.reason === 'unknown' ? read(uid, true) : { state: 'down' };
    return { state: 'open', view: buildView(j) };
  } catch { return { state: 'down' }; }
}

export default function Reports() {
  const { isStaff, isAdmin, profile } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms';
  const tt = (en: string, my: string) => (ms ? my : en);
  const allowed = isStaff || profile?.vault === true;
  const uid = profile?.id ?? '';
  const held = allowed && kept && kept.uid === uid ? kept.view : null;
  const [state, setState] = useState<State>(!allowed ? 'noaccess' : held ? 'open' : 'asking');
  const [view, setView] = useState<VaultView | null>(held);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!allowed) { kept = null; setView(null); setState('noaccess'); return; }
    if (round === 0 && kept && kept.uid === uid) { setView(kept.view); setState('open'); return; }
    let live = true; setState('asking');
    void read(uid, round > 0).then(r => { if (!live) return; if (r.view) { kept = { uid, view: r.view }; setView(r.view); } else { kept = null; setView(null); } setState(r.state); });
    return () => { live = false; };
  }, [allowed, round, uid]);

  const title = tt('Test reports and claims', 'Laporan ujian dan tuntutan');
  return (
    <Page title={title} wide
      aside={isAdmin && state === 'open' ? <Link className="btn-ghost" to="/reports/edit" data-testid="reports-edit-link">{tt('Add, edit or remove reports', 'Tambah, ubah atau buang laporan')}</Link> : undefined}>
      {state === 'asking' && <Spinner label={tt('Opening the reports', 'Membuka laporan')} />}
      {state === 'open' && view && <Viewer view={view} ms={ms} />}
      {state === 'noaccess' && <div data-testid="reports-locked"><Note tone="warn">{tt(
        'The test reports are open to FACERINNA staff, and to anyone else only when an admin allows it. Please ask a FACERINNA admin to give you access.',
        'Laporan ujian dibuka untuk staf FACERINNA, dan untuk orang lain hanya dengan kebenaran admin. Sila minta admin FACERINNA memberi anda akses.')}</Note></div>}
      {state === 'old' && <Note tone="warn">The reports script does not know the portal yet. Paste tools/vault-access.gs over it and deploy a new version.</Note>}
      {state === 'down' && <div><Note tone="error">{tt('The reports could not be opened just now. Please try again.', 'Laporan tidak dapat dibuka sekarang. Sila cuba lagi.')}</Note>
        <button type="button" className="btn-ghost mt-3" onClick={() => setRound(x => x + 1)}>{tt('Try again', 'Cuba lagi')}</button></div>}
    </Page>
  );
}

function Viewer({ view, ms }: { view: VaultView; ms: boolean }) {
  const tt = (en: string, my: string) => (ms ? my : en);
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(''); const [series, setSeries] = useState(''); const [lab, setLab] = useState(''); const [tab, setTab] = useState<Tab>('products');
  const tabs: [Tab, string][] = [['products', tt('Products', 'Produk')], ['compare', tt('Compare', 'Banding')], ['glossary', tt('Glossary', 'Glosari')], ['benchmark', tt('Benchmark', 'Penanda aras')]];
  const picked = sp.get('p') || ''; const item = picked ? view.items.find(x => x.key === picked) ?? null : null;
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
        <Detail item={item} series={ser(item.series)} siblings={view.items.filter(x => item.series && x.series === item.series)} onPick={pick} ms={ms} />
      ) : (<>
        {picked && <Note tone="warn">{tt('That product is no longer in the reports.', 'Produk itu tiada lagi dalam laporan.')}</Note>}
        <div className="-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0" role="group" aria-label={tt('Parts of the reports', 'Bahagian laporan')} data-testid="reports-tabs">
          {tabs.map(([k, label]) => <button key={k} type="button" aria-pressed={tab === k} data-reports-tab={k} onClick={() => setTab(k)}
            className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-semibold ${tab === k ? 'border-brand-deep text-brand-deep' : 'border-transparent text-ink-soft hover:text-brand-deep'}`}>{label}</button>)}
        </div>
        {tab === 'compare' && <Suspense fallback={<Spinner />}><Compare view={view} ms={ms} onPick={pick} /></Suspense>}
        {tab === 'glossary' && <Suspense fallback={<Spinner />}><Glossary ms={ms} /></Suspense>}
        {tab === 'benchmark' && <Benchmark ms={ms} />}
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
                  <Shot item={it} className="aspect-square w-full" />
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

/** The way to the two benchmark pages: the same figures set beside what other brands publish. */
function Benchmark({ ms }: { ms: boolean }) {
  const tt = (en: string, my: string) => (ms ? my : en);
  const cards = [
    { id: 'anon', href: `${SITE}facerinna-benchmark-anon/`, tone: 'border-emerald-200 bg-emerald-50 text-emerald-800', badge: tt('Shareable: no brand named', 'Boleh dikongsi: tiada jenama dinamakan'), name: tt('Anonymised benchmark', 'Penanda aras tanpa nama jenama') },
    { id: 'named', href: `${SITE}facerinna-efficacy-benchmark/`, tone: 'border-rose-200 bg-rose-50 text-rose-800', badge: tt('Healthcare professionals only: brands named', 'Untuk profesional kesihatan sahaja: jenama dinamakan'), name: tt('Named benchmark', 'Penanda aras dengan nama jenama') },
  ];
  return (
    <section className="grid gap-4" data-testid="reports-benchmark">
      <div>
        <h2 className="font-display text-lg font-semibold text-ink">{tt('Competitor benchmark', 'Penanda aras pesaing')}</h2>
        <p className="text-sm text-ink-soft">{tt('The instrument figures from these reports, set beside what other brands publish, every bar with its source. Two copies of the same page: choose by who will receive it. Each opens in a new tab.',
          'Angka instrumen daripada laporan ini, diletakkan di sisi apa yang diterbitkan oleh jenama lain, setiap bar dengan sumbernya. Dua salinan halaman yang sama: pilih mengikut siapa penerimanya. Setiap satu dibuka dalam tab baharu.')}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {cards.map(c => <a key={c.id} href={c.href} target="_blank" rel="noopener" data-benchmark={c.id}
          className="card group flex flex-col gap-3 p-5 no-underline transition hover:-translate-y-0.5 hover:border-brand hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-deep motion-reduce:transition-none motion-reduce:hover:translate-y-0">
          <span className="flex items-start justify-between gap-3">
            <span className={`inline-flex min-w-0 rounded-full border px-3 py-1 text-xs font-semibold ${c.tone}`}>{c.badge}</span>
            <ArrowUpRight className="h-5 w-5 shrink-0 text-brand-deep" aria-hidden />
          </span>
          <span className="break-words font-display text-lg font-semibold text-ink">{c.name}</span>
        </a>)}
      </div>
    </section>
  );
}

function Chip({ on, onClick, name, children }: { on: boolean; onClick: () => void; name: string; children: ReactNode }) {
  return <button type="button" aria-pressed={on} data-series={name} onClick={onClick}
    className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold sm:shrink ${on ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white text-ink-soft hover:bg-page'}`}>{children}</button>;
}

/** The pack shot the reports script names for this product; a plain tile when there is none or it will not load. */
function Shot({ item, className }: { item: VItem; className: string }) {
  const [bad, setBad] = useState(false);
  return (
    <span className={`flex items-center justify-center bg-page ${className}`}>
      {item.img && !bad
        ? <img src={item.img} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBad(true)} className="h-full w-full object-contain" />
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

function ReportCard({ r, ms, of }: { r: VReport; ms: boolean; of?: ReactNode }) {
  const tt = (en: string, my: string) => (ms ? my : en);
  const claims = r.claimsInstrument || r.claimsPanel || r.claimsOther;
  return (
    <article className="card grid gap-3 p-4 sm:p-5" data-report={r.reportNo || String(r.no)}>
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
      {claims && <div className="grid gap-3 rounded-xl border border-line bg-page/50 p-3 md:grid-cols-3" data-testid="report-claims">
        <Lines label={tt('Claims: instrument results', 'Tuntutan: keputusan instrumen')} text={r.claimsInstrument} />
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
  const tt = (en: string, my: string) => (ms ? my : en);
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
  const tt = (en: string, my: string) => (ms ? my : en);
  return (
    <div className="grid gap-4" data-testid="reports-product" data-product={item.code || item.name}>
      <div><button type="button" className="btn-ghost" onClick={() => onPick('')} data-testid="reports-back"><ArrowLeft className="h-4 w-4" aria-hidden />{tt('All products', 'Semua produk')}</button></div>
      <div className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
        <Shot item={item} className="h-36 w-36 shrink-0 self-center overflow-hidden rounded-xl sm:h-40 sm:w-40" />
        <div className="min-w-0">
          {item.series && <div className="eyebrow mb-1 break-words">{item.series}</div>}
          <h2 className="break-words font-display text-xl font-semibold text-ink sm:text-2xl">{item.name}</h2>
          <dl className="mt-2 grid gap-1 text-sm text-ink-soft">
            {item.code && <div><dt className="inline font-semibold">{tt('SKU code', 'Kod SKU')}: </dt><dd className="inline">{item.code}</dd></div>}
            {item.aliases && <div><dt className="inline font-semibold">{tt('Also known as', 'Juga dikenali sebagai')}: </dt><dd className="inline break-words">{item.aliases}</dd></div>}
            {item.variants.length > 0 && <div><dt className="inline font-semibold">{tt('Same SKU code', 'Kod SKU yang sama')}: </dt><dd className="inline break-words">{item.variants.join('; ')}</dd></div>}
            <div><dt className="inline font-semibold">{tt('Test reports', 'Laporan ujian')}: </dt><dd className="inline">{item.reports.length}</dd></div>
          </dl>
        </div>
      </div>
      {item.reports.length === 0
        ? <Empty>{tt('No test report is recorded for this product yet.', 'Belum ada laporan ujian direkodkan untuk produk ini.')}</Empty>
        : item.reports.map(r => <ReportCard key={r.no} r={r} ms={ms} />)}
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
