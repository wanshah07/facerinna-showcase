import { defineConfig, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/* The main page of the site, on the Vite + TypeScript + Tailwind build.

   The markup is home/page.html. Its styles (src/home/home.css) and its scripts (src/home/*.ts) are built
   into ../site as one stylesheet and one classic script with the build's hash in their names, and the
   page is written out with those names in it. A hashed name means the page and its script can never be
   from two different versions, whatever a cache is holding.

   While the owner compares it with the page it replaces, the result is published as /next.html, beside
   index.html. PAGE below is the one line that changes when it takes over. */
const PAGE = 'next.html';

function writePage(): Plugin {
  return {
    name: 'fx-write-page',
    writeBundle(_options, bundle) {
      const files = Object.values(bundle);
      const js = files.find(f => f.type === 'chunk' && f.isEntry)?.fileName;
      const css = files.find(f => f.type === 'asset' && f.fileName.endsWith('.css'))?.fileName;
      if (!js || !css) throw new Error('The home build did not produce both a script and a stylesheet.');
      const html = readFileSync(here('./home/page.html'), 'utf8');
      if (!html.includes('%HOME_JS%') || !html.includes('%HOME_CSS%')) throw new Error('home/page.html has lost its %HOME_JS% or %HOME_CSS% marker.');
      let page = html.replace('%HOME_CSS%', `site/${css}`).replace('%HOME_JS%', `site/${js}`);
      /* A second copy of the main page must not be offered to search engines while it is only a preview. */
      if (PAGE !== 'index.html') page = page.replace('<head>', '<head>\n<meta name="robots" content="noindex">');
      writeFileSync(here(`../${PAGE}`), page);
    },
  };
}

export default defineConfig({
  plugins: [writePage()],
  publicDir: false,
  build: {
    outDir: here('../site'),
    emptyOutDir: true,
    /* The stylesheet is kept as written (no minifier's rewriting), so the page looks exactly as it did. */
    cssMinify: false,
    lib: { entry: here('./src/home/index.ts'), formats: ['iife'], name: 'FxHome', fileName: () => 'home.[hash].js' },
    rollupOptions: { output: { entryFileNames: 'home.[hash].js', assetFileNames: 'home.[hash][extname]' } },
  },
});
