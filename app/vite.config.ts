import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

/* The portal is one part of my.facerinna.com: it is built into ../portal and served at /portal/.
   The booth pages, the games and the old admin stay the plain files they are, next to it. */
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  base: '/portal/',
  build: { outDir: '../portal', emptyOutDir: true },
});
