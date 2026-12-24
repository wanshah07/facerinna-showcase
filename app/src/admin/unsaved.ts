import { useEffect } from 'react';
import { two } from '../lib/i18n';
import { leavingNow } from '../lib/leaving';

/* One question for every admin page that holds something not saved yet: asked when a link leads to another page of the portal, and by
   the browser itself when the page is closed or loaded again. Each form says only whether it is dirty; however many are, the question
   is asked once. What opens over a page asks by itself (components/ui/guard.ts). */
const held = new Set<object>();
export const unsavedAsk = () => confirm(two(['There are changes on this page that are not saved. Leave without saving them?', 'Ada perubahan pada halaman ini yang belum disimpan. Tinggalkan tanpa menyimpannya?']));
const page = (u: string) => { const x = new URL(u, location.href); return x.origin + x.pathname + x.hash.split('?')[0]; };
function press(e: MouseEvent) {
  const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
  if (!a || a.target === '_blank' || e.button || e.metaKey || e.ctrlKey || e.shiftKey || !a.getAttribute('href')!.startsWith('#') || page(a.href) === page(location.href)) return;
  if (unsavedAsk()) held.clear(); else { e.preventDefault(); e.stopPropagation(); }
}
const unload = (e: BeforeUnloadEvent) => { if (held.size && !leavingNow()) { e.preventDefault(); e.returnValue = ''; } };
export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const me = {}; if (!held.size) { document.addEventListener('click', press, true); addEventListener('beforeunload', unload); } held.add(me);
    return () => { held.delete(me); if (!held.size) { document.removeEventListener('click', press, true); removeEventListener('beforeunload', unload); } };
  }, [dirty]);
}
