import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const PAGE = (file = 'index.html') => new URL(`../${file}`, import.meta.url).href;

/* The main page's code as it is WRITTEN, for the few checks that pin a shipped value by reading the source
   (a timer's length, the product list). The page used to hold its own scripts; it is moving onto a build
   whose sources are app/src/home/*.ts, and the built page is minified. So: the page, then those files.
   A check that looks for a line of source finds it in whichever of the two still has it. */
export function pageSource() {
  let s = fs.readFileSync(ROOT + 'index.html', 'utf8');
  const dir = ROOT + 'app/src/home/';
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).sort()) if (f.endsWith('.ts')) s += '\n' + fs.readFileSync(dir + f, 'utf8');
  return s;
}
