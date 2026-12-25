import { build, defineConfig, type Plugin, type Rollup } from 'vite';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/* The main page of the site, on the Vite + TypeScript + Tailwind build.

   The markup is home/page.html. Its styles (src/home/home.css) and its scripts (src/home/*.ts) are built
   here into one stylesheet and one classic script, and the page is then written out with both INSIDE it,
   as one file. That is how the page has always shipped, and for reasons that still hold: a booth on hall
   wifi gets the whole page or none of it, the service worker keeps a single file to have it offline, and
   the page and its script can never be from two different versions.

   The page is written to ../index.html: it IS the site's main page. index.html is therefore not in the
   repository; `npm run build` here makes it, and the Pages workflow does that on every deploy. The page
   this build replaced is kept beside the markup as home/legacy-index.html.

   Two parts are NOT inside the page, because nothing on screen at first needs them and together they were
   three quarters of its script: the React islands (src/home/islands.tsx, with React and GSAP) and the
   gallery's embedded cover pictures (src/home/gallery-covers.ts). Each is built first, on its own, into one
   classic script in ../home-js/ beside the page, named by a hash of its contents, and the page's script is
   told the names (__FX_CHUNKS__, read by src/home/chunks.ts). The hash keeps the page and the files it asks
   for from ever being two different versions, even through the service worker's cache, and sw.js reads the
   names out of the page to keep those files offline.

   KEEP NOTE, src/home/home.css: its last line, "@tailwind utilities", has always produced the islands'
   utilities, unprefixed (.sr-only, .hidden, .flex, ...), not the "tw-" ones its comment promises: Tailwind 3
   goes on using the last @config it met for every file after it, and islands.css, which names its own, used
   to be built alongside it. The page relies on them (page.html's .sr-only, fx-rank.js's .hidden). With the
   islands built on their own that no longer happens by accident, so home.css names the islands' config just
   above that line, and the stylesheet stays byte for byte what it was. (Not a comment in home.css itself:
   the stylesheet keeps its comments, so one would change it.) */
const PAGE: string = 'index.html';
const CHUNK_DIR = 'home-js';
const LAZY = {
  islands: { entry: './src/home/islands.tsx', name: '__fxHomeIslands' },
  covers: { entry: './src/home/gallery-covers.ts', name: '__fxHomeCovers' },
};
const shared = {
  resolve: { alias: { '@': here('./src') } },
  /* React (the orbit hero and the series runway, src/home/islands.tsx) asks process.env.NODE_ENV, which a
     library build does not fill in. */
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
};

/* Builds the parts loaded later, keeps them in memory until the page is written, and gives the page's
   script their file names. Each must stand alone: if one shares a module with the page's script, that
   module would be in both, so islands.tsx is handed what it needs from the page instead of importing it. */
function lazyParts(): Plugin {
  const files: Record<string, string> = {};
  const own = new Map<string, string>();   /* each module of the parts, and which part it is in */
  return {
    name: 'fx-lazy-parts',
    async config() {
      const chunks: Record<string, { src: string; name: string }> = {};
      for (const [key, { entry, name }] of Object.entries(LAZY)) {
        const out = await build({
          configFile: false, root: here('.'), logLevel: 'warn', publicDir: false, ...shared,
          build: {
            write: false, emptyOutDir: false, cssMinify: false, outDir: here('./.home-build'),
            lib: { entry: here(entry), formats: ['iife'], name, fileName: () => `${key}.js` },
            rollupOptions: { output: { exports: 'named' } },
          },
        }) as Rollup.RollupOutput[];
        const output = out[0].output;
        const chunk = output[0];
        if (output.length !== 1 || chunk.type !== 'chunk') throw new Error(`${entry} did not build into one script.`);
        const src = `${CHUNK_DIR}/${key}.${createHash('sha256').update(chunk.code).digest('hex').slice(0, 10)}.js`;
        files[src] = chunk.code;
        chunks[key] = { src, name };
        for (const id of chunk.moduleIds) own.set(id, key);
      }
      return { define: { __FX_CHUNKS__: JSON.stringify(chunks) } };
    },
    writeBundle(_options, bundle) {
      for (const f of Object.values(bundle)) {
        const twice = f.type === 'chunk' ? f.moduleIds.filter(id => own.has(id)) : [];
        if (twice.length) throw new Error(`In the page's script and in a part loaded later (${own.get(twice[0])}): ${twice.join(', ')}`);
      }
      rmSync(here(`../${CHUNK_DIR}`), { recursive: true, force: true });
      mkdirSync(here(`../${CHUNK_DIR}`), { recursive: true });
      for (const [src, code] of Object.entries(files)) {
        writeFileSync(here(`../${src}`), code);
        console.log(`../${src}  ${(code.length / 1000).toFixed(2)} kB`);
      }
    },
  };
}

