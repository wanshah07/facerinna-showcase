/* The main page on a phone (app/src/home/phone.ts): the same parts in the same order, short enough to scroll through.

   Opened at phone widths with settings like the live ones, and with the page's own; pressed the way a visitor does. A wider screen and
   the slides must show none of it. Needs the build (npm run build in app). */
import pkg from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './paths.mjs';
const { chromium } = pkg;
const PORT = Number(process.env.TEST_PORT || 8341) + 40, BASE = 'http://127.0.0.1:' + PORT;
let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms)); const until = async (f, ms = 6000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(80)) if (await f().catch(() => false)) return true; return false; };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((req, res) => { const f = decodeURIComponent(new URL(req.url, BASE).pathname), fp = path.join(ROOT, f === '/' ? 'index.html' : f); if (f === '/sw.js' || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': TYPES[path.extname(fp)] || 'application/octet-stream' }); res.end(fs.readFileSync(fp)); }).listen(PORT, '127.0.0.1');
const b = await chromium.launch();
const LIVE = { range: { lookbook: false, hideGrid: true, eyebrow: 'The Full Range · 7 Series · 3 Products' }, footer: { phone: '+60 3-0000 0000', email: 'test@example.com', address: '1 Test Road,\nTest Town' } };
async function open({ w = 390, h = 844, set = LIVE, lang = '', hash = '', motion = 'no-preference', late = 0 } = {}) {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 641, hasTouch: w < 641, reducedMotion: motion, serviceWorkers: 'block' }); if (lang) await c.addInitScript(l => localStorage.setItem('fx.portal.lang', l), lang);
  await c.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => (/rest\/v1\/fx_site/.test(r.request().url()) && set ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: JSON.stringify(Object.entries(set).map(([key, data]) => ({ key, data }))) }) : r.abort()));
  if (late) { const api = BASE + '/api'; await c.addInitScript(a => { window.__BOOTH_API = a; }, api); await c.route(api, async r => { await sleep(late); await r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ok: true, settings: { page_mode: 'open', welcome: 'hide', games_off: '' }, section_states: ['qrcore', 'talk', 'game'].map(id => ({ id, label: id, mode: 'hidden', message: '' })), builtin_off: [], documents: [], media: [], segments: [], gift_needs: {} }) }).catch(() => {}); }); }
  const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(`${BASE}/index.html?${set ? 'site=1' : ''}${hash}`, { waitUntil: 'load' }); if (w < 641) await until(() => p.locator('.ph-range .ph-card').count().then(n => n > 0)); await sleep(700);
  const x = { c, p, errs, txt: s => p.locator(s).first().innerText().catch(() => ''), seen: s => p.locator(s).first().isVisible(), n: s => p.locator(s).count(), top: id => p.evaluate(i => Math.round(document.getElementById(i).getBoundingClientRect().top), id) };
  x.size = () => p.evaluate(() => ({ screens: (document.documentElement.scrollHeight - ['qrcore', 'talk', 'game'].reduce((n, id) => n + document.getElementById(id).offsetHeight, 0)) / innerHeight,   /* the booth's own sections show only while a booth is on */
     over: document.documentElement.scrollWidth - innerWidth })); return x;
}
const shot = async (x, n, full) => { if (process.env.SHOTS) await x.p.screenshot({ path: process.env.SHOTS + n + '.png', fullPage: !!full }); };

