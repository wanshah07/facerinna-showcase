import { defineConfig, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/* The main page of the site, on the Vite + TypeScript + Tailwind build.

   The markup is home/page.html. Its styles (src/home/home.css) and its scripts (src/home/*.ts) are built
   here into one stylesheet and one classic script, and the page is then written out with both INSIDE it,
   as one file. That is how the page has always shipped, and for reasons that still hold: a booth on hall
   wifi gets the whole page or none of it, the service worker keeps a single file to have it offline, and
   the page and its script can never be from two different versions.

   The page is written to ../index.html: it IS the site's main page. index.html is therefore not in the
   repository; `npm run build` here makes it, and the Pages workflow does that on every deploy. The page
   this build replaced is kept beside the markup as home/legacy-index.html. */
const PAGE: string = 'index.html';

function writePage(): Plugin {
  return {
    name: 'fx-write-page',
    writeBundle(options, bundle) {
      const files = Object.values(bundle);
      const js = files.find(f => f.type === 'chunk' && f.isEntry);
      const css = files.find(f => f.type === 'asset' && f.fileName.endsWith('.css'));
      if (!js || js.type !== 'chunk' || !css || css.type !== 'asset') throw new Error('The home build did not produce both a script and a stylesheet.');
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
      if (PAGE !== 'index.html') page = page.replace('<head>', '<head>\n<meta name="robots" content="noindex">');
      writeFileSync(here(`../${PAGE}`), page);
      void options;
    },
  };
}

export default defineConfig({
  plugins: [writePage()],
  publicDir: false,
  resolve: { alias: { '@': here('./src') } },
  /* React (the orbit hero and the series runway, src/home/islands.tsx) asks process.env.NODE_ENV, which a
     library build does not fill in. */
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: here('./.home-build'),
    emptyOutDir: true,
    /* The stylesheet is kept as written (no minifier's rewriting), so the page looks exactly as it did. */
    cssMinify: false,
    lib: { entry: here('./src/home/index.ts'), formats: ['iife'], name: 'FxHome', fileName: () => 'home.js' },
    /* index.ts imports the modules one after another once the editable sections are read; they stay in the
       one script (no separate files to fetch at a booth). */
    rollupOptions: { output: { assetFileNames: 'home[extname]', inlineDynamicImports: true } },
  },
});
