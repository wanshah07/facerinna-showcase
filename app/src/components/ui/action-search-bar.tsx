import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Search, CornerDownLeft } from 'lucide-react';

/* The action search bar: one box that finds a page or a record by name and takes you there. From the pasted
   component (its rising list, its icon rows, its foot line), wired to what the caller gives it in place of the
   demo's fixed list: the list is filtered as you type, the arrow keys move through it, Enter opens, Esc closes,
   and Ctrl+K (or ⌘K) puts the cursor in the box from anywhere. */
export interface Action { id: string; label: string; icon?: ReactNode; description?: string; end?: string }

export function ActionSearchBar({ actions, onPick, onOpen, placeholder = 'Search', label = 'Search the portal', foot = ['Ctrl+K to search', 'Esc to close'], className = '' }:
  { actions: Action[]; onPick: (a: Action) => void; onOpen?: () => void; placeholder?: string; label?: string; foot?: [string, string]; className?: string }) {
  const [query, setQuery] = useState(''); const [open, setOpen] = useState(false); const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null); const box = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => { const q = query.toLowerCase().trim();
    return (q ? actions.filter(a => `${a.label} ${a.description ?? ''} ${a.end ?? ''}`.toLowerCase().includes(q)) : actions).slice(0, 9); }, [actions, query]);
  useEffect(() => { setAt(0); }, [query]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current?.focus(); input.current?.select(); } };
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener('keydown', key); addEventListener('pointerdown', away);
    return () => { removeEventListener('keydown', key); removeEventListener('pointerdown', away); };
  }, []);
  const pick = (a?: Action) => { if (!a) return; setOpen(false); setQuery(''); input.current?.blur(); onPick(a); };
  return (
    <div ref={box} className={`relative ${className}`} data-testid="action-search">
      <label className="sr-only" htmlFor="action-search-input">{label}</label>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" aria-hidden />
      <input id="action-search-input" ref={input} type="search" role="combobox" aria-expanded={open} aria-controls="action-search-list" aria-autocomplete="list" autoComplete="off"
        className="h-9 w-full rounded-full border border-line bg-white/80 pl-9 pr-3 text-sm outline-none transition focus:border-brand focus:bg-white" placeholder={placeholder} value={query}
        onChange={e => { setQuery(e.target.value); setOpen(true); }} onFocus={() => { setOpen(true); onOpen?.(); }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setAt(i => Math.min(shown.length - 1, i + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(i => Math.max(0, i - 1)); }
          else if (e.key === 'Enter') { e.preventDefault(); pick(shown[at]); }
          else if (e.key === 'Escape') { setOpen(false); input.current?.blur(); }
        }} />
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}
            className="absolute left-0 right-0 top-full z-50 mt-2 min-w-[18rem] overflow-hidden rounded-2xl border border-line bg-white shadow-xl">
            <ul id="action-search-list" role="listbox" aria-label={label} className="max-h-[60vh] overflow-y-auto p-1">
              {shown.length === 0 && <li className="px-3 py-3 text-sm text-ink-soft">Nothing found.</li>}
              {shown.map((a, i) => (
                <motion.li key={a.id} role="option" aria-selected={i === at} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, delay: i * 0.025 }}
                  onMouseEnter={() => setAt(i)} onClick={() => pick(a)} data-action={a.id}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 ${i === at ? 'bg-brand-soft' : ''}`}>
                  <span className="flex min-w-0 items-center gap-2"><span className="shrink-0 text-ink-soft">{a.icon}</span><span className="truncate text-sm font-semibold">{a.label}</span>
                    {a.description && <span className="hidden truncate text-xs text-ink-mute sm:inline">{a.description}</span>}</span>
                  <span className="flex shrink-0 items-center gap-2 text-xs text-ink-mute">{a.end}{i === at && <CornerDownLeft className="h-3.5 w-3.5" aria-hidden />}</span>
                </motion.li>))}
            </ul>
            <div className="flex items-center justify-between border-t border-line px-3 py-1.5 text-[11px] text-ink-mute"><span>{foot[0]}</span><span>{foot[1]}</span></div>
          </motion.div>)}
      </AnimatePresence>
    </div>
  );
}