console.log('the main page on a phone: short, and nothing lost');
let x = await open(); let s = await x.size(); chk('it is five screens at most (it was fourteen)', s.screens <= 5 && s.over <= 0, s);
const order = await x.p.evaluate(() => [...document.querySelectorAll('#pageMain > section')].filter(e => e.offsetHeight).map(e => e.id)); chk('the parts stand in the order they always had', ['top', 'range', 'evidence', 'gallery', 'clinic', 'contact'].every((id, i, l) => i === 0 || order.indexOf(id) > order.indexOf(l[i - 1])), order);
chk('the hero products come first, under their own heading', /four every\s+dermatologist/i.test(await x.txt('.ph-title')) && await x.n('.ph-card') === 4 && await x.p.getAttribute('.ph-chip', 'aria-pressed') === 'true');
const count = await x.p.evaluate(() => [window.PRODUCTS.length, window.SERIES.length]); chk('the line above counts the products there are, whatever number was typed', new RegExp(`${count[1]} Series · ${count[0]} Products`, 'i').test(await x.txt('.ph-range .eyebrow')), await x.txt('.ph-range .eyebrow'));
await x.p.locator('.ph-chip', { hasText: 'All series' }).tap(); chk('"All series" holds every product', await x.n('.ph-card') === count[0] && /layer-able routine/.test(await x.txt('.ph-title')), await x.n('.ph-card'));
await x.p.locator('.ph-chip', { hasText: 'Retinol' }).tap(); const ret = await x.p.evaluate(() => [window.PRODUCTS.filter(p => p.cat === 'Retinol').map(p => p.name).join('|'), [...document.querySelectorAll('.ph-card b')].map(e => e.textContent).join('|'), window.SERIES.find(s => s.key === 'Retinol').desc, document.querySelector('.ph-title').textContent]);
chk('a series shows its own products, under what it is for', ret[0] === ret[1] && ret[2] === ret[3], ret); chk('...and one button is pressed', await x.n('.ph-chip[aria-pressed="true"]') === 1);
await x.p.locator('.ph-chip').first().tap(); await x.p.locator('.ph-card').first().tap(); await until(() => x.seen('#cmodal.open .chead')); const sheet = await x.txt('#cpanel'); await shot(x, 'ph-sheet');
chk('a product opens its clinical data sheet, with what its hero card said', /Clinical Data Sheet/i.test(sheet) && /Measured in vivo at 63\.8/.test(sheet) && /Five UV filters/.test(sheet) && /Melanin −11\.1%/.test(sheet), sheet.slice(0, 200)); await x.p.click('#cmClose');
chk('a row runs to both edges, and swipes without moving the page', await x.p.evaluate(() => [...document.querySelectorAll('.ph-chips,.ph-cards,#fanLayout')].every(e => { const r = e.getBoundingClientRect(); return Math.abs(r.left) < 1 && Math.abs(r.right - innerWidth) < 1 && e.scrollWidth > e.clientWidth && e.scrollLeft === 0; })), await x.p.evaluate(() => [...document.querySelectorAll('.ph-chips,.ph-cards,#fanLayout')].map(e => [e.className, e.getBoundingClientRect().left, e.getBoundingClientRect().right, e.scrollLeft])));
await x.p.evaluate(() => document.getElementById('evidence').scrollIntoView({ behavior: 'instant' })); await sleep(900); await shot(x, 'ph-evidence');
chk('the tests are five closed lines', await x.n('.ph-h button[aria-expanded="false"]') === 5 && !await x.seen('#ba')); await x.p.locator('.ph-h button').first().tap(); await sleep(150); await x.p.locator('#ba').scrollIntoViewIfNeeded(); await sleep(500); const ba = await x.p.locator('#ba').boundingBox();
chk('...before and after opens with its slider', ba?.width > 250 && await x.p.getAttribute('.ph-h button', 'aria-expanded') === 'true', ba); await x.p.mouse.click(ba.x + ba.width * .8, ba.y + 60); chk('...which slides', await x.p.evaluate(() => parseFloat(document.getElementById('baTop').style.width)) > 70);
await x.p.locator('.ph-h button').nth(2).tap(); chk('...and a test opens its words', /mean SPF 63\.8/.test(await x.txt('.ev-card.open .ph-in p'))); await x.p.locator('.ph-h button').nth(2).tap(); chk('...and closes', await x.n('.ev-card.open') === 0);
await x.p.locator('.ph-poster').first().scrollIntoViewIfNeeded(); await x.p.locator('.ph-poster').first().tap(); chk('the study posters are in the row of documents, and open in their reader', await x.n('.ph-poster') === 2 && await until(() => x.seen('#pubReader')) && !await x.seen('#publications'));
await x.p.evaluate(() => window.__pub.close()); await sleep(200); await x.p.locator('.fan-card').first().tap(); chk('...and a document opens as a book', await until(() => x.seen('#bookModal'))); await x.p.keyboard.press('Escape');
chk('the clinic card keeps its offer and its buttons', /RM1,047/.test(await x.txt('#clinic .offer')) && await x.seen('#flyerView') && await x.seen('#clinic a[download]'));
chk('the message form waits', !await x.seen('#ctForm')); await x.p.locator('.ph-write').tap(); await sleep(500); chk('...opens when asked, ready to type', await x.seen('#ctForm') && await x.p.evaluate(() => document.activeElement.id) === 'ctName'); await shot(x, 'ph-form');
chk('...in letters a phone does not zoom into', await x.p.evaluate(() => [...document.querySelectorAll('#ctForm input,#ctForm textarea')].every(e => parseFloat(getComputedStyle(e).fontSize) >= 16)));
await x.p.fill('#ctName', 'Test'); await x.p.fill('#ctEmail', 'a@example.com'); await x.p.fill('#ctMsg', 'Hello'); await x.p.evaluate(() => document.getElementById('ctForm').requestSubmit()).catch(() => {}); await sleep(200);
chk('contact shows the phone, mail and address an editor wrote for the footer, and writes to that mail', /3-0000 0000/.test(await x.txt('.ct-links')) && /test@example\.com/.test(await x.txt('.ct-links')) && /1 Test Road, Test Town/.test(await x.txt('.ct-links')) && /^mailto:test@example\.com/.test(await x.p.evaluate(() => window.__ctLast || '')), await x.txt('.ct-links'));
chk('...so the footer does not say them again', !await x.seen('.f-contact') && await x.seen('.footer a[href="portal/#/login"]') && await x.seen('.footer a[href="events/"]') && await x.seen('.footer-soc a')); chk('no errors', !x.errs.length, x.errs); await x.c.close();

