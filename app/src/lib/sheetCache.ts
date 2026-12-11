export type Book = 'activation' | 'events' | 'training';

/* What the page last saw of a workbook, so coming back to it (or to a tab) shows at once while the fresh copy is
   fetched behind. Kept only in this browser tab (gone when the tab is closed or on log out); the workbook stays
   the one copy and nothing of it is stored in the portal's database. */
const mem = new Map<string, unknown>();
const slot = (book: Book, tab?: string) => `fx.sheet.${book}${tab === undefined ? '' : '.' + tab}`;
export function seen<T>(book: Book, tab?: string): T | null {
  const k = slot(book, tab); if (mem.has(k)) return mem.get(k) as T;
  try { const v = JSON.parse(sessionStorage.getItem(k) || 'null') as T | null; if (v) mem.set(k, v); return v; } catch { return null; }
}
export function keep(book: Book, tab: string | undefined, v: unknown) {
  const k = slot(book, tab); mem.set(k, v);
  try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* too big or a private window: memory only */ }
}
export function forgetSheets() {
  mem.clear();
  try { for (let i = sessionStorage.length - 1; i >= 0; i--) { const k = sessionStorage.key(i); if (k && k.startsWith('fx.sheet.')) sessionStorage.removeItem(k); } } catch { /* nothing kept */ }
}
