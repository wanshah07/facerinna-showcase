// @ts-nocheck
/* The main page's editable sections (see src/site/schema.ts and the portal's admin/site).

   Before the page's own scripts run, this reads the sections an editor has switched on and keeps them in
   window.__FX_SITE. main.ts then swaps its lists (products, series, hero products, gallery) for the saved
   ones, and applyText() fills the headings marked data-site="section.field" in home/page.html.

   Nothing saved, nothing switched on, offline, or the database slow to answer: the page is exactly what its
   own code says. A visitor waits at most WAIT ms on a first visit; after that a copy is kept in the browser
   for TEN minutes and refreshed behind the page. The portal clears that copy when it saves, so an editor
   sees a change on their next load. */
import { cleanSection, safeUrl, AFTER } from '../site/schema';
import { lang, say as inLang, dateLocale } from './lang';

export const DB = 'https://hjnqcunyjfnpnunkiacw.supabase.co';
export const KEY = 'sb_publishable_-54D0iRJs5X7LtEgDHM8sw_UARijlyf';   // publishable: reads only what is live
const CACHE = 'fx.site.v1', PREVIEW = 'fx.site.preview';
const WAIT = 1500, TEN = 10 * 60 * 1000;

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};

function clean(rows) {
  const out = {};
  for (const [k, v] of Object.entries(rows || {})) out[k] = cleanSection(k, v);
  return out;
}

async function fetchLive() {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(DB + '/rest/v1/fx_site?select=key,data&live=eq.true', { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY }, signal: ctl.signal });
    if (!r.ok) throw new Error('site ' + r.status);
    const rows = await r.json(); const data = {};
    for (const row of rows) data[row.key] = row.data;
    store.set(CACHE, { at: Date.now(), data });
    return data;
  } finally { clearTimeout(t); }
}

/** Resolves when the page may go on. Never rejects. */
export function loadSite() {
  const preview = /[?&]site-preview\b/.test(location.search) ? store.get(PREVIEW) : null;
  // A copy of this page opened from a file or a test server does not ask the database unless told to.
  const ask = location.protocol === 'https:' || /[?&]site=1\b/.test(location.search);
  const done = data => { window.__FX_SITE = clean({ ...(data || {}), ...(preview || {}) }); };
  const cached = store.get(CACHE);
  if (!ask) { done(null); return Promise.resolve(); }
  if (cached && Date.now() - cached.at < TEN) { done(cached.data); fetchLive().catch(() => {}); return Promise.resolve(); }
  return new Promise(resolve => {
    let over = false;
    const finish = data => { if (over) return; over = true; done(data); resolve(); };
    setTimeout(() => finish(cached && cached.data), WAIT);
    fetchLive().then(finish, () => finish(cached && cached.data));
  });
}

export const site = key => (window.__FX_SITE && window.__FX_SITE[key]) || {};

/* Words go into the page's markup (template strings), so the few characters that could open a tag or end
   an attribute are taken out. Everything else is shown as typed. */
