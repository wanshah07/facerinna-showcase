import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, CornerDownLeft, Search, X } from 'lucide-react';

/* One box that finds a page, something to do or a record, and takes you there. From 21st's "Command Palette" (vovalopuh13): the groups,
   the marked letters, the key hints and the way the keys work; without its preview pane, its tilt and its glow, and in the portal's own
   colours. Every word is given by the caller. A result that leads somewhere is a real link, pressed by Enter as by a finger, so a page
   with changes that are not saved asks first, and it can be opened in a new tab. */
export interface Command { id: string; group: string; label: string; /** a second line: where it is, or what kind */ note?: string; icon?: ReactNode; /** also found by these */ words?: string; to?: string; run?: () => void; /** not in the first list, only once something is typed */ typed?: boolean }
export interface CommandWords { title: string; placeholder: string; close: string; none: (q: string) => string; count: (n: number) => string; move: string; open: string }

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** How well it fits: every word typed has to be somewhere in it; the start of the name counts most, then the start of a word. null: no. */
export function fit(c: Pick<Command, 'label' | 'note' | 'words'>, q: string): number | null {
  const typed = plain(q).split(/\s+/).filter(Boolean); if (!typed.length) return 0; const name = plain(c.label), rest = plain(`${c.note ?? ''} ${c.words ?? ''}`); let n = 0;
  for (const w of typed) { const at = name.indexOf(w); if (at === 0) continue; if (at > 0) { n += /\w/.test(name[at - 1]) ? 2 : 1; continue; } const r = rest.indexOf(w); if (r < 0) return null; n += r === 0 || !/\w/.test(rest[r - 1]) ? 4 : 6; }
  return n;
}
function Lit({ text, q }: { text: string; q: string }) {
  const w = plain(q).split(/\s+/).filter(Boolean)[0], at = w ? plain(text).indexOf(w) : -1; if (at < 0 || plain(text).length !== text.length) return <>{text}</>;
  return <>{text.slice(0, at)}<mark className="bg-transparent text-brand-deep underline decoration-2 underline-offset-2">{text.slice(at, at + w.length)}</mark>{text.slice(at + w.length)}</>;
}
const Cap = ({ children }: { children: ReactNode }) => <kbd className="grid h-5 min-w-5 place-items-center rounded border border-line bg-white px-1 font-sans text-[0.6875rem] font-semibold text-ink-soft">{children}</kbd>;

