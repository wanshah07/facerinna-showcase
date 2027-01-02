import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import siteDefaults from './site-defaults.plugin';

/* The portal is one part of my.facerinna.com: it is built into ../portal and served at /portal/.
   The booth pages, the games and the old admin stay the plain files they are, next to it. */

/* What the portal may run: its own files, and the check against robots (Cloudflare Turnstile). Words that somehow got into the page as
   markup could then start nothing, and the sign-in kept in the browser stays out of their reach. GitHub Pages sends no headers of ours, so
   the rule is in the page. Only in the built page: the dev server writes scripts into it. */
const RULE = "script-src 'self' 'wasm-unsafe-eval' https://challenges.cloudflare.com; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'";
const onlyOurs = (): Plugin => ({ name: 'fx-only-ours', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: RULE }, injectTo: 'head-prepend' }] });

export default defineConfig({
  plugins: [react(), siteDefaults(), onlyOurs()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  base: '/portal/',
  build: { outDir: '../portal', emptyOutDir: true },
});
