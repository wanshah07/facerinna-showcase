import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/* A flow on a dotted canvas: step cards on rows, joined by curved connectors, with a label on a branch.
   Adapted from the pasted Flowchart (Beautiful UI, MIT): the same canvas, cards and connectors, placed by
   row and position, without the drag-to-move and the condition menus the portal has no use for.
   On a narrow screen there is no room for two cards on a row: the ones that stand beside the flow (the ways out of it) come
   after its last step, two by two, without a line that would have to cross the cards between.
   A card is a button: pressing it selects the step (the portal lists that step's projects). */

export type FlowTone = 'violet' | 'amber' | 'emerald' | 'sky' | 'rose' | 'neutral';
export type FlowStep = { id: string; row: number; x: number; w?: number; kind?: string; tone?: FlowTone; icon?: ReactNode; title: string; caption?: string };
export type FlowEdge = { from: string; to: string; label?: string };

const TONES: Record<FlowTone, { pill: string; icon: string }> = {
  violet: { pill: 'bg-violet-500/10 text-violet-700', icon: 'bg-violet-500/10 text-violet-600 ring-violet-500/20' },
  amber: { pill: 'bg-amber-500/15 text-amber-800', icon: 'bg-amber-500/10 text-amber-600 ring-amber-500/20' },
  emerald: { pill: 'bg-emerald-500/10 text-emerald-700', icon: 'bg-emerald-500/10 text-emerald-600 ring-emerald-500/20' },
  sky: { pill: 'bg-sky-500/10 text-sky-700', icon: 'bg-sky-500/10 text-sky-600 ring-sky-500/20' },
  rose: { pill: 'bg-rose-500/10 text-rose-700', icon: 'bg-rose-500/10 text-rose-600 ring-rose-500/20' },
  neutral: { pill: 'bg-page text-ink-soft', icon: 'bg-page text-ink ring-line' },
};
const ROW_H = 132, PAD = 24, CARD_H = 62, PILL = 30;

export default function Flowchart({ steps, edges, selected, onSelect, className }: { steps: FlowStep[]; edges: FlowEdge[]; selected?: string | null; onSelect?: (id: string | null) => void; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [cw, setCw] = useState(640);
  useLayoutEffect(() => { const el = ref.current; if (!el) return; const m = () => setCw(el.clientWidth); m(); const ro = new ResizeObserver(m); ro.observe(el); return () => ro.disconnect(); }, []);
  /* the first card of a row is the flow itself; another card on a row it already fills moves below */
  const main = steps.filter((s, i) => steps.findIndex(q => q.row === s.row) === i), aside = steps.filter(s => !main.includes(s));
  const fits = (s: FlowStep) => { const m = main.find(q => q.row === s.row)!, w = (q: FlowStep) => Math.min(q.w ?? 230, cw - 24); return Math.abs(s.x - m.x) * cw >= (w(s) + w(m)) / 2 + 8; };
  const below = aside.some(s => !fits(s)) ? new Map(aside.map((s, i) => [s.id, i])) : null;
  const last = Math.max(0, ...main.map(s => s.row)) + 1, rows = below ? last + Math.ceil(aside.length / 2) : Math.max(0, ...steps.map(s => s.row)) + 1;
  const h = PAD * 2 + rows * ROW_H - (ROW_H - CARD_H - PILL);
  const place = (s: FlowStep) => { const n = below?.get(s.id);
    if (n !== undefined) { const w = (cw - 24) / 2; return { w, cx: n % 2 ? cw - w / 2 - 8 : w / 2 + 8, top: PAD + (last + Math.floor(n / 2)) * ROW_H }; }
    const w = Math.min(s.w ?? 230, cw - 24); return { w, cx: Math.min(Math.max(s.x * cw, w / 2 + 8), cw - w / 2 - 8), top: PAD + s.row * ROW_H }; };
  const by = (id: string) => steps.find(s => s.id === id);
  const geo = (e: FlowEdge) => { const a = by(e.from), b = by(e.to); if (!a || !b || below?.has(a.id) || below?.has(b.id)) return null; const A = place(a), B = place(b);
    const f = { x: A.cx, y: A.top + PILL + CARD_H }, t = { x: B.cx, y: B.top + (b.kind ? PILL : PILL) }; const k = Math.min(Math.max(Math.abs(t.y - f.y) * 0.55, 24), 84);
    return { d: `M ${f.x} ${f.y} C ${f.x} ${f.y + k}, ${t.x} ${t.y - k}, ${t.x} ${t.y}`, mid: { x: (f.x + t.x) / 2, y: (f.y + t.y) / 2 } }; };
  const lit = (e: FlowEdge) => selected === e.from || selected === e.to;
  return (
    <div ref={ref} data-below={below ? aside.length : undefined} className={cn('relative w-full select-none overflow-hidden rounded-2xl bg-page/50 ring-1 ring-line', className)} style={{ height: h }} data-testid="flowchart">
      <div aria-hidden className="pointer-events-none absolute inset-0 text-ink/[0.14]" style={{ backgroundImage: 'radial-gradient(currentColor 1px, transparent 1.25px)', backgroundSize: '22px 22px', backgroundPosition: 'center' }} />
      <svg width={cw} height={h} aria-hidden className="pointer-events-none absolute inset-0">
        {edges.map(e => { const g = geo(e); return g && <path key={e.from + e.to} d={g.d} fill="none" stroke="currentColor" strokeWidth={lit(e) ? 1.6 : 1.25} className={lit(e) ? 'text-brand' : 'text-ink/25'} />; })}
      </svg>
      {edges.map(e => { const g = geo(e); return g && e.label ? <span key={'l' + e.from + e.to} className={cn('pointer-events-none absolute z-[1] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white px-2 py-0.5 text-[0.6875rem] font-medium ring-1', lit(e) ? 'text-ink ring-brand/60' : 'text-ink-mute ring-line')} style={{ left: g.mid.x, top: g.mid.y }}>{e.label}</span> : null; })}
      {steps.map(s => { const { w, cx, top } = place(s); const on = selected === s.id; const tone = TONES[s.tone ?? 'neutral'];
        return (
          <div key={s.id} className="absolute flex -translate-x-1/2 flex-col items-start gap-1.5" style={{ left: cx, top, width: w, zIndex: 2 }}>
            <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-[0.7188rem] font-medium', tone.pill, !s.kind && 'invisible')}>{s.kind ?? '-'}</span>
            <button type="button" aria-pressed={on} data-flow={s.id} onClick={() => onSelect?.(on ? null : s.id)}
              className={cn('w-full rounded-[18px] bg-white text-left outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-brand', on ? 'shadow-md ring-[1.5px] ring-brand' : 'shadow-sm ring-1 ring-line hover:shadow-md')}>
              <span className="flex items-center gap-2.5 p-2.5">
                {s.icon != null && <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold ring-1', tone.icon)}>{s.icon}</span>}
                <span className="min-w-0"><span className="block truncate text-[0.8125rem] font-semibold leading-tight">{s.title}</span>{s.caption && <span className="mt-0.5 block truncate text-[0.75rem] leading-snug text-ink-mute">{s.caption}</span>}</span>
              </span>
            </button>
          </div>); })}
    </div>
  );
}