const tame = s => String(s).replace(/[<>]/g, '').replace(/"/g, '”');
const tameRow = o => { const r = {}; for (const [k, v] of Object.entries(o)) r[k] = typeof v === 'string' ? (k === 'img' || k === 'url' || k === 'cover' ? v : tame(v)) : Array.isArray(v) ? v.map(x => typeof x === 'string' ? tame(x) : x) : v; return r; };

/** Swap the contents of one of the page's own lists for the saved one, in place (the array stays the same
    object, so everything holding it sees the change). `merge` lets a saved row keep what only the page has. */
export function siteList(arr, key, field, merge) {
  const rows = site(key)[field];
  if (!Array.isArray(rows) || !rows.length) return arr;
  // a row switched to hidden in the portal stays saved but is left off the page
  const next = rows.filter(r => r && r.off !== true).map(r => { const row = tameRow(r); return merge ? merge(row) : row; }).filter(Boolean);
  arr.splice(0, arr.length, ...next);
  return arr;
}

/* A result is never shortened on its way to the page: "P < 0.01" and ">85%" keep their signs, written so that no markup can come of them. */
const written = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const writtenRow = o => { const r = {}; for (const [k, v] of Object.entries(o)) r[k] = k === 'name' && 'studies' in o ? tame(v) : typeof v === 'string' ? written(v) : Array.isArray(v) ? v.map(x => (typeof x === 'string' ? written(x) : x)) : v; return r; };
/** The clinical data sheets and the ingredients an editor saved, in the shape the page's own have: CLIN[name].studies, INCI[name].
    The saved list is the whole list: a product or a study that was taken out or hidden there is not on the page. */
export function siteSheets(clin, inci) {
  const rows = site('sheets').sheets; if (!Array.isArray(rows) || !rows.length) return;
  for (const o of [clin, inci]) for (const k of Object.keys(o)) delete o[k];
  const some = l => (Array.isArray(l) && l.length ? l : undefined), num = v => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  const on = l => (Array.isArray(l) ? l.filter(x => x && x.off !== true).map(writtenRow) : []);
  for (const r of on(rows)) {
    if (!r.name) continue;
    const studies = on(r.studies).filter(s => s.title).map(s => ({ ...s, pdf: safeUrl(s.pdf), doc: undefined, metrics: some(on(s.metrics).filter(m => m.name && num(m.value) !== undefined).map(m => [m.name, m.value])), stats: some(on(s.stats).filter(x => x.big).map(x => [x.big, x.label || ''])),
      target: num(s.target), achieved: num(s.achieved), tps: some(s.tps), notes: some(s.notes), selfEval: some(s.selfEval) }));
    if (studies.length) clin[r.name] = { studies };
    if (r.inci) inci[r.name] = { not: r.not || '', actives: String(r.actives || ''), inci: r.inci };
  }
}

const norm = s => String(s).replace(/\s+/g, ' ').trim();

function setText(el, v) {
  // An untouched default keeps the page's own markup (its bold, its line breaks).
  if (norm(el.textContent) === norm(v)) return;
  const lines = String(v).split('\n');
  el.textContent = '';
  lines.forEach((l, i) => { if (i) el.appendChild(document.createElement('br')); el.appendChild(document.createTextNode(l)); });
}

/* The Subscribe box. The address goes to one function of the portal's database, which checks it and answers the
   same whether it is new or already there; only admins can read the list. Messages are set as text, never markup. */
function subscribeForm() {
  const form = document.getElementById('subForm'); if (!form || form.dataset.on) return; form.dataset.on = '1';
  const mail = document.getElementById('subEmail'), agree = document.getElementById('subAgree'), go = document.getElementById('subGo'), out = document.getElementById('subSay');
  const box = document.getElementById('subscribe'), open = document.getElementById('subOpen'), fields = document.getElementById('subFields');
  const say = (t, bad) => { out.textContent = t; out.classList.toggle('bad', !!bad); };
  /* the button opens into the capsule: the e-mail box, its arrow and the consent tick */
  open.addEventListener('click', () => { fields.hidden = false; open.hidden = true; open.setAttribute('aria-expanded', 'true'); box.classList.add('open'); mail.focus({ preventScroll: true }); });
  /* on the list: the capsule goes, the thanks stay, and the envelope is sealed */
  const thank = (t = 'Thank you. You are on the list.') => { say(inLang(t)); form.reset(); fields.hidden = true; box.classList.remove('open'); box.classList.add('done'); };
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const email = mail.value.trim().toLowerCase();
    if (!/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/.test(email)) { say(inLang('Please enter your e-mail address.'), true); mail.focus(); return; }
    if (!agree.checked) { say(inLang('Please tick the box to agree first.'), true); agree.focus(); return; }
    if (document.getElementById('subWeb').value) { thank(); return; }
    go.disabled = true; say(inLang('One moment…'));
    try {
      const base = typeof window.__PORTAL_DB === 'string' ? window.__PORTAL_DB : DB;
      const r = await fetch(base + '/rest/v1/rpc/fx_subscribe', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_email: email, p_lang: lang() !== 'en' ? lang() : /^ms\b/i.test(navigator.language || '') ? 'ms' : 'en', p_agreed: true }) });
      if (r.ok) {
        /* the address counts once its owner has pressed Confirm in the mail this asks for (fx-mail, news.ask). The answer is the same for an
           address that is already on the list. A mail function from before that knows no such thing: then the address is on the list at once. */
        const c = await fetch(base + '/functions/v1/fx-mail', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'news.ask', email }) });
        const j = await c.json().catch(() => ({}));
        if (c.ok && j.confirm === true) thank('Almost done. Open the e-mail we have just sent you and press Confirm.');
        else if ((c.ok && j.confirm === false) || c.status === 401) thank();
        else say(inLang('We could not send the e-mail to confirm your address. Please try again in ten minutes.'), true);
      }
      else { const j = await r.json().catch(() => ({})); say(r.status === 400 && j && typeof j.message === 'string' && j.message.length < 120 ? j.message : inLang('That did not work just now. Please try again later.'), true); }
    } catch (err) { say(inLang('That did not work just now. Please check your connection and try again.'), true); }
    go.disabled = false;
  });
}

/* What people say. Only testimonials an admin approved in the portal are read, through one function of the portal's
   database that hands out what is safe to show (stars, words, the name as the person chose it, product, month):
   never who wrote it. The average and the count come from the database, over every approved testimonial, and are
   never worked out or padded here. None approved, or no answer: the section stays off. Everything is set as text. */