export function CommandPalette({ open, onClose, commands, words, onPicked, onType, lost }: { open: boolean; onClose: () => void; commands: Command[]; words: CommandWords; onPicked?: (c: Command) => void; /** what is typed, for a caller that looks some of it up */ onType?: (q: string) => void; /** something that could not be looked through is said */ lost?: string }) {
  const [q, setQ] = useState(''); const [at, setAt] = useState(0); const id = useId(); const list = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) { setQ(''); setAt(0); } }, [open]);
  const found = useMemo(() => { const typed = q.trim();
    const hits = commands.flatMap((c, i) => { if (!typed && c.typed) return []; const n = fit(c, typed); return n === null ? [] : [{ c, n, i }]; }); /* what is listed among the last used is not said twice */
    const seen = new Set<string>(), once = (l: Command[]) => l.filter(c => { const k = (c.to ?? c.id) + c.label; if (seen.has(k)) return false; seen.add(k); return true; }); if (!typed) return once(hits.map(h => h.c));
    /* the best of each group, the group with the best of all first */
    const best = new Map<string, number>(); for (const h of hits) best.set(h.c.group, Math.min(best.get(h.c.group) ?? 99, h.n));
    return once(hits.sort((a, b) => (a.c.group === b.c.group ? a.n - b.n || a.i - b.i : best.get(a.c.group)! - best.get(b.c.group)! || a.i - b.i)).map(h => h.c)).slice(0, 40); }, [commands, q]);
  const groups = useMemo(() => { const m = new Map<string, Command[]>(); for (const c of found) m.set(c.group, [...(m.get(c.group) ?? []), c]); return [...m]; }, [found]);
  const flat = groups.flatMap(g => g[1]), now = Math.min(at, Math.max(0, flat.length - 1)); const opt = (i: number) => `${id}-${i}`;
  useEffect(() => { list.current?.querySelector(`[data-i="${now}"]`)?.scrollIntoView({ block: 'nearest' }); }, [now, q]);
  const done = (c: Command) => { onPicked?.(c); onClose(); c.run?.(); };
  function key(e: KeyboardEvent) {
    const go = (i: number) => { e.preventDefault(); setAt(flat.length ? (i + flat.length) % flat.length : 0); };
    if (e.nativeEvent.isComposing) return;   // Chinese is being typed: Enter chooses the characters
    if (e.key === 'ArrowDown') go(now + 1); else if (e.key === 'ArrowUp') go(now - 1); else if (e.key === 'Enter') { e.preventDefault(); list.current?.querySelector<HTMLElement>(`[data-i="${now}"]`)?.click(); }
  }
  let i = -1;
  return (
    <DialogPrimitive.Root open={open} onOpenChange={o => { if (!o) onClose(); }}><DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fx-dlg-ov fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px]" />
      <DialogPrimitive.Content aria-describedby={undefined} data-testid="quick-search" className="fixed inset-x-2 top-2 z-50 mx-auto flex max-h-[calc(100dvh-1rem)] max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-xl outline-none sm:top-[9vh] sm:max-h-[75vh]">
        <DialogPrimitive.Title className="sr-only">{words.title}</DialogPrimitive.Title>
        <div className="flex items-center gap-2 border-b border-line pl-4 pr-1.5 focus-within:border-brand">
          <Search className="h-5 w-5 shrink-0 text-brand-deep" aria-hidden />
          <input type="text" role="combobox" aria-expanded aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={flat.length ? opt(now) : undefined} aria-label={words.title} autoFocus autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="go"
            className="h-14 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-mute" placeholder={words.placeholder} value={q} onChange={e => { setQ(e.target.value); setAt(0); onType?.(e.target.value); }} onKeyDown={key} />
          <DialogPrimitive.Close className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-page" aria-label={words.close}><X className="h-5 w-5" aria-hidden /></DialogPrimitive.Close>
        </div>
        <div ref={list} id={`${id}-list`} role="listbox" aria-label={words.title} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          {groups.map(([name, rows]) => (
            <div key={name} role="group" aria-label={name} data-group={name}><p className="px-3 pb-1 pt-2 text-xs font-semibold text-ink-mute" aria-hidden>{name}</p>
              {rows.map(c => { i++; const n = i, on = n === now; const props = { id: opt(n), role: 'option', 'aria-selected': on, 'data-i': n, 'data-command': c.id, tabIndex: -1, onMouseMove: () => setAt(n), onClick: () => done(c), className: `flex min-h-[2.75rem] w-full items-center gap-3 rounded-xl px-3 py-1.5 text-left ${on ? 'bg-brand-soft' : ''}` } as const;
                const inside = <><span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-white ${on ? 'text-brand-deep' : 'text-ink-soft'}`} aria-hidden>{c.icon}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-ink"><Lit text={c.label} q={q} /></span>{c.note && <span className="block truncate text-xs text-ink-soft">{c.note}</span>}</span>{on && <CornerDownLeft className="h-4 w-4 shrink-0 text-ink-mute" aria-hidden />}</>;
                return c.to ? <Link key={c.id} to={c.to} {...props}>{inside}</Link> : <button key={c.id} type="button" {...props}>{inside}</button>; })}
            </div>))}
        </div>
        {!flat.length && <p className="px-5 pb-6 text-sm text-ink-soft" data-testid="quick-none">{words.none(q.trim())}</p>}
        {lost && <p className="border-t border-line px-5 py-2 text-xs font-semibold text-amber-800">{lost}</p>}
        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2 text-xs text-ink-mute"><span role="status">{words.count(flat.length)}</span>
          <span className="hidden items-center gap-3 sm:flex" aria-hidden><span className="flex items-center gap-1"><Cap><ArrowUp className="h-3 w-3" /></Cap><Cap><ArrowDown className="h-3 w-3" /></Cap>{words.move}</span><span className="flex items-center gap-1"><Cap><CornerDownLeft className="h-3 w-3" /></Cap>{words.open}</span></span></div>
      </DialogPrimitive.Content></DialogPrimitive.Portal></DialogPrimitive.Root>
  );
}
