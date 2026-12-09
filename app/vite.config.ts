import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/* The portal is one part of my.facerinna.com: it is built into ../portal and served at /portal/.
   The booth pages, the games and the old admin stay the plain files they are, next to it. */
export default defineConfig({
  plugins: [react()],
  base: '/portal/',
  build: { outDir: '../portal', emptyOutDir: true },
});