/* Who we are and what the range is, for search engines (schema.org). The names are read from the page's own list (PRODUCTS in src/home/main.ts),
   so the two cannot differ. No price, no rating and no claim: there is none to give here. */
function facts(): string {
  const src = readFileSync(here('./src/home/main.ts'), 'utf8'), list = src.slice(src.indexOf('const PRODUCTS = ['), src.indexOf('\n];', src.indexOf('const PRODUCTS = [')));
  const range = [...list.matchAll(/\{name:"([^"]+)"[^\n]*?img:"([^"]+)"/g)].map(m => ({ name: m[1], img: m[2] }));
  if (range.length < 10) throw new Error(`Only ${range.length} products were found in src/home/main.ts for the search engines' list.`);
  const site = 'https://my.facerinna.com/';
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'Organization', '@id': `${site}#facerinna`, name: 'FACERINNA Malaysia', url: site, logo: `${site}icon-512.png`, sameAs: ['https://www.instagram.com/facerinnamy/', 'https://www.tiktok.com/@facerinnamy'],
      hasOfferCatalog: { '@type': 'OfferCatalog', name: 'The FACERINNA range', itemListElement: range.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.name, image: site + p.img })) } },
    { '@type': 'WebSite', '@id': `${site}#site`, name: 'FACERINNA Malaysia Official Website', url: site, inLanguage: ['en', 'ms', 'zh-Hans'], publisher: { '@id': `${site}#facerinna` } },
  ] }).replace(/</g, '\\u003c');
}

function writePage(): Plugin {
  return {
    name: 'fx-write-page',
    writeBundle(options, bundle) {
      const files = Object.values(bundle);
      const js = files.find(f => f.type === 'chunk' && f.isEntry);
      const css = files.find(f => f.type === 'asset' && f.fileName.endsWith('.css'));
      if (!js || js.type !== 'chunk' || !css || css.type !== 'asset') throw new Error('The home build did not produce both a script and a stylesheet.');
      if (files.filter(f => f.type === 'chunk').length !== 1) throw new Error('The page\'s own script was split; the parts loaded later are built by fx-lazy-parts.');
      const html = readFileSync(here('./home/page.html'), 'utf8');
      const CSS = '<link rel="stylesheet" href="%HOME_CSS%">', JS = '<script src="%HOME_JS%"></script>';
      if (!html.includes(CSS) || !html.includes(JS)) throw new Error('home/page.html has lost its %HOME_CSS% or %HOME_JS% line.');
      /* Inside a <script> element the text "</script" ends the element wherever it appears, even in a
         string, and "<!--" changes how the rest is read. Both are written so that they cannot. */
      const code = js.code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
      const style = String(css.source);
      if (/<\/style/i.test(style)) throw new Error('The stylesheet contains "</style", which cannot be put inside a <style> element.');
      /* (function replacements: a "$" in the code must not be read as a replacement pattern) */
      let page = html.replace(CSS, () => `<style>\n${style}</style>`).replace(JS, () => `<script>\n${code}</script>`);
      /* A second copy of the main page must not be offered to search engines while it is only a preview. */
      if (!page.includes('%HOME_FACTS%')) throw new Error('home/page.html has lost its %HOME_FACTS% line.');
      page = page.replace('%HOME_FACTS%', () => facts());
      if (PAGE !== 'index.html') page = page.replace('<head>', '<head>\n<meta name="robots" content="noindex">');
      writeFileSync(here(`../${PAGE}`), page);
      void options;
    },
  };
}

export default defineConfig({
  plugins: [lazyParts(), writePage()],
  publicDir: false,
  ...shared,
  build: {
    outDir: here('./.home-build'),
    emptyOutDir: true,
    /* The stylesheet is kept as written (no minifier's rewriting), so the page looks exactly as it did. */
    cssMinify: false,
    lib: { entry: here('./src/home/index.ts'), formats: ['iife'], name: 'FxHome', fileName: () => 'home.js' },
    rollupOptions: { output: { assetFileNames: 'home[extname]' } },
  },
});