const TM_FIRST = 6;
function testimonials(on) {
  const sec = document.getElementById('testimonials'); if (!sec || !on || sec.dataset.on) return; sec.dataset.on = '1';
  const base = typeof window.__PORTAL_DB === 'string' ? window.__PORTAL_DB : DB;
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
  fetch(base + '/rest/v1/rpc/fx_testimonials_public', { method: 'POST', signal: ctl.signal,
    headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_limit: 24 }) })
    .then(r => (r.ok ? r.json() : null)).then(j => drawTestimonials(sec, j)).catch(() => {}).finally(() => clearTimeout(t));
}
function tmStars(n) {
  const s = document.createElement('span'); s.className = 'tm-stars'; s.setAttribute('role', 'img'); s.setAttribute('aria-label', inLang(n + ' out of 5 stars'));
  for (let i = 1; i <= 5; i++) { const x = document.createElement('span'); x.setAttribute('aria-hidden', 'true'); x.textContent = '★'; if (i <= n) x.className = 'on'; s.appendChild(x); }
  return s;
}
function drawTestimonials(sec, j) {
  const grid = document.getElementById('tmGrid'), avg = document.getElementById('tmAvg'), more = document.getElementById('tmMore');
  const str = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
  const items = (j && Array.isArray(j.items) ? j.items : [])
    .map(r => ({ rating: Math.round(Number(r && r.rating)), body: str(r && r.body, 600).trim(), name: str(r && r.name, 80).trim(), product: str(r && r.product, 120).trim(), month: str(r && r.month, 7) }))
    .filter(r => r.body && r.rating >= 1 && r.rating <= 5);
  const count = Math.round(Number(j && j.count)), mean = j && j.average != null ? Number(j.average) : NaN;
  if (!grid || !items.length || !(count >= items.length)) return;
  grid.textContent = '';
  items.forEach((r, i) => {
    const li = document.createElement('li'); li.className = 'tm-card'; if (i >= TM_FIRST) li.hidden = true;
    li.appendChild(tmStars(r.rating));
    const p = document.createElement('p'); p.className = 'tm-body'; p.setAttribute('translate', 'no'); p.textContent = r.body; li.appendChild(p);
    const by = document.createElement('p'); by.className = 'tm-by';
    const who = document.createElement('b'); if (r.name) { who.setAttribute('translate', 'no'); who.textContent = r.name; } else who.textContent = inLang('Anonymous'); by.appendChild(who);
    const m = /^(\d{4})-(\d{2})$/.exec(r.month);
    const when = m ? new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' }) : '';
    for (const bit of [r.product, when]) if (bit) by.appendChild(document.createTextNode(' · ' + bit));
    li.appendChild(by); grid.appendChild(li);
  });
  if (avg && mean >= 1 && mean <= 5) {
    avg.textContent = ''; avg.appendChild(tmStars(Math.round(mean)));
    const fig = document.createElement('span'); fig.textContent = inLang(mean.toFixed(1) + ' out of 5'); avg.appendChild(fig);
    const n = document.createElement('small'); n.textContent = inLang('from ' + count + (count === 1 ? ' testimonial' : ' testimonials')); avg.appendChild(n);
    avg.hidden = false;
  }
  if (more) {
    more.hidden = items.length <= TM_FIRST;
    more.onclick = () => { grid.querySelectorAll('.tm-card[hidden]').forEach(li => { li.hidden = false; }); more.hidden = true; };
  }
  sec.hidden = false;
}

/* A heading or line of a section: the version the editor wrote for the visitor's language when there is one
   (data.tr.ms / data.tr.zh, see schema.ts), otherwise the field as the editor wrote it. */
function words(sec, k) {
  const l = lang(); const own = l !== 'en' && sec && sec.tr && sec.tr[l] && sec.tr[l][k];
  return typeof own === 'string' && own.trim() ? own : sec && sec[k];
}

