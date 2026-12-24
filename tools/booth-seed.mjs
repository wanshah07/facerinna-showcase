/* The booth's settings as they are now, written into the page about to be published.

   The booth script answers in 1.5 to 4.5 seconds, and the main page must know which parts an admin has hidden before it draws them. A
   returning visitor's browser remembers the last answer; a first visit has only this. It is a hint and nothing more: the page asks the
   script as it always did, and the live answer replaces it. Only what hides a part is taken: never the page lock (a page published
   while it was locked would stay locked for a visitor who cannot reach the script), a gift, a poster or a document.

   Usage: node tools/booth-seed.mjs            writes ../index.html in place
   No answer, or a strange one, leaves the page as it is and is no reason to stop publishing. */
import fs from 'node:fs';
import { ROOT } from './paths.mjs';
import { seedOf } from './booth-seed-of.mjs';
const FILE = process.env.SEED_FILE || ROOT + 'index.html', MARK = /\/\*booth-seed\*\/[^]*?\/\*booth-seed\*\//;
const API = process.env.SEED_API || /https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/.exec(fs.readFileSync(ROOT + 'app/src/home/booth.ts', 'utf8'))[0];
async function ask() {
  for (let n = 0; n < 4; n++) {
    try { const r = await fetch(API, { method: 'POST', body: JSON.stringify({ action: 'config' }), signal: AbortSignal.timeout(20000) }); const s = seedOf(await r.json()); if (s) return s; } catch { /* asked again */ }
    await new Promise(r => setTimeout(r, 3000));
  }
  return null;
}
const html = fs.readFileSync(FILE, 'utf8');
if (!MARK.test(html)) { console.error('booth-seed: the page has no place for it'); process.exit(1); }
const seed = await ask();
if (!seed) console.log('booth-seed: no answer from the booth script; published without it');
else { fs.writeFileSync(FILE, html.replace(MARK, () => `/*booth-seed*/${JSON.stringify(seed).replace(/</g, '\\u003c')}/*booth-seed*/`)); console.log('booth-seed: hidden now:', [...seed.section_states.map(x => x.id), ...seed.builtin_off].join(', ') || 'nothing'); }
