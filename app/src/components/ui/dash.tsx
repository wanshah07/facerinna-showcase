import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp } from 'lucide-react';

/* The pieces a dashboard is made of: a joined strip of figures, a column chart, a ranking, underlined tabs, a panel.
   One look for the study team's dashboard (admin/StudyDashboard.tsx) and the doctor's (components/ClinicToDo.tsx).
   The two colours of a chart hold in light and dark and for colour-blind readers; a figure is never told by colour alone. */
export const C1 = '#2F7DBB', C2 = '#C8662B';

export interface Kpi { key: string; label: string; value: string; note?: ReactNode; /** against the month before: which way is good */ delta?: { n: number; good: 'up' | 'down'; says: string }; tone?: 'red' | 'amber'; /** where the figure leads */ to?: string }
/** The figures in one strip, parted by fine lines: they wrap into rows on a narrow screen and every row stays full. */
export function KpiStrip({ items, testid }: { items: Kpi[]; testid?: string }) {
  return (
    <dl className={`grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line [&>*:last-child:nth-child(odd)]:col-span-full sm:[&>*:last-child:nth-child(odd)]:col-span-1 ${items.length % 4 ? 'sm:grid-cols-5' : items.length === 8 ? 'sm:grid-cols-4 2xl:grid-cols-8' : 'sm:grid-cols-4'}`} data-testid={testid}>
      {items.map(k => { const good = k.delta && k.delta.n !== 0 ? (k.delta.n > 0) === (k.delta.good === 'up') : null; return (
        <div key={k.key} className={`min-w-0 bg-white px-3 py-2.5 ${k.to ? 'relative transition hover:bg-brand-soft/50' : ''}`} data-kpi={k.key}><dt className="text-xs font-semibold text-ink-soft">{k.to ? <Link to={k.to} className="after:absolute after:inset-0">{k.label}</Link> : k.label}</dt>
          <dd className={`mt-0.5 text-2xl font-bold leading-tight tabular-nums ${k.tone === 'red' ? 'text-rose-700' : k.tone === 'amber' ? 'text-amber-800' : 'text-ink'}`} data-value>{k.value}</dd>
          {k.delta && <dd className={`flex items-center gap-1 text-xs font-semibold ${good === null ? 'text-ink-mute' : good ? 'text-emerald-700' : 'text-rose-700'}`}>{k.delta.n > 0 ? <ArrowUp className="h-3 w-3" aria-hidden /> : k.delta.n < 0 ? <ArrowDown className="h-3 w-3" aria-hidden /> : null}{k.delta.says}</dd>}
          {k.note && <dd className="text-xs text-ink-mute">{k.note}</dd>}</div>); })}
    </dl>);
}

export function Panel({ title, side, children, testid, foot }: { title: ReactNode; side?: ReactNode; children: ReactNode; testid?: string; foot?: ReactNode }) {
  return <section className="flex h-full min-w-0 flex-col rounded-xl border border-line bg-white" data-testid={testid}><header className="flex min-h-[2.75rem] flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-3 py-2"><h3 className="text-sm font-semibold">{title}</h3>{side}</header><div className="min-w-0 flex-1 p-3">{children}</div>{foot && <p className="border-t border-line px-3 py-2 text-xs text-ink-mute">{foot}</p>}</section>;
}
export const Legend = ({ of }: { of: [string, string][] }) => <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-soft">{of.map(([c, l]) => <span key={l} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: c }} aria-hidden />{l}</span>)}</span>;

