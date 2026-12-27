/* The main page in English, Bahasa Malaysia or Simplified Chinese (中文, the form Malaysia uses).

   The page's own words are English, in home/page.html and in the scripts beside this one. The other two
   languages are one table (words.ts) that maps each English sentence to its Bahasa Malaysia and its Chinese.
   When a visitor has chosen one of them, every piece of text on the page, and every piece drawn later, is
   looked up in that table and swapped. A sentence that is not in the table stays in English: never empty,
   never a key. That is also why words an admin typed in the portal's Main page editor stay as typed, unless
   the admin gave a Bahasa Malaysia or Chinese version of that field (see applyText in site.ts).

   The choice is kept in the browser under the same name the portal uses, so the two agree. English does
   nothing at all here: no lookups, nothing watched. Changing the language loads the page again, so every
   list, date and count is drawn afresh in the new language.

   Text is only ever set as text (a text node's data, an attribute's value): never as markup. */
import { WORDS } from './words';

export type Lang = 'en' | 'ms' | 'zh';
const KEY = 'fx.portal.lang';
const HTML: Record<Lang, string> = { en: 'en', ms: 'ms', zh: 'zh-Hans' };
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
const NUM = /\d+(?:[.,]\d+)*/g;

export function lang(): Lang {
  try { const v = localStorage.getItem(KEY); return v === 'ms' || v === 'zh' ? v : 'en'; } catch { return 'en'; }
}
const now = lang();
const col = now === 'zh' ? 1 : 0;

/** The sentence in the visitor's language; the English itself when it has none. */
export function say(en: string): string {
  if (now === 'en' || !en) return en;
  const hit = WORDS[en]; if (hit) return hit[col] || en;
  const nums = en.match(NUM); if (!nums) return en;
  const shape = WORDS[en.replace(NUM, '#')]; if (!shape || !shape[col]) return en;
  let i = 0; return shape[col].replace(/#/g, () => nums[i++] ?? '');
}
/** The locale for dates and month names. */
export const dateLocale = () => (now === 'ms' ? 'ms-MY' : now === 'zh' ? 'zh-CN' : 'en-MY');

const done = new WeakMap<Node, string>();
const skip = (el: Element | null) => !el || !!el.closest('script,style,noscript,[translate="no"],.notranslate,svg,canvas,textarea');
function textNode(n: Text) {
  const raw = n.data; if (done.get(n) === raw) return;
  const core = raw.replace(/\s+/g, ' ').trim();
  if (core.length < 2 || !/[A-Za-z]/.test(core) || skip(n.parentElement)) return;
  const out = say(core); if (out === core) return;
  const next = raw.replace(/^(\s*)[\s\S]*?(\s*)$/, (_m, a: string, b: string) => a + out + b);
  done.set(n, next); n.data = next;
}
function attrs(el: Element) {
  if (skip(el)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a); if (!v || !/[A-Za-z]{2}/.test(v)) continue;
    const out = say(v.replace(/\s+/g, ' ').trim()); if (out !== v) el.setAttribute(a, out);
  }
}
function sweep(root: Node) {
  if (root.nodeType === 3) { textNode(root as Text); return; }
  if (root.nodeType !== 1) return;
  const el = root as Element; attrs(el);
  el.querySelectorAll('[placeholder],[aria-label],[title],[alt]').forEach(attrs);
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) textNode(n as Text);
}

/** The address of a product's page, the list or the questions in the visitor's language: products/... is ms/products/..., the list itself is ms/. */
export function tongue(at: string): string { return now === 'en' ? at : at === 'products/' ? `${now}/` : `${now}/${at}`; }

function choose(l: Lang) {
  if (l === now) return;
  try { localStorage.setItem(KEY, l); } catch { return; }   // nowhere to keep it: the page stays as it is
  location.reload();
}

/** Marks the choice in the header and, in a language other than English, swaps the words. */
export default function run() {
  document.documentElement.lang = HTML[now];
  const sel = document.getElementById('navLang') as HTMLSelectElement | null;
  if (sel) { sel.value = now; sel.addEventListener('change', () => choose(sel.value === 'ms' || sel.value === 'zh' ? sel.value : 'en')); }
  if (now === 'en') return;
  document.querySelectorAll<HTMLAnchorElement>('a[data-tongue]').forEach(a => a.setAttribute('href', tongue(a.getAttribute('href') || '')));
  sweep(document.body);
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'characterData') { if (m.target.nodeType === 3) textNode(m.target as Text); }
      else if (m.type === 'attributes') attrs(m.target as Element);
      else m.addedNodes.forEach(sweep);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
