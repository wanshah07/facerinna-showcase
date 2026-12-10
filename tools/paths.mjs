import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const PAGE = (file = 'index.html') => new URL(`../${file}`, import.meta.url).href;

/* The main page's code as it is WRITTEN, for the few checks that pin a shipped value by reading the source
   (a timer's length, the product list). The page is built: its sources are app/src/home/*.ts and what
   ships in index.html is minified. So: the built page if there is one, then those files. */
export function pageSource() {
  let s = fs.existsSync(ROOT + 'index.html') ? fs.readFileSync(ROOT + 'index.html', 'utf8') : '';
  const dir = ROOT + 'app/src/home/';
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).sort()) if (f.endsWith('.ts')) s += '\n' + fs.readFileSync(dir + f, 'utf8');
  return s;
}
