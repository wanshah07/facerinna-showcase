import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';

/* The parts of a long page, one at a time. The part is in the address (?tab=), so Back, a refresh and a link all lead to it. An address
   that names none gets `fallback()`, and is made to name it: or Back would come to an address without one and show the part just left. */
export function useAddressTab<T extends string>(tabs: readonly T[], fallback: () => T, keep: (t: T) => void): [T, (t: T) => void] {
  const [q, setQ] = useSearchParams(); const asked = tabs.find(t => t === q.get('tab')); const tab = asked ?? fallback();
  const to = (t: T) => (o: URLSearchParams) => { const n = new URLSearchParams(o); n.set('tab', t); return n; };
  useEffect(() => { keep(tab); if (!asked) setQ(to(tab), { replace: true }); }, [tab, asked, setQ]); // eslint-disable-line react-hooks/exhaustive-deps
  return [tab, t => setQ(to(t))];
}
/** A link that asks for something to be opened (?do=add, from the search): done once, and taken out of the address, or Back and a
    refresh would open it again. A page with parts gets ?tab= in the same link, so that the two never write the address together. */
export function useAskedTo(what: string, run: () => void) {
  const [q, setQ] = useSearchParams(); const asked = q.get('do') === what;
  useEffect(() => { if (!asked) return; setQ(o => { const n = new URLSearchParams(o); n.delete('do'); return n; }, { replace: true }); run(); }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
}
export const stored = (key: string): string => { try { return localStorage.getItem(key) ?? ''; } catch { return ''; } };
export const store = (key: string, v: string): void => { try { localStorage.setItem(key, v); } catch { /* not kept */ } };
