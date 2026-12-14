/* The parts of the main page that are not needed to draw it: the React islands (the orbit hero and the
   series runway, with React and GSAP under them) and the gallery's embedded cover pictures. Together they
   were three quarters of the page's script, and every visitor waited for all of it before anything worked.

   Each is built into a classic script of its own next to the page (home-js/, see vite.home.config.ts), its
   file name carrying a hash of its contents, so a stored copy can never be a different version from the page
   that asks for it. It is loaded with a plain <script> element rather than import(): a module script cannot
   be loaded from a page opened as a file, and a page you can open is a page that ships. A script element
   added before the page has finished loading holds the page's load event until it has run, exactly as the
   code did when it was inside the page. The service worker reads the list from the page and keeps the files
   for offline use (sw.js). */

declare const __FX_CHUNKS__: Record<string, { src: string; name: string }>;

const asked: Record<string, Promise<unknown>> = {};

export function loadChunk<T>(key: 'islands' | 'covers'): Promise<T> {
  if (!asked[key]) {
    const c = __FX_CHUNKS__[key];
    asked[key] = new Promise<T>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = c.src;
      s.async = true;
      s.onload = () => {
        const m = (window as unknown as Record<string, T>)[c.name];
        if (m) resolve(m); else reject(new Error(`${c.src} did not define ${c.name}`));
      };
      s.onerror = () => { delete asked[key]; s.remove(); reject(new Error(`${c.src} could not be loaded`)); };
      document.head.appendChild(s);
    });
  }
  return asked[key] as Promise<T>;
}