/* links to a part that now stands inside another */
x = await open({ motion: 'reduce' }); await x.p.locator('.ph-chip', { hasText: 'Retinol' }).tap(); await x.p.evaluate(() => scrollTo(0, 2600)); await x.p.locator('#burger').tap(); await sleep(250); await x.p.locator('#navLinks a[href="#heroes"]').tap(); await sleep(900);
chk('"Hero Products" in the menu lands on the products, with the heroes chosen', Math.abs(await x.top('range') - 72) < 40 && await x.n('.ph-card') === 4, await x.top('range')); await x.c.close();
x = await open({ hash: '#heroes' }); await sleep(1300); chk('a shared link to #heroes lands there too', Math.abs(await x.top('range') - 72) < 40, await x.top('range')); await x.c.close();
x = await open({ hash: '#publications' }); await sleep(1300); chk('...and one to #publications lands on the documents', Math.abs(await x.top('gallery') - 72) < 40, await x.top('gallery')); await x.c.close();

/* the booth's settings come late on a first visit, and hold the page back until then: a shared link still lands, on a phone and a desk */
for (const [hash, id, w, ms] of [['#heroes', 'range', 390, 2400], ['#clinic', 'clinic', 390, 2400], ['#heroes', 'range', 390, 4200], ['#clinic', 'clinic', 1366, 2400]]) { x = await open({ hash, w, late: ms }); await sleep(ms + 3200); chk(`${w} px, settings after ${ms / 1000} s: a shared link to ${hash} lands`, Math.abs(await x.top(id) - 72) < 45, await x.top(id)); await x.c.close(); }
x = await open({ hash: '#clinic', late: 2400 }); await x.p.evaluate(() => dispatchEvent(new Event('touchmove'))); await sleep(5000); chk('...but a visitor who has begun to scroll is not moved', await x.p.evaluate(() => scrollY) === 0, await x.p.evaluate(() => scrollY)); await x.c.close();

