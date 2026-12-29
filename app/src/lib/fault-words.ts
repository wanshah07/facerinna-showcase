/* What may be said of a fault, and nothing else: which page (every id taken out), the browser engine's own short words, and the place in the
   program. Never what somebody typed, who they are, or an address. Shared by the portal and the main page, so it imports nothing. The
   database holds the same line on its own (fx_fault, migration 0068). */

const PLAIN = /^[a-z][a-z-]{0,30}$/;
/** "/admin/members" of the address; a part that is not one of the program's own plain words (an id, a code, a key from a mail) becomes ":id". */
export function pageOf(path: string, base = ''): string {
  const p = path.split(/[?#]/)[0]; if (!p.startsWith('/')) return (base || '/').slice(0, 80);
  return (base + p.split('/').map(s => (!s || PLAIN.test(s) || /^[a-z0-9-]{1,40}\.html$/.test(s) ? s : ':id')).join('/')).slice(0, 80).replace(/(.)\/$/, '$1') || '/';
}

/* The engine's own errors say what the PROGRAM did ("Cannot read properties of null (reading 'map')"). Any other error may carry words from a
   server or a form, so only its kind is kept; so does a reading error of JSON, which quotes what it was given. */
const ENGINE = new Set(['TypeError', 'ReferenceError', 'RangeError']);
export function whatOf(e: unknown): string {
  const name = String((e as { name?: unknown } | null)?.name ?? 'Error').replace(/[^A-Za-z]/g, '').slice(0, 40) || 'Error';
  if (!ENGINE.has(name)) return name;
  const said = String((e as { message?: unknown }).message ?? '').replace(/\s+/g, ' ').replace(/(["'`])(.*?)\1/g, (_, q: string, w: string) => (/^[a-z_$][A-Za-z_$]{0,30}$/.test(w) ? q + w + q : '…'));
  return `${name}: ${said.replace(/https?:\S+/g, '…').replace(/\S*@\S*/g, '…').replace(/\d{3,}/g, '#').replace(/[^\x20-\x7e…]/g, '')}`.slice(0, 160).trim();
}
/** The file of the program and where in it: "Members-abc123.js:1:234". */
export function placeOf(stack: unknown): string {
  const m = /\/([A-Za-z0-9_-]{1,50}\.js):(\d{1,7}):(\d{1,7})/.exec(String(stack ?? '')); return m ? `${m[1]}:${m[2]}:${m[3]}` : '';
}
/** Where in the page's own markup, for a script written into the page and so without a file: "page:1234:5". The numbers only. */
export function spotOf(stack: unknown): string {
  const m = /\/(?:[a-z0-9-]{1,40}\.html)?(?:[?#][^\s)]*)?:(\d{1,7}):(\d{1,7})\)?\s*$/m.exec(String(stack ?? '')); return m ? `page:${m[1]}:${m[2]}` : '';
}
/* The words of the small engines robots read pages with. A visitor's browser never says these: Chrome, Safari and Firefox all name what is not
   a function, and begin "Cannot read" with a capital. Such a robot calls itself Chrome all the same, so its name does not give it away. */
const ROBOT = /^TypeError (not a function$|cannot read property )/;
/** Not a fault of the page: no connection, a request that was called off, a browser's own chatter, a script an add-on brought, or a robot's engine. */
export const notOurs = (e: unknown): boolean => { const s = `${(e as { name?: unknown } | null)?.name ?? ''} ${(e as { message?: unknown } | null)?.message ?? e ?? ''}`;
  return ROBOT.test(s) || /failed to fetch|networkerror|load failed|abort|dynamically imported|importing a module script|ResizeObserver|^\s*Script error/i.test(s); };
