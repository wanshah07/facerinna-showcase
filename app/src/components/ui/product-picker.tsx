import { two, z } from '../../lib/i18n';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Package, X } from 'lucide-react';
import { productImg, type SiteProduct } from '../../lib/studyProducts';

function Pack({ p, size = 'h-10 w-10' }: { p: SiteProduct | undefined; size?: string }) {
  const [bad, setBad] = useState(false);
  return p?.img && !bad
    ? <img src={productImg(p.img)} alt="" loading="lazy" onError={() => setBad(true)} className={`${size} shrink-0 rounded-lg border border-line bg-white object-contain`} />
    : <span className={`${size} grid shrink-0 place-items-center rounded-lg border border-line bg-page text-ink-mute`} aria-hidden><Package className="h-5 w-5" /></span>;
}

/** The chosen products as a row of small packs with their names. `onRemove` puts a remove button on each. */
export function ProductChips({ names, products, onRemove, removeLabel }: { names: string[]; products: SiteProduct[]; onRemove?: (name: string) => void; removeLabel?: string }) {
  if (!names.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" data-testid="product-chips">
      {names.map(n => (
        <li key={n} className="flex max-w-full items-center gap-2 rounded-xl border border-line bg-white py-1 pl-1 pr-2 text-sm font-semibold">
          <Pack p={products.find(p => p.name === n) ?? { name: n, img: '' }} size="h-8 w-8" /><span className="min-w-0 break-words">{n}</span>
          {onRemove && <button type="button" onClick={() => onRemove(n)} aria-label={`${removeLabel ?? two(['Remove', 'Buang'])} ${n}`} className="-mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-rose-50 hover:text-rose-700"><X className="h-4 w-4" /></button>}
        </li>))}
    </ul>
  );
}

/** Choose one or more products from a dropdown list, each shown with its pack picture. A button opens a listbox
    (the WAI-ARIA pattern: arrows move, Space or Enter ticks, Escape closes); the list opens in the page's own flow,
    so on a phone nothing floats off the screen. */
export default function ProductPicker({ products, value, onChange, ms, id, disabled }:
  { products: SiteProduct[]; value: string[]; onChange: (names: string[]) => void; ms: boolean; id?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false); const [at, setAt] = useState(0);
  const uid = useId(); const base = id ?? `pp-${uid}`; const box = useRef<HTMLDivElement>(null); const list = useRef<HTMLUListElement>(null); const btn = useRef<HTMLButtonElement>(null);
  const toggle = (name: string) => onChange(value.includes(name) ? value.filter(x => x !== name) : [...value, name]);
  useEffect(() => {
    if (!open) return;
    list.current?.focus();
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away); return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  useEffect(() => { if (open) document.getElementById(`${base}-o${at}`)?.scrollIntoView({ block: 'nearest' }); }, [open, at, base]);
  function keys(e: KeyboardEvent<HTMLUListElement>) {
    const n = products.length; if (!n) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt(i => Math.min(n - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(i => Math.max(0, i - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setAt(0); }
    else if (e.key === 'End') { e.preventDefault(); setAt(n - 1); }
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(products[at].name); }
    else if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); setOpen(false); btn.current?.focus(); }
  }
  const label = ms ? 'Pilih produk' : z('Choose the product');
  return (
    <div ref={box} className="grid gap-2" data-testid="product-picker">
      <button ref={btn} type="button" id={base} disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${base}-list`}
        onClick={() => { setOpen(o => !o); setAt(Math.max(0, products.findIndex(p => value.includes(p.name)))); }}
        onKeyDown={e => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setOpen(true); } }}
        className="field flex min-h-[3rem] items-center justify-between gap-2 text-left disabled:opacity-60">
        <span className={value.length ? 'font-semibold' : 'text-ink-mute'}>{value.length ? (ms ? `${value.length} produk dipilih` : z(`${value.length} ${value.length === 1 ? 'product' : 'products'} chosen`)) : label}</span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-ink-soft transition ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (<div className="rounded-xl border border-brand bg-white p-1 shadow-card">
        <ul ref={list} id={`${base}-list`} role="listbox" aria-multiselectable="true" aria-label={label} tabIndex={0} onKeyDown={keys}
          aria-activedescendant={products.length ? `${base}-o${at}` : undefined}
          className="scroll-thin max-h-72 overflow-y-auto rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/25">
          {products.length === 0 && <li role="option" aria-selected={false} aria-disabled className="px-3 py-3 text-sm text-ink-soft">{ms ? 'Senarai produk tidak dapat dimuatkan.' : z('The product list could not be loaded.')}</li>}
          {products.map((p, i) => { const on = value.includes(p.name); return (
            <li key={p.name} id={`${base}-o${i}`} role="option" aria-selected={on} data-product={p.name} onClick={() => { setAt(i); toggle(p.name); }}
              className={`flex min-h-[3.25rem] cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-[0.9375rem] ${i === at ? 'bg-brand-soft' : ''} ${on ? 'font-semibold' : ''}`}>
              <Pack p={p} /><span className="min-w-0 flex-1 break-words">{p.name}</span>
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border ${on ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white'}`} aria-hidden>{on && <Check className="h-4 w-4" />}</span>
            </li>); })}
        </ul>
        <button type="button" className="btn mt-1 w-full !py-2" onClick={() => { setOpen(false); btn.current?.focus(); }}>{ms ? 'Selesai' : z('Done')}</button>
      </div>)}
      <ProductChips names={value} products={products} onRemove={disabled ? undefined : toggle} removeLabel={ms ? 'Buang' : z('Remove')} />
    </div>
  );
}
