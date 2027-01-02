/* What a visitor should never have to see, and what nobody could see before: the words kept of a fault (app/src/lib/fault-words.ts), a fault
   of the main page told to the admins, what a shared link and a search engine are given, and which products are opened (fx-visit.js).
   Needs the build (npm run build in app). Nothing leaves the machine: every address outside is answered here. */
import pkg from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './paths.mjs';
const { chromium } = pkg;
const PORT = Number(process.env.TEST_PORT || 8341) + 60, BASE = 'http://127.0.0.1:' + PORT;
let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms)); const until = async (f, ms = 6000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(60)) if (await f()) return true; return false; };

console.log('what may be said of a fault');
{
  const { pageOf, whatOf, placeOf, spotOf, notOurs } = await import(pathToFileURL(path.join(ROOT, 'app/src/lib/fault-words.ts')).href);
  const E = (name, message) => Object.assign(new Error(message), { name });
  chk('a page is its address with every id, code and question taken out', pageOf('/case-studies/3f2504e0-4f89-11d3-9a0c-0305e82c3301/join', '/portal') === '/portal/case-studies/:id/join' && pageOf('/admin/members?who=9&x=ali@test.invalid', '/portal') === '/portal/admin/members' && pageOf('/study-report/ZQXT/Klinik%20Ali') === '/study-report/:id/:id' && pageOf('/lucky-wheel.html') === '/lucky-wheel.html' && pageOf('/') === '/');
  chk('...and a log in link in the address gives nothing of itself away', pageOf('access_token=eyJhbGciOi&refresh_token=x', '/portal') === '/portal');
  chk('the engine’s own words are kept', whatOf(new TypeError("Cannot read properties of null (reading 'map')")) === "TypeError: Cannot read properties of null (reading 'map')");
  chk('a word that is not one of the program’s is not: a name, a number, an address', !/Siti|Ali|0123|@|https/.test(whatOf(new TypeError(`Cannot read properties of undefined (reading 'Siti Ali') 0123456789 a@test.invalid https://x.invalid/y`))), whatOf(new TypeError(`Cannot read properties of undefined (reading 'Siti Ali') 0123456789 a@test.invalid https://x.invalid/y`)));
  let j; try { JSON.parse('Siti Ali'); } catch (e) { j = e; } chk('what a server or a form said is not kept, nor what a reader quotes', whatOf(E('Error', 'duplicate key (email)=(siti@test.invalid)')) === 'Error' && whatOf(j) === 'SyntaxError' && whatOf('just words') === 'Error' && whatOf(null) === 'Error');
  chk('the place is a file of the program and where in it', placeOf('TypeError: x\n    at F (https://my.facerinna.com/portal/assets/Faq-2-PpKfun.js:1:234)\n at b') === 'Faq-2-PpKfun.js:1:234' && placeOf('') === '' && placeOf(undefined) === '');
  chk('no connection is not a fault of the page', notOurs(new TypeError('Failed to fetch')) && notOurs(new TypeError('Load failed')) && notOurs(E('AbortError', 'x')) && !notOurs(new TypeError('x is not a function')));
  chk('a script written into the page is found by its line, and nothing of the address is kept', spotOf('TypeError: x\n    at F (https://my.facerinna.com/?ref=siti#x:12:345)\n    at https://my.facerinna.com/:9:8') === 'page:12:345' && spotOf('F@https://my.facerinna.com/index.html:12:345\nG') === 'page:12:345' && spotOf('') === '' && spotOf(undefined) === '');
  chk('a robot\'s engine is not a visitor\'s browser', notOurs(new TypeError('not a function')) && notOurs(new TypeError("cannot read property 'x' of undefined")) && ['a.b is not a function', "undefined is not a function (near '...x...')", "Cannot read property 'x' of undefined", "Cannot read properties of undefined (reading 'x')", 'can\'t access property "x", a is undefined'].every(m => !notOurs(new TypeError(m))));
  /* the database holds the same line by itself (migration 0068): what these make must pass it */
  const sql = fs.readFileSync(path.join(ROOT, 'app/supabase/migrations/0068_fx_faults_reminders.sql'), 'utf8'); chk('the database asks for the same shape', sql.includes("page ~ '^/[A-Za-z0-9/_:.-]{0,80}$'") && sql.includes("place ~ '^[A-Za-z0-9_.:-]{0,80}$'"));
  const long = whatOf(new TypeError('x '.repeat(400))); chk('...and never longer than it takes', long.length <= 160 && pageOf('/' + 'abc/'.repeat(60), '/portal').length <= 80);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { const f = decodeURIComponent(new URL(q.url, BASE).pathname), fp = path.join(ROOT, f === '/' ? 'index.html' : f); if (f === '/sw.js' || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(r); }).listen(PORT, '127.0.0.1');
const b = await chromium.launch();
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
async function open(url, init) {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }), faults = [], hits = [], errs = [];
  await c.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => { const u = r.request().url(), body = () => { try { return JSON.parse(r.request().postData() || '{}'); } catch { return {}; } };
    if (r.request().method() === 'POST' && /rpc\/fx_fault/.test(u)) { faults.push(body()); return r.fulfill({ status: 204, headers: cors }); }
    if (r.request().method() === 'POST' && /workers\.dev\/hit/.test(u)) { hits.push(body()); return r.fulfill({ status: 204, headers: cors }); }
    return r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cors }) : r.abort(); });
  await c.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); window.__FX_TELL = true; }); if (init) await c.addInitScript(init);
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(BASE + url, { waitUntil: 'load' }); await sleep(500); return { c, p, faults, hits, errs };
}

