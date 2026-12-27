/* Offline for the booth.
 *
 * The hall's wifi is the thing most likely to fail on the day, and every one
 * of these pages is a single self-contained file with its images already
 * inlined -- so once a phone has one, it needs nothing further to show it.
 * Without a service worker that counts for nothing: a page with no network is
 * a browser error screen, however self-contained the file behind it is.
 *
 * VERSION is the cache name. Bump it to throw away everything already stored;
 * day to day you should not need to, because pages are fetched from the
 * network first and everything else is revalidated in the background.
 */
const VERSION = 'facerinna-2026-12-18b';

/* How long a page load waits on the network before falling back to the
   stored copy. This is time to first byte, not the whole download -- fetch()
   resolves when the headers arrive -- so on any working connection the fresh
   copy wins, and only a dead or stalled one costs the wait. */
const NAV_TIMEOUT = 2000;

/* The pages somebody at the booth might actually open. The large PDFs and the
   14MB original hero are deliberately absent: they would treble the download
   for something almost nobody opens, and they are cached anyway the first time
   one is. */
const CORE = [
  './',
  './index.html',
  './deep-lab.html',
  './lab-run.html',
  './match-lab.html',
  './pack-match.html',
  './shelf-shot.html',
  './uv-card.html',
  './facy-run.html',
  './pack-drop-4k.html',
  './pack-crush-4k.html',
  './pack-recall-4k.html',
  './magic-tiles-4k.html',
  './pack-slicer-4k.html',
  './match-factory-4k.html',
  './tournament.html',
  './fx-tour.js',
  './fx-portal-signin.js',
  './fx-modes.js',
  './fx-product.js',
  './docs/facerinna-logo-white.webp',
  './lucky-wheel.html',
  './redeem.html',
  './scan.html',
  './sign.html',
  './fx-doc.js',
  './scan.webmanifest',
  './counter-icon-180.png',
  './counter-icon-192.png',
  './counter-icon-512.png',
  './jsqr.js',
  './admin.html',
  './privacy.html',
  './terms.html',
  './cookies.html',
  './fx-rank.js',
  './fx-gift.js',
  './fx-visit.js',
  './fx-games.js',
  './events/index.html',
  './hero-banner.webp',
  './fonts/fraunces-variable.woff2',
  './fonts/inter-300.woff2',
  './fonts/inter-400.woff2',
  './fonts/inter-500.woff2',
  './fonts/inter-600.woff2',
  './fonts/inter-700.woff2',
  './hero-banner-1100.webp',
  './docs/hm-crowd.webp',
  './products/10-niacinamide-3-txa-bright-dark-spot-serum.webp',
  './products/2-niacinamide-power-bright-cleanser.webp',
  './products/2-salicylic-acid-acne-serum.webp',
  './products/2-salicylic-acid-dual-action-acne-spot-gel.webp',
  './products/5-b5-centella-calming-gel-cream.webp',
  './products/5-b5-intensive-barrier-cream.webp',
  './products/5-b5-niacinamide-bright-barrier-cream.webp',
  './products/5-niacinamide-1-txa-bright-dark-spot-moisturizer.webp',
  './products/acne-defense-matte-serum-sunscreen-spf50.webp',
  './products/amino-acid-ph-balanced-cream-cleanser.webp',
  './products/ceramide-b5-balancing-moisturizer.webp',
  './products/ceramide-b5-balancing-toner.webp',
  './products/facerinna-b5-triple-barrier-repair-face-body-lotion.webp',
  './products/low-ph-b5-gel-cleanser.webp',
  './products/niacinamide-brightening-serum-sunscreen-spf50-pa.webp',
  './products/physical-defense-barrier-serum-sunscreen-spf50.webp',
  './products/retinol-anti-aging-moisturizer.webp',
  './products/retinol-anti-aging-serum.webp',
  './products/salicylic-acid-acne-gel-cleanser.webp',
  './products/salicylic-acid-acne-moisturizer.webp',
  './products/salicylic-acid-acne-toner.webp',
  './products/tinted-serum-sunscreen-spf50.webp',
  './products/tinted-serum-sunscreen-spf50-01-light.webp',
  './products/tinted-serum-sunscreen-spf50-02-neutral.webp',
  './products/tinted-serum-sunscreen-spf50-03-medium-tan.webp',
  './docs/talk-poster-1.webp',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
];

/* The main page's script comes in parts (app/vite.home.config.ts): the page carries its own, and loads
   the rest from home-js/ beside it -- the React islands and the gallery's cover pictures. Those files are
   named by a hash of their contents, so a stored one is never from a different edition than the page that
   asks for it, and so their names change with every edition and cannot be listed in CORE. They are read
   out of the page instead: on install from the copy just stored, and from every fresh copy of the page
   the network hands back. What no stored copy of the page names any more is thrown away. */
const CHUNK = /home-js\/[\w.-]+\.js/g;
const HOME = ['./', './index.html'].map(u => new URL(u, self.registration.scope).href);
const namesIn = text => [...new Set(String(text).match(CHUNK) || [])]
  .map(n => new URL(n, self.registration.scope).href);

