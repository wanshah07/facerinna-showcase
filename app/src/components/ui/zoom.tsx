import { two } from '@/lib/i18n';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, X } from 'lucide-react';

/* A picture, full screen, to look at closely: the wheel or a pinch zooms, a drag moves it, a double click (or
   double tap) switches between whole and 2.5 times, the buttons do the same, and Escape or the backdrop closes. */
export function Zoom({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const [k, setK] = useState(1);
  const [at, setAt] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; k: number } | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const clamp = (v: number) => Math.min(6, Math.max(1, v));
  const zoomTo = (v: number) => { const n = clamp(v); setK(n); if (n === 1) setAt({ x: 0, y: 0 }); };

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === '+' || e.key === '=') setK(v => clamp(v + 0.5));
      if (e.key === '-') zoomTo(k - 0.5);
    };
    addEventListener('keydown', key);
    const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', key); document.body.style.overflow = overflow; prev?.focus?.(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dist = () => { const [a, b] = [...pts.current.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  return createPortal(
    <div className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={alt || two(['Picture', 'Gambar'])} data-testid="zoom">
      <div
        className="absolute inset-0 touch-none select-none overflow-hidden"
        style={{ cursor: k > 1 ? (drag.current ? 'grabbing' : 'grab') : 'zoom-in' }}
        onClick={e => { if (e.target === e.currentTarget && k === 1) onClose(); }}
        onWheel={e => { zoomTo(k * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }}
        onDoubleClick={() => zoomTo(k > 1 ? 1 : 2.5)}
        onPointerDown={e => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pts.current.size === 2) pinch.current = { d: dist(), k };
          else drag.current = { x: e.clientX, y: e.clientY, ox: at.x, oy: at.y };
        }}
        onPointerMove={e => {
          if (!pts.current.has(e.pointerId)) return;
          pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pinch.current && pts.current.size === 2) { zoomTo(pinch.current.k * (dist() / pinch.current.d)); return; }
          const d = drag.current; if (!d || k === 1) return;
          setAt({ x: d.ox + (e.clientX - d.x) / k, y: d.oy + (e.clientY - d.y) / k });
        }}
        onPointerUp={e => { pts.current.delete(e.pointerId); if (pts.current.size < 2) pinch.current = null; if (!pts.current.size) drag.current = null; }}
        onPointerCancel={e => { pts.current.delete(e.pointerId); pinch.current = null; drag.current = null; }}
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          className="pointer-events-none absolute left-1/2 top-1/2 max-h-[88vh] max-w-[92vw] object-contain transition-transform duration-150 ease-out"
          style={{ transform: `translate(-50%, -50%) scale(${k}) translate(${at.x}px, ${at.y}px)` }}
        />
      </div>
      <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-white/95 p-1 shadow-lg">
        <button type="button" className="grid h-10 w-10 place-items-center rounded-full hover:bg-black/5" aria-label={two(['Zoom out', 'Zum keluar'])} onClick={() => zoomTo(k - 0.5)} disabled={k <= 1}><Minus size={18} /></button>
        <span className="w-14 text-center text-sm font-semibold tabular-nums text-slate-800" aria-live="polite">{Math.round(k * 100)}%</span>
        <button type="button" className="grid h-10 w-10 place-items-center rounded-full hover:bg-black/5" aria-label={two(['Zoom in', 'Zum masuk'])} onClick={() => zoomTo(k + 0.5)} disabled={k >= 6}><Plus size={18} /></button>
      </div>
      <button ref={closeBtn} type="button" className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/95 text-slate-800 shadow-lg hover:bg-white" aria-label={two(['Close', 'Tutup'])} onClick={onClose}><X size={20} /></button>
    </div>,
    document.body,
  );
}

/** A small picture that opens full screen when pressed. */
export function ZoomThumb({ src, alt, className = '', children }: { src: string; alt: string; className?: string; children?: ReactNode }) {
  const [on, setOn] = useState(false);
  return (
    <>
      <button type="button" className={`group relative shrink-0 cursor-zoom-in overflow-hidden ${className}`} onClick={() => setOn(true)} aria-label={`${two(['Look closer', 'Lihat lebih dekat'])}: ${alt || two(['picture', 'gambar'])}`} data-zoom>
        {children ?? <img src={src} alt="" className="h-full w-full object-contain transition group-hover:scale-105" />}
      </button>
      {on && <Zoom src={src} alt={alt} onClose={() => setOn(false)} />}
    </>
  );
}