/* what an editor switched off stays off */
x = await open({ set: { ...LIVE, heroes: { hidden: true } } }); chk('hero products taken off the page are not in the row', await x.n('.ph-card') === count[0] && !/Hero Products/.test(await x.txt('.ph-chips'))); await x.c.close();
x = await open({ set: { ...LIVE, range: { ...LIVE.range, hidden: true } } }); chk('the range taken off leaves the four heroes, with no series buttons', await x.n('.ph-card') === 4 && await x.seen('#heroes .ph-card') && await x.n('.ph-chip') === 0 && !await x.seen('#range')); await x.c.close();
x = await open({ set: { ...LIVE, gallery: { hidden: true } } }); chk('the gallery taken off leaves the publications where they were', await x.seen('#publications') && !await x.seen('#gallery')); await x.c.close();

/* every phone, and what is not a phone */
for (const [w, h] of [[320, 568], [360, 740], [412, 915], [430, 932], [640, 960]]) { x = await open({ w, h }); s = await x.size(); const small = await x.p.evaluate(() => [...document.querySelectorAll('.ph-chip,.ph-card,.ph-h button,.ph-write,#clinic .btn,.ct-links a')].filter(e => e.offsetHeight && e.offsetHeight < 44).map(e => e.textContent.trim().slice(0, 20) + e.offsetHeight)); chk(`${w} px: nothing runs off the side, and every button is large enough`, s.over <= 0 && !small.length && s.screens < (h < 600 ? 8 : 5.7), [s, small]); if (w === 320) await shot(x, 'ph-320', true); await x.c.close(); }
for (const w of [641, 820, 1366]) { x = await open({ w, h: 900 }); chk(`${w} px keeps the page as it was`, !await x.p.evaluate(() => [...document.querySelectorAll('.ph-only')].some(e => e.offsetHeight)) && await x.seen('#heroProducts') && await x.seen('#publications') && await x.seen('#ctForm') && await x.seen('.ev-card h4') && await x.seen('.f-contact')); await x.c.close(); }
x = await open({ w: 390 }); await x.p.setViewportSize({ width: 900, height: 700 }); await sleep(400); chk('turned wide, the full page is there at once', await x.seen('#heroProducts') && !await x.seen('.ph-range')); await x.p.setViewportSize({ width: 390, height: 844 }); await sleep(400); chk('...and turned back, the short one', await x.seen('.ph-range') && !await x.seen('#heroProducts'));
await x.p.evaluate(() => window.__deck.on('v')); await sleep(500); chk('the slides, on a phone as anywhere, are the full page', await x.seen('#heroProducts') && !await x.p.evaluate(() => [...document.querySelectorAll('.ph-only')].some(e => e.offsetHeight))); await x.c.close();

/* the page's own settings, and the other two languages */
x = await open({ set: null }); chk('with nothing set in the portal it is the same row', await x.n('.ph-chip') === 2 + count[1] && !await x.seen('.series-slide')); await x.c.close();
for (const [lang, re] of [['ms', /Tulis mesej/], ['zh', /写信息/]]) { x = await open({ lang }); const t = await x.p.evaluate(() => [...document.querySelectorAll('.ph-range .eyebrow,.ph-title,.ph-chip,.ph-h span,.ph-poster b,.ph-write')].map(e => e.textContent.trim())); await x.p.locator('.ph-chip', { hasText: '20' }).or(x.p.locator('.ph-chip').nth(1)).first().tap(); const left = [...t, await x.txt('.ph-title')].filter(v => /\b(the|and|before|products|series|write|patch|efficacy|range|routine)\b/i.test(v)); chk(`in ${lang} its words are translated`, re.test(t.join(' ')) && !left.length, left); await shot(x, 'ph-' + lang); await x.c.close(); }
await b.close(); srv.close(); console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
