import { pick, z } from '../lib/i18n';
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Search, TriangleAlert } from 'lucide-react';
import { compareRows, type CompareBy, type VaultView } from '../lib/reportsView';
import { PARAMS, findParams, say, type Param } from '../lib/reportGlossary';
import { Empty } from '../components/ui';

/* The comparison chart and the parameter glossary of the reports page. Its own file so that neither is fetched
   until someone opens one of them. The chart counts the rows the reports script answered; nothing is kept here. */

/** How many test reports stand behind each product, laboratory or series. One measure, one colour: the row's
    label says which is which, every bar carries its number, and the same rows can be read as a table. */
export function Compare({ view, ms, onPick }: { view: VaultView; ms: boolean; onPick: (key: string) => void }) {
  const tt = (en: string, my: string) => (ms ? my : z(en));
  const [by, setBy] = useState<CompareBy>('product'); const [series, setSeries] = useState(''); const [table, setTable] = useState(false);
  const c = useMemo(() => compareRows(view, by, series), [view, by, series]);
  const kinds: [CompareBy, string][] = [['product', tt('By product', 'Mengikut produk')], ['lab', tt('By laboratory', 'Mengikut makmal')], ['series', tt('By series', 'Mengikut siri')]];
  const head = by === 'product' ? tt('Product', 'Produk') : by === 'lab' ? tt('Laboratory', 'Makmal') : tt('Series', 'Siri');
  const reports = (n: number) => tt(`${n} report${n === 1 ? '' : 's'}`, `${n} laporan`);
  const sub = (r: { products: number; series: string }) => (by === 'product' ? r.series : tt(`${r.products} product${r.products === 1 ? '' : 's'}`, `${r.products} produk`));
  const groups = by === 'product' ? tt(c.rows.length === 1 ? 'product' : 'products', 'produk') : by === 'lab' ? tt(c.rows.length === 1 ? 'laboratory' : 'laboratories', 'makmal') : tt('series', 'siri');
  const left = by === 'lab' ? tt(`${c.unplaced} with no laboratory written`, `${c.unplaced} tanpa makmal ditulis`) : by === 'series' ? tt(`${c.unplaced} for products in no series`, `${c.unplaced} bagi produk tanpa siri`) : tt(`${c.unplaced} not counted here`, `${c.unplaced} tidak dikira di sini`);

  return (
    <section className="card grid gap-4 p-4 sm:p-5" data-testid="reports-compare">
      <div>
        <h2 className="font-display text-lg font-semibold text-ink">{tt('Compare the evidence', 'Bandingkan bukti')}</h2>
        <p className="text-sm text-ink-soft">{tt('Test reports behind each product, laboratory and series. Choose a product bar to open its reports.', 'Laporan ujian di sebalik setiap produk, makmal dan siri. Pilih bar produk untuk membuka laporannya.')}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex max-w-full flex-wrap gap-1 rounded-2xl bg-page p-1" role="group" aria-label={tt('What to compare', 'Apa yang dibandingkan')}>
          {kinds.map(([k, label]) => <button key={k} type="button" aria-pressed={by === k} data-compare-by={k} onClick={() => setBy(k)}
            className={`rounded-xl px-3 py-2 text-sm font-semibold ${by === k ? 'bg-white text-brand-deep shadow-card' : 'text-ink-soft hover:text-brand-deep'}`}>{label}</button>)}
        </div>
        {by === 'product' && view.seriesNames.length > 0 && <select className="field !w-auto min-w-0 max-w-full !py-2" value={series} onChange={e => setSeries(e.target.value)} aria-label={tt('Series', 'Siri')} data-testid="compare-series">
          <option value="">{tt('All series', 'Semua siri')}</option>{view.seriesNames.map(x => <option key={x} value={x}>{x}</option>)}</select>}
        <button type="button" className="btn-ghost !py-2 sm:ml-auto" aria-pressed={table} data-testid="compare-table-toggle" onClick={() => setTable(x => !x)}>{table ? tt('Chart', 'Carta') : tt('Table', 'Jadual')}</button>
      </div>

      {c.rows.length === 0 ? <Empty>{tt('No reports match this filter.', 'Tiada laporan sepadan dengan tapisan ini.')}</Empty> : table ? (
        <div className="overflow-x-auto"><table className="w-full text-left text-sm" data-testid="compare-table">
          <thead><tr className="border-b border-line text-xs uppercase tracking-wide text-ink-soft"><th className="px-2 py-2 font-semibold">{head}</th><th className="px-2 py-2 text-right font-semibold">{tt('Reports', 'Laporan')}</th></tr></thead>
          <tbody>{c.rows.map(r => <tr key={r.key} className="border-b border-line"><td className="break-words px-2 py-2 text-ink">{r.name}{sub(r) && <span className="block text-xs text-ink-mute">{sub(r)}</span>}</td><td className="px-2 py-2 text-right font-semibold tabular-nums text-ink">{r.value}</td></tr>)}</tbody>
        </table></div>
      ) : (
        <ul className="grid gap-0.5" data-testid="compare-chart" aria-label={`${tt('Test reports', 'Laporan ujian')}: ${kinds.find(k => k[0] === by)![1]}`}>
          {c.rows.map(r => {
            const inner = (<>
              <span className="min-w-0"><span className="block break-words text-sm text-ink">{r.name}</span>{sub(r) && <span className="block break-words text-xs text-ink-mute">{sub(r)}</span>}</span>
              <span className="flex min-w-0 items-center gap-2">
                <span className="block h-[1.125rem] min-w-0 flex-1 rounded-r bg-page"><span data-bar className="block h-full min-w-[2px] rounded-r bg-brand-deep motion-safe:transition-[width] motion-safe:duration-500" style={{ width: `${c.max ? (r.value / c.max) * 100 : 0}%` }} /></span>
                <span className="w-8 shrink-0 text-right text-sm font-bold tabular-nums text-ink">{r.value}</span>
              </span></>);
            const cls = 'grid w-full grid-cols-1 items-center gap-1 rounded-lg px-1 py-1.5 text-left sm:grid-cols-[minmax(10rem,22rem)_minmax(0,1fr)] sm:gap-3';
            return <li key={r.key} data-compare-row={r.name} data-value={r.value}>{r.itemKey
              ? <button type="button" className={`${cls} hover:bg-page focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-deep`} onClick={() => onPick(r.itemKey)} aria-label={`${r.name}: ${reports(r.value)}`}>{inner}</button>
              : <div className={cls}>{inner}</div>}</li>;
          })}
        </ul>)}

      {c.rows.length > 0 && <p className="text-sm text-ink-mute" data-testid="compare-foot">{pick(
        `${reports(c.total)} across ${c.rows.length} ${groups}, highest ${c.max}`, `${reports(c.total)} merentas ${c.rows.length} ${groups}, tertinggi ${c.max}`, `共 ${c.total} 份报告，涉及 ${c.rows.length} 个${groups}，最多 ${c.max} 份`)}{c.unplaced > 0 ? `; ${left}` : ''}</p>}
      {c.merged.length > 0 && <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="compare-merged">
        {tt('Counted as one laboratory, because the workbook spells it more than one way: ', 'Dikira sebagai satu makmal, kerana buku kerja mengejanya lebih daripada satu cara: ')}{c.merged.map(g => g.join(' / ')).join('; ')}</p>}
    </section>
  );
}