export function Tabs<T extends string>({ value, of, onChange, label }: { value: T; of: readonly (readonly [T, string, number?])[]; onChange: (v: T) => void; label: string }) {
  return <div role="group" aria-label={label} className="flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]">{of.map(([k, l, n]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} data-dash-tab={k}
    className={`-mb-px min-h-[2.75rem] shrink-0 whitespace-nowrap border-b-2 px-3 text-sm font-semibold ${value === k ? 'border-brand-deep text-brand-deep' : 'border-transparent text-ink-soft hover:text-ink'}`}>{l}{n ? <span className="ml-1.5 rounded-full bg-brand-soft px-1.5 py-0.5 text-xs tabular-nums">{n}</span> : null}</button>)}</div>;
}
/** Buttons that narrow a list, each with how many it leaves; on a phone they scroll sideways. `n` undefined: not known yet. */
export function Chips<T extends string>({ value, of, onChange, label, testid }: { value: T; of: readonly { key: T; label: string; n?: number; tone?: 'red' | 'amber' }[]; onChange: (v: T) => void; label: string; testid?: string }) {
  return <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="group" aria-label={label} data-testid={testid}>{of.map(({ key, label: l, n, tone }) => { const on = value === key; return (
    <button key={key} type="button" aria-pressed={on} onClick={() => onChange(key)} data-show={key} className={`inline-flex min-h-[2.75rem] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold transition ${on ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white text-ink-soft hover:border-brand hover:text-ink'}`}>{l}
      {n !== undefined && <span className={`rounded-full px-1.5 text-xs tabular-nums ${on ? 'bg-white/20' : n && tone === 'red' ? 'bg-rose-100 text-rose-700' : n && tone === 'amber' ? 'bg-amber-100 text-amber-800' : 'bg-page text-ink-soft'}`} data-n>{n}</span>}</button>); })}</div>;
}