async function keepChunks(cache, page) {
  let names;
  try { names = namesIn(await page.text()); } catch (_) { return; }
  await Promise.all(names.map(async u => {
    if (await cache.match(u)) return;
    await cache.add(new Request(u, {cache: 'reload'})).catch(err =>
      console.warn('[sw] not cached:', u, err.message));
  }));
  const keep = new Set(names);
  for (const h of HOME) {
    const r = await cache.match(h);
    if (r) for (const n of namesIn(await r.text().catch(() => ''))) keep.add(n);
  }
  for (const r of await cache.keys()) {
    if (new URL(r.url).pathname.includes('/home-js/') && !keep.has(r.url)) await cache.delete(r);
  }
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    /* One at a time, each allowed to fail. cache.addAll() is all-or-nothing:
       a single renamed file would leave the whole worker uninstalled, and the
       site no more offline than before with nothing to say why. */
    await Promise.all(CORE.map(u =>
      c.add(new Request(u, {cache: 'reload'})).catch(err =>
        console.warn('[sw] not cached:', u, err.message))));
    const home = await c.match('./index.html');
    if (home) await keepChunks(c, home);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    /* Only throw the old copy away once the new one can actually stand on its
       own. A worker installed on a dead connection caches nothing, and
       deleting on the way out regardless would take a phone that worked
       offline and leave it with neither copy -- the failure landing exactly
       when it is least recoverable. */
    const cache = await caches.open(VERSION);
    if (await cache.match('./index.html')) {
      for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    }
    await self.clients.claim();

    /* Tell whatever is already open. A booth screen is left running for days
       and never navigates, so without this the only way to the new version is
       someone reloading by hand -- which is exactly the "clear your cache"
       advice this is meant to make unnecessary. The page decides WHEN to act
       on it; reloading under somebody's finger would read as a crash. */
    for (const c of await self.clients.matchAll({ type: 'window' })) {
      try { c.postMessage({ type: 'fx-updated', version: VERSION }); } catch (e) {}
    }
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;

  /* Only ever GETs from this site. The vault and the scoreboard POST to Apps
     Script for live data; a stored answer there would be a stale token check
     or yesterday's leaderboard, so those go straight to the network as though
     this worker did not exist. */
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== location.origin) return;

  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    /* This version's copy first; failing that, any older version's. An update
       that installs on a dead connection has an empty cache of its own, and
       looking no further than that would hand the visitor an error page while
       the copy that worked a minute ago sat untouched one cache over. */
    const stored = async () => (await cache.match(req, {ignoreSearch: true}))
                            || (await caches.match(req, {ignoreSearch: true}));

    /* Always ask the network, and keep what it says for next time. A fresh main page also brings the
       files its script loads (keepChunks, above). */
    const home = req.mode === 'navigate' && HOME.includes(url.origin + url.pathname);
    let keeping = null;
    const fresh = fetch(req).then(res => {
      if (res && res.status === 200 && res.type === 'basic') {
        cache.put(req, res.clone());
        if (home) keeping = keepChunks(cache, res.clone());
      }
      return res;
    }).catch(() => null);
    if (home) { try { e.waitUntil(fresh.then(() => keeping)); } catch (_) {} }

    if (req.mode === 'navigate') {
      /* Pages go network first. Served cache first, a page that was just
         published only reached the phone on the load AFTER the one that
         fetched it, and a change confirmed on the server was "not there" on
         the phone in the hand. Now a working connection shows the current
         page at once; a dead one falls straight through to the stored copy
         (a refused connection fails in milliseconds) and a stalled one
         after NAV_TIMEOUT, with the download left running to refresh the
         cache for next time. */
      const net = await Promise.race([fresh,
        new Promise(r => setTimeout(() => r('slow'), NAV_TIMEOUT))]);
      if (net && net !== 'slow') return net;
      const hit = await stored();
      if (hit) return hit;
      /* Nothing stored: the network, however slow, is the only hope. */
      const late = await fresh;
      if (late) return late;
    } else {
      const hit = await stored();
      if (hit) return hit;
      const res = await fresh;
      if (res) return res;
    }

    /* Nothing stored and nothing reachable. Say so, rather than hand back the
       home page -- that would answer a request for one page with a different
       one, and the visitor would think they had mistyped. Nor the browser's
       own error, which gives no hint that the rest of the site is sitting in
       the cache and would have opened. */
    if (req.mode === 'navigate') {
      return new Response(
        '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">' +
        '<style>body{font:16px/1.6 system-ui,sans-serif;margin:0;display:grid;place-items:center;' +
        'min-height:100vh;padding:24px;text-align:center;color:#1a2f4a;background:#f2f8fd}</style>' +
        '<div><h1 style="font-size:20px">No connection</h1>' +
        '<p>This page has not been opened on this phone before, so there is ' +
        'nothing saved to show. Try again once you have a signal.</p></div>',
        {status: 503, headers: {'Content-Type': 'text/html; charset=utf-8'}});
    }
    return Response.error();
  })());
});