console.log('\na link that is shared, and a search engine');
{
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), meta = k => new RegExp(`<meta (?:property|name)="${k}" content="([^"]*)"`).exec(html)?.[1] ?? '';
  const img = meta('og:image'); const file = path.join(ROOT, new URL(img).pathname), buf = fs.readFileSync(file);
  chk('the picture is there, a JPEG under 300 KB (WhatsApp shows no bigger one)', img.startsWith('https://my.facerinna.com/') && buf[0] === 0xff && buf[1] === 0xd8 && buf.length < 300 * 1024, buf.length);
  const x = await open('/'); const size = await x.p.evaluate(async s => { const i = new Image(); i.src = s; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, new URL(img).pathname);
  chk('...in the size it is said to be', String(size) === [meta('og:image:width'), meta('og:image:height')].join() && String(size) === '1200,630', size);
  chk('it has a name, a sentence and an address, and no long dash', meta('og:title') === 'FACERINNA Malaysia | Dermatologist Care for Sensitive Skin' && html.includes(`<title>${meta('og:title')}</title>`) && meta('og:description') === meta('description') && meta('og:url') === 'https://my.facerinna.com/' && !/[\u2013\u2014]/.test(meta('description')) && /rel="canonical" href="https:\/\/my\.facerinna\.com\/"/.test(html));
  const facts = JSON.parse(await x.p.locator('script[type="application/ld+json"]').textContent()), org = facts['@graph'][0], names = org.hasOfferCatalog.itemListElement;
  chk('a search engine is told who we are and the names in the range, each with its picture', org.name === 'FACERINNA Malaysia' && names.length === 22 && names.every(n => n.name && fs.existsSync(path.join(ROOT, new URL(n.image).pathname))));
  const atOf = u => path.join(ROOT, new URL(u).pathname, 'index.html'), plain = t => t.replace(/&amp;/g, '&');
  chk('...and the address of its own page, which carries that name', names.every(n => plain(/<h1>([^<]+)<\/h1>/.exec(fs.readFileSync(atOf(n.url), 'utf8'))?.[1] ?? '') === n.name));
  chk('...and no price, rating or review: there is none', !/price|rating|review/i.test(JSON.stringify(facts)));
  chk('Google Search Console can still see that the site is ours', /<meta name="google-site-verification" content="[\w-]{43}">/.test(html.slice(0, html.indexOf('</head>'))));
  /* the watcher (uptime.yml) looks for these words on the live site: a page that loses them raises an alarm with nothing wrong */
  const watched = [...fs.readFileSync(path.join(ROOT, '.github/workflows/uptime.yml'), 'utf8').matchAll(/^\s*check 'https:\/\/[^/]+(\/[^']*)'((?: '[^']+')+)/gm)].map(m => [m[1], [...m[2].matchAll(/'([^']+)'/g)].map(w => w[1])]);
  chk('the watcher looks for words the pages still have', watched.length === 2 && watched.every(([at, words]) => { const page = fs.readFileSync(path.join(ROOT, at, 'index.html'), 'utf8'); return words.every(w => page.includes(w)); }), watched);
  const robots = fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8'), map = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8'), locs = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname);
  chk('the list of pages names pages that are there and may be found', locs.length >= 4 && locs.every(l => { const f = path.join(ROOT, l.endsWith('/') ? l + 'index.html' : l); return fs.existsSync(f) && !/name="robots" content="[^"]*noindex/.test(fs.readFileSync(f, 'utf8')); }) && robots.includes('Sitemap: https://my.facerinna.com/sitemap.xml'));
  chk('...and none that a search engine is asked to leave alone', robots.split('\n').filter(l => l.startsWith('Disallow: ')).every(l => l.length > 11 && !locs.some(p => p.startsWith(l.slice(10)))));
  chk('the pages for the counter, the admin and a letter’s link stay out of it', ['admin.html', 'scan.html', 'sign.html', 'confirm/index.html', 'unsubscribe/index.html', 'portal/index.html'].every(f => /noindex/.test(fs.readFileSync(path.join(ROOT, f), 'utf8'))));
  chk('the games and the papers for healthcare professionals are left out of a search', ['match-lab', 'facy-run', 'lucky-wheel', 'uv-card', 'tournament', 'pack-drop-4k'].every(f => /name="robots" content="noindex"/.test(fs.readFileSync(path.join(ROOT, f + '.html'), 'utf8'))) && ['medical-detailing-aid', 'clinic-partnership-brochure'].every(f => robots.includes(`Disallow: /${f}.pdf`)) && !/leaflet|docs\/lea-/.test(robots));

  /* the pages a search leads to: app/seo-pages.plugin.ts, from app/catalogue.ts */
  const pages = locs.filter(l => /^\/(products|questions|ms|zh)\//.test(l)).map(l => ({ l, h: fs.readFileSync(path.join(ROOT, l, 'index.html'), 'utf8') })), one = pages.filter(q => /\/products\/./.test(q.l)), words = h => h.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  chk('22 products, a list and the questions, in three languages', pages.length === 72 && one.length === 66, [pages.length, one.length]);
  chk('...no two with the same title or sentence', ['<title>', 'name="description" content="'].every(k => new Set(pages.map(q => q.h.split(k)[1].split(/[<"]/)[0])).size === pages.length));
  const alt = h => [...h.matchAll(/hreflang="([^"]+)" href="(https[^"]+)">/g)].map(m => [m[1], new URL(m[2]).pathname]);
  chk('...each names itself and the same page in the other languages, and they name it back', pages.every(q => { const a = alt(q.h).filter(m => m[0] !== 'x-default'); return q.h.includes(`rel="canonical" href="https://my.facerinna.com${q.l}"`) && a.length === 3 && a.some(m => m[1] === q.l) && a.every(m => alt(pages.find(o => o.l === m[1])?.h ?? '').some(b => b[1] === q.l)); }));
  const WARN = { en: 'Do not stay too long in the sun, even while using a sunscreen product.', ms: 'Jangan berada terlalu lama di bawah cahaya matahari', zh: '不要长时间暴露在阳光下' }, tongueOf = l => (l.startsWith('/ms/') ? 'ms' : l.startsWith('/zh/') ? 'zh' : 'en');
  chk('every sunscreen carries the warning the law asks for', one.filter(q => /sunscreen/.test(q.l)).length === 12 && one.filter(q => /sunscreen/.test(q.l)).every(q => q.h.includes(WARN[tongueOf(q.l)])));
  chk('every product has its results, its ingredients, its NPRA number and who certifies it halal', one.every(q => /class="card"/.test(q.h) && /AQUA/i.test(q.h) && /NOT\d{9}K/.test(q.h) && /BPJPH/.test(q.h)), one.filter(q => !(/class="card"/.test(q.h) && /AQUA/i.test(q.h) && /NOT\d{9}K/.test(q.h))).map(q => q.l));
  const RISK = /\b(treats?|treatment|heals?|cures?|inflam\w*|melanin|collagen|eczema|melasma|papules?|safe|sunblock|waterproof|clinically proven|dermatologist (approved|recommended|involved)|SGS|Equilab|Bureau|Skinproof|INBIOSIS|SPF (5[1-9]|[6-9]\d))\b|\b(merawat|rawatan?|menyembuh\w*|kalis air|selamat)\b|治疗|治愈|消炎|安全|防水/i;
  chk('...and nothing the cosmetic rules do not allow, in any of the three languages', pages.every(q => !RISK.test(words(q.h) + q.h.split('name="description" content="')[1].split('"')[0])), pages.map(q => [q.l, RISK.exec(words(q.h))?.[0]]).filter(q => q[1]).slice(0, 6));
  await x.p.evaluate(() => window.openClin('2% Salicylic Acid Acne Serum')); const to = await x.p.getAttribute('#cpanel [data-page]', 'href'); chk('the popup of a product leads to its page', to === 'products/2-salicylic-acid-acne-serum/', to); await x.c.close();
  const m = await open('/', () => { try { localStorage.setItem('fx.portal.lang', 'ms'); } catch { /* no storage */ } }); await m.p.evaluate(() => window.openClin('2% Salicylic Acid Acne Serum'));
  chk('...and in Bahasa Malaysia to the one in Bahasa Malaysia, as the footer does', await m.p.getAttribute('#cpanel [data-page]', 'href') === 'ms/products/2-salicylic-acid-acne-serum/' && String(await m.p.locator('footer a[data-tongue]').evaluateAll(l => l.map(a => a.getAttribute('href')))) === 'ms/,ms/questions/'); await m.c.close();
}

console.log('\nwhich products are opened');
{
  const x = await open('/'); await until(() => x.hits.length); chk('the page itself is counted once', x.hits.length === 1 && x.hits[0].p === '/', x.hits);
  const names = await x.p.evaluate(() => [...document.querySelectorAll('[data-name]')].map(e => e.dataset.name)); const show = n => x.p.evaluate(v => { window.openClin(v); window.closeClin(); }, n);
  await show('2% Salicylic Acid Acne Serum'); await show('2% Salicylic Acid Acne Serum'); await show('Retinol Anti-Aging Serum'); await until(() => x.hits.length >= 3); await sleep(200);
  chk('a product is counted when its window opens, once however often', JSON.stringify(x.hits.slice(1).map(h => h.p)) === JSON.stringify(['/product/2-salicylic-acid-acne-serum', '/product/retinol-anti-aging-serum']), x.hits);
  chk('...with nothing else sent', x.hits.every(h => Object.keys(h).sort().join() === 'p,r'), names.length); chk('no errors', x.errs.length === 0 && x.faults.length === 0, [x.errs, x.faults]); await x.c.close();
}

console.log('\na fault of the main page');
{
  /* nobody has to remember the fine print on 1 January: it has the year of the visitor's own calendar, in every language */
  const later = l => `(() => { const D = Date; window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super('2031-02-03T04:00:00Z'); } static now() { return D.parse('2031-02-03T04:00:00Z'); } }; localStorage.setItem('fx.portal.lang', '${l}'); })()`;
  const fine = await Promise.all(['en', 'ms', 'zh'].map(async l => { const y = await open('/', later(l)); await sleep(500); const t = await y.p.textContent('.fine-c'); await y.c.close(); return t; }));
  chk('the fine print has this year, and is in the visitor\'s language', fine.every(t => t.startsWith('© 2031 FACERINNA') && /202401036836 \(1582683-K\)/.test(t)) && /Dibuat untuk/.test(fine[1]) && /东南亚/.test(fine[2]), fine);
  /* a part of the page that does not start is caught by the page itself: its place comes from the error's own trail */
  const lost = () => { document.createDocumentFragment = undefined; }, robot = () => { document.createDocumentFragment = () => { throw new TypeError('not a function'); }; };
  const [m, z] = await Promise.all([open('/', lost), open('/', robot)]); await until(() => m.faults.length > 0); await sleep(300);
  chk('a part that does not start is told with its place in the page', m.faults.length > 0 && m.faults.every(f => f.p_page === '/' && /^TypeError: /.test(f.p_what) && /^page:\d+:\d+$/.test(f.p_place)), m.faults);
  chk('...and a robot that cannot run the page raises no alarm', z.faults.length === 0, z.faults); await m.c.close(); await z.c.close();
  const x = await open('/?ref=siti@test.invalid'); await x.p.evaluate(() => { const s = document.createElement('script'); s.textContent = 'setTimeout(() => { null.siti; }, 0); setTimeout(() => { null.siti; }, 50); setTimeout(() => { throw new Error("Siti Ali 0123456789"); }, 90);'; document.head.append(s); }); await until(() => x.faults.length >= 2); await sleep(200);
  chk('it is told, the page and the engine’s words, and nothing of what was in the address or the message', x.faults.length >= 2 && x.faults.every(f => f.p_page === '/' && f.p_kind === 'script') && /^TypeError: Cannot read/.test(x.faults[0].p_what) && !/test\.invalid|Siti|0123/.test(JSON.stringify(x.faults)), x.faults);
  await x.p.evaluate(() => { for (let i = 0; i < 40; i++) setTimeout(new Function('null.' + 'abcdefghij'[i % 10] + 'x' + 'klmnopqrst'[Math.floor(i / 10)]), 0); }); await sleep(500); chk('five at most in one visit', x.faults.length <= 5, x.faults.length); await x.c.close();
}
console.log('\nthe portal runs its own files only, and is nobody else’s page');
{
  const c = await b.newContext({ serviceWorkers: 'block' }); await c.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, r => r.abort()); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/portal/index.html#/login', { waitUntil: 'load' }); await until(() => p.locator('input[type=password]').count().then(n => n > 0));
  const ran = await p.evaluate(async () => { const said = []; document.addEventListener('securitypolicyviolation', e => said.push(e.effectiveDirective)); window.__ran = 0;
    const box = document.createElement('div'); box.innerHTML = '<img src="data:image/png;base64,x" onerror="window.__ran++"><svg onload="window.__ran++"></svg>'; document.body.append(box);
    const s = document.createElement('script'); s.textContent = 'window.__ran++'; document.head.append(s); const o = document.createElement('script'); o.src = 'https://elsewhere.invalid/x.js'; document.head.append(o); const u = document.createElement('base'); u.href = 'https://elsewhere.invalid/'; document.head.append(u);
    await new Promise(r => setTimeout(r, 600)); return { ran: window.__ran, said: [...new Set(said)], base: document.baseURI.startsWith(location.origin) }; });
  chk('words that got into the page as markup start nothing, from here or from elsewhere', ran.ran === 0 && ran.base && ran.said.some(d => /script-src/.test(d)), ran); chk('...and the log in page itself works', errs.length === 0, errs);
  /* the same portal inside a page with another address */
  const trap = http.createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(`<!doctype html><iframe id="a" src="${BASE}/portal/index.html#/login" width="600" height="600"></iframe><iframe id="b" src="${BASE}/admin.html" width="600" height="600"></iframe>`); }); await new Promise(r => trap.listen(PORT + 1, '127.0.0.1', r));
  const q = await c.newPage(); await q.goto('http://127.0.0.1:' + (PORT + 1) + '/', { waitUntil: 'load' }); await until(() => q.frameLocator('#a').locator('a').count().then(n => n > 0)); await sleep(400);
  chk('inside somebody else’s page the portal shows a way to itself and nothing to press', await q.frameLocator('#a').locator('input, button').count() === 0 && await q.frameLocator('#a').locator('a').count() === 1, await q.frameLocator('#a').locator('body').innerHTML());
  chk('...and the booth admin shows nothing', await q.frameLocator('#b').locator('body').isVisible() === false);
  const w = await c.newPage(); await w.goto(BASE + '/portal/frame.html'); await w.evaluate(() => window.postMessage('<p id="x">x</p>', '*')); await sleep(200); chk('the empty page for the benchmark takes nothing when it is opened by itself', await w.locator('#x').count() === 0); await c.close(); trap.close();
}

await b.close(); srv.close(); console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