export function Pick({ label, value, onChange, of }: { label: string; value: string; onChange: (v: string) => void; of: readonly (readonly [string, string])[] }) {
  return <label className="block min-w-0"><span className="mb-0.5 block truncate text-xs font-semibold text-ink-soft">{label}</span><select className="field !px-2 !py-1.5 text-sm" value={value} onChange={e => onChange(e.target.value)} data-pick={label}>{of.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>;
}

/** A row of names with a bar each, longest first, as far as the longest. What does not fit is reached by scrolling the panel. */
export function Ranking({ rows, empty, unit = '', onPick }: { rows: { key: string; name: string; n: number; note?: string; color?: string }[]; empty: string; unit?: string; onPick?: (key: string) => void }) {
  const top = Math.max(1, ...rows.map(r => Math.abs(r.n))); if (!rows.length) return <p className="text-sm text-ink-mute">{empty}</p>;
  return <ol className="grid gap-2 text-sm">{rows.map(r => { const body = <><span className="flex items-baseline justify-between gap-2"><span className="min-w-0 break-words">{r.name}</span><b className="shrink-0 tabular-nums">{r.n > 0 && unit === '%' ? '+' : ''}{unit === '%' ? r.n.toFixed(1) : r.n}{unit}</b></span>
    <span className="mt-1 block h-2 rounded-full bg-page"><span className="block h-2 rounded-full" style={{ width: `${Math.max(r.n ? 2 : 0, Math.abs(r.n) / top * 100)}%`, background: r.color ?? C1 }} /></span>{r.note && <span className="mt-0.5 block text-xs text-ink-mute">{r.note}</span>}</>;
    return <li key={r.key} data-rank={r.key}>{onPick ? <button type="button" className="block w-full text-left" onClick={() => onPick(r.key)}>{body}</button> : body}</li>; })}</ol>;
}

export interface Col { key: string; label: string; values: number[] }
/** Columns by month, one or two side by side, on one axis. Pointing at a month, or moving to it with the keyboard, says its
    figures; pressing it can choose it. The same figures stand in a table for whoever cannot see the picture. */
export function Columns({ cols, names, colors = [C1, C2], picked, onPick, caption }: { cols: Col[]; names: string[]; colors?: string[]; picked?: string; onPick?: (key: string) => void; caption: string }) {
  const box = useRef<HTMLDivElement>(null); const [W, setW] = useState(640); const [on, setOn] = useState<number | null>(null);
  useEffect(() => { const e = box.current; if (!e) return; const ro = new ResizeObserver(() => { if (e.clientWidth) setW(e.clientWidth); }); ro.observe(e); return () => ro.disconnect(); }, []);
  const H = 220, L = 34, T = 18, B = 24, n = names.length; const max = Math.max(1, ...cols.flatMap(c => c.values)); const raw = max / 4, p = 10 ** Math.floor(Math.log10(raw)), step = Math.max(1, [1, 2, 5, 10].map(k => k * p).find(k => k >= raw) ?? 1), hi = Math.ceil(max / step) * step; const y = (v: number) => T + (H - T - B) * (1 - v / hi), band = (W - L) / Math.max(1, cols.length), w = Math.min(26, (band - 8 - (n - 1) * 2) / n); const every = Math.max(1, Math.ceil(46 / band));
  const at = on === null ? null : cols[on];
  return (
    <div ref={box} className="relative w-full" onMouseLeave={() => setOn(null)}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block max-w-full text-ink-soft" role="group" aria-label={caption}>
        {Array.from({ length: Math.round(hi / step) + 1 }, (_, i) => i * step).map(t => <g key={t}><line x1={L} x2={W} y1={y(t)} y2={y(t)} stroke="rgb(var(--line) / 0.45)" /><text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="0.6875rem" fill="currentColor">{t}</text></g>)}
        {cols.map((c, i) => { const x0 = L + band * i + (band - n * w - (n - 1) * 2) / 2; const says = `${c.label}: ${c.values.map((v, j) => `${names[j]} ${v}`).join(', ')}`; return (
          <g key={c.key} role={onPick ? 'button' : 'img'} tabIndex={0} aria-label={says} aria-pressed={onPick ? picked === c.key : undefined} onMouseEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} onClick={() => onPick?.(c.key)} onKeyDown={e => { if (onPick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onPick(c.key); } }} className={onPick ? 'cursor-pointer' : ''} data-col={c.key}>
            <rect x={L + band * i} y={T - 8} width={band} height={H - T - B + 8} fill={picked === c.key ? 'rgb(var(--brand-soft))' : on === i ? 'rgb(var(--page))' : 'transparent'} rx={6} />
            {c.values.map((v, j) => { const h = y(0) - y(v), r = Math.min(4, h, w / 2), x = x0 + j * (w + 2); return v > 0 && <g key={j}><path d={`M${x} ${y(0)}V${y(v) + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${y(0)}Z`} fill={colors[j]} />{w >= 14 && <text x={x + w / 2} y={y(v) - 4} textAnchor="middle" fontSize="0.6875rem" fontWeight={600} fill="rgb(var(--ink))">{v}</text>}</g>; })}
            {i % every === 0 && <text x={L + band * (i + 0.5)} y={H - 7} textAnchor="middle" fontSize="0.6875rem" fill="currentColor">{c.label}</text>}
          </g>); })}
      </svg>
      {at && on !== null && <div className="pointer-events-none absolute z-10 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs shadow-card" style={{ top: 0, left: Math.min(Math.max(0, L + band * (on + 0.5) - 70), Math.max(0, W - 150)) }} data-testid="chart-tip"><b className="block">{at.label}</b>{at.values.map((v, j) => <span key={j} className="flex items-center gap-1.5 whitespace-nowrap"><span className="h-2 w-2 rounded-[2px]" style={{ background: colors[j] }} aria-hidden />{names[j]} <b className="ml-auto tabular-nums">{v}</b></span>)}</div>}
      <div className="sr-only"><table><caption>{caption}</caption><thead><tr><th scope="col" />{names.map(x => <th key={x} scope="col">{x}</th>)}</tr></thead><tbody>{cols.map(c => <tr key={c.key}><th scope="row">{c.label}</th>{c.values.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody></table></div>
    </div>);
}

/** How far something has come: a thin bar with its figures beside it. */
export const Progress = ({ name, done, of, note }: { name: string; done: number; of: number; note?: string }) => <div className="text-sm" data-progress={name}><div className="flex items-baseline justify-between gap-2"><span className="min-w-0 break-words">{name}</span><span className="shrink-0 tabular-nums"><b>{done}</b><span className="text-ink-mute"> / {of}</span>{of > 0 && <span className="ml-1.5 text-xs text-ink-mute">{Math.round(done / of * 100)}%</span>}</span></div><div className="mt-1 h-2 rounded-full bg-page"><div className="h-2 rounded-full" style={{ width: `${of ? done / of * 100 : 0}%`, background: C1 }} /></div>{note && <p className="mt-0.5 text-xs text-ink-mute">{note}</p>}</div>;