function Direction({ p, ms }: { p: Param; ms: boolean }) {
  if (!p.better) return null;
  const text = p.better === 'lower' ? (ms ? 'Lebih rendah lebih baik' : z('Lower is better')) : p.better === 'higher' ? (ms ? 'Lebih tinggi lebih baik' : z('Higher is better')) : say(p.betterNote, ms);
  return <span className="inline-flex items-center gap-1 rounded-full border border-line bg-page px-3 py-1 text-xs font-semibold text-ink-soft" data-testid="glossary-direction">
    {p.better === 'lower' && <ArrowDown className="h-3.5 w-3.5" aria-hidden />}{p.better === 'higher' && <ArrowUp className="h-3.5 w-3.5" aria-hidden />}{text}</span>;
}

/** Every abbreviation that appears on a laboratory report: what it measures, the usual instrument and the unit. */
export function Glossary({ ms }: { ms: boolean }) {
  const tt = (en: string, my: string) => (ms ? my : z(en));
  const [q, setQ] = useState(''); const [code, setCode] = useState(PARAMS[0].code);
  const list = useMemo(() => findParams(q), [q]);
  const p = list.find(x => x.code === code) ?? list[0] ?? null;
  const box = (k: string, v: string) => <div className="min-w-0 rounded-xl border border-line bg-page/50 p-3"><dt className="label !mb-1">{k}</dt><dd className="break-words text-sm text-ink">{v}</dd></div>;
  return (
    <section className="card grid gap-4 p-4 sm:p-5" data-testid="reports-glossary">
      <div>
        <h2 className="font-display text-lg font-semibold text-ink">{tt('Parameter glossary', 'Glosari parameter')}</h2>
        <p className="text-sm text-ink-soft">{tt('Every abbreviation that appears on a laboratory report: what it measures, the usual instrument and the unit. A general reference, not a result.', 'Setiap singkatan yang muncul pada laporan makmal: apa yang diukur, instrumen yang lazim dan unitnya. Rujukan umum, bukan keputusan ujian.')}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" aria-hidden />
          <input className="field !py-2 !pl-9" type="search" data-testid="glossary-search" value={q} onChange={e => setQ(e.target.value)}
            placeholder={tt('Search by code, name or meaning (TEWL, hydration, sebum)', 'Cari mengikut kod, nama atau maksud (TEWL, penghidratan, sebum)')} aria-label={tt('Search the glossary', 'Cari dalam glosari')} />
        </div>
        <span className="text-sm text-ink-mute" data-testid="glossary-count">{tt(`${list.length} of ${PARAMS.length} parameters`, `${list.length} daripada ${PARAMS.length} parameter`)}</span>
      </div>
      {list.length === 0 ? <Empty>{tt('No parameters match that search.', 'Tiada parameter sepadan dengan carian itu.')}</Empty> : (<>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {list.map(x => <li key={x.code} className="min-w-0"><button type="button" aria-pressed={p?.code === x.code} data-param={x.code} onClick={() => setCode(x.code)}
            className={`flex h-full w-full flex-col gap-0.5 rounded-xl border px-3 py-2 text-left ${p?.code === x.code ? 'border-brand-deep bg-brand-soft/60' : 'border-line bg-white hover:bg-page'}`}>
            <span className="text-sm font-bold text-brand-deep">{x.code}</span><span className="break-words text-xs text-ink-soft">{say(x.plain, ms)}</span></button></li>)}
        </ul>
        {p && <div className="grid gap-3 rounded-2xl border border-line p-4" data-testid="glossary-detail" data-param-open={p.code} aria-live="polite">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="rounded-lg bg-brand-soft px-2.5 py-1 text-sm font-bold text-brand-deep">{p.code}</span>
            <h3 className="min-w-0 flex-1 break-words font-semibold text-ink">{say(p.name, ms)}</h3>
            <Direction p={p} ms={ms} />
          </div>
          <dl className="grid gap-3 md:grid-cols-3">
            {box(tt('What it measures', 'Apa yang diukur'), say(p.measures, ms))}
            {box(tt('Typical instrument', 'Instrumen yang lazim'), say(p.instrument, ms))}
            {box(tt('Unit', 'Unit'), say(p.unit, ms))}
          </dl>
          <div><h4 className="label !mb-1">{tt('In plain language', 'Dalam bahasa mudah')}</h4><p className="break-words text-sm text-ink">{say(p.plain, ms)}</p></div>
          {p.note && <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><span>{say(p.note, ms)}</span></p>}
        </div>}
      </>)}
    </section>
  );
}