/** Headings, lines, hidden sections, the footer's contact and any extra sections. */
export function applyText() {
  const all = window.__FX_SITE || {};
  document.querySelectorAll('[data-site]').forEach(el => {
    const [sec, k] = el.dataset.site.split('.');
    const v = words(all[sec], k);
    if (typeof v === 'string' && v.trim()) setText(el, v);
  });
  document.querySelectorAll('[data-site-marquee]').forEach(el => {
    const v = words(site('hero'), 'marquee');
    if (typeof v === 'string' && v.trim()) [...el.children].forEach(c => { c.textContent = v; });
  });
  const f = site('footer');
  const tel = document.querySelector('[data-site-tel]');
  if (tel && f.phone) { tel.textContent = f.phone; tel.href = 'tel:' + f.phone.replace(/[^\d+]/g, ''); }
  const mail = document.querySelector('[data-site-mail]');
  if (mail && f.email && /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(f.email)) { mail.textContent = f.email; mail.href = 'mailto:' + f.email; }

  /* the contact section shows the same address, phone and mail as the footer: one place to change them */
  const ct = (sel: string, v: string, href?: string) => { const a = document.querySelector(sel) as HTMLAnchorElement | null; const t = a?.querySelector('span:last-child'); if (!a || !t || !v) return; t.textContent = v.replace(/\s*\n\s*/g, ' '); if (href) a.href = href; };
  if (tel && f.phone) ct('.ct-links a[href^="tel:"]', f.phone, tel.href);
  if (mail && f.email && mail.textContent === f.email) ct('.ct-links a[href^="mailto:"]', f.email, mail.href);
  if (f.address) ct('.ct-links .ct-addr', String(f.address));

  const metrics = site('evidence').metrics, row = document.querySelector('[data-site-list="evidence.metrics"]');
  if (row && Array.isArray(metrics) && metrics.length) {
    row.textContent = '';
    metrics.filter(m => m.off !== true).forEach(m => {
      const d = document.createElement('div'); d.className = 'metric';
      for (const [cls, k] of [['big', 'big'], ['lbl', 'lbl'], ['sub', 'sub']]) { const x = document.createElement('div'); x.className = cls; x.textContent = m[k] || ''; d.appendChild(x); }
      row.appendChild(d);
    });
  }

  for (const [key, v] of Object.entries(all)) {
    if (!v || v.hidden !== true) continue;
    const el = document.querySelector('[data-site-sec="' + key + '"]');
    if (el) {
      el.hidden = true; el.dataset.siteHidden = '';
      // and the header and footer links that lead to it
      if (el.id) document.querySelectorAll('a[href="#' + el.id + '"]').forEach(a => { a.hidden = true; a.style.display = 'none'; });
    }
  }

  // Subscribe is off in the page's own markup: it shows only once an editor has switched its section on.
  const sub = document.getElementById('subscribe');
  if (sub && all.subscribe && all.subscribe.hidden !== true) sub.hidden = false;
  subscribeForm();
  // What people say: the same, and only while there is an approved testimonial to show.
  testimonials(!!all.testimonials && all.testimonials.hidden !== true);

  if (site('hero').hideSlides === true) document.querySelectorAll('#top .hero-stage').forEach(el => { el.hidden = true; el.style.display = 'none'; });
  if (site('range').hideShelf === true) document.querySelectorAll('#range .shelf-wrap, #range .shelf-tools').forEach(el => { el.hidden = true; el.style.display = 'none'; });
  if (site('range').hideGrid === true) document.querySelectorAll('#rangeFilters').forEach(el => { (el as HTMLElement).hidden = true; (el as HTMLElement).style.display = 'none'; });

  const blocks = site('extra').blocks;
  if (Array.isArray(blocks)) blocks.forEach((b, i) => {
    if (b.off === true || (!b.title && !b.text && !b.img)) return;
    const anchor = AFTER.some(o => o[0] === b.after) ? document.getElementById(b.after) : null;
    const sec = document.createElement('section');
    sec.className = 'sec-tight site-extra'; sec.id = 'extra-' + (i + 1);
    const wrap = document.createElement('div'); wrap.className = 'wrap site-extra-grid' + (b.img ? ' has-pic' : '');
    const words = document.createElement('div'); words.className = 'sec-head';
    if (b.eyebrow) { const e = document.createElement('span'); e.className = 'eyebrow'; e.textContent = b.eyebrow; words.appendChild(e); }
    if (b.title) { const h = document.createElement('h2'); h.textContent = b.title; words.appendChild(h); }
    if (b.text) String(b.text).split(/\n{2,}/).forEach(par => { const p = document.createElement('p'); setText(p, par); words.appendChild(p); });
    const href = safeUrl(b.link);
    if (b.button && href) {
      const a = document.createElement('a'); a.className = 'btn btn-primary'; a.textContent = b.button; a.href = href;
      if (/^https:/i.test(href)) { a.target = '_blank'; a.rel = 'noopener'; }
      words.appendChild(a);
    }
    wrap.appendChild(words);
    if (b.img) { const img = document.createElement('img'); img.className = 'site-extra-pic'; img.src = b.img; img.alt = b.title || ''; img.loading = 'lazy'; wrap.appendChild(img); }
    sec.appendChild(wrap);
    if (anchor) anchor.after(sec);
    else (document.querySelector('main') || document.body).append(sec);
  });
}
