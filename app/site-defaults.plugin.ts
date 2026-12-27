import type { Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/* What the main page shows when nothing has been saved, for the portal's "Main page" editor to start from.
   Read at build time from the page's own sources (home/page.html and src/home/main.ts), so there is one
   copy of every default and the editor can never drift from the page. Only words, settings and file names
   come across: the gallery's embedded cover pictures stay out of the portal. */

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const ID = 'virtual:fx-site-defaults';

const decode = (s: string) => s
  .replace(/\s+/g, ' ').replace(/\s*<br\s*\/?>\s*/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
  .split('\n').map(l => l.replace(/\s+/g, ' ').trim()).join('\n').trim();

function arrayOf(src: string, name: string): unknown[] {
  const at = src.indexOf(`const ${name} = [`);
  if (at < 0) throw new Error(`site defaults: ${name} is no longer in main.ts`);
  const start = src.indexOf('[', at); let depth = 0;
  for (let k = start; k < src.length; k++) {
    const c = src[k];
    if (c === '[') depth++;
    else if (c === ']' && --depth === 0) return new Function('docAsset', `return ${src.slice(start, k + 1)}`)((x: string) => x) as unknown[];
  }
  throw new Error(`site defaults: ${name} does not close`);
}

/* the clinical data sheets and the ingredients are objects by product name, and use a few small helpers of main.ts, which start at BEFORE */
function sheetsOf(src: string): Row[] {
  const a = src.indexOf("const BEFORE='"), b = src.indexOf('const INCI = {'); let depth = 0, end = -1; if (a < 0 || b < a) throw new Error('site defaults: the clinical data is no longer in main.ts');
  for (let k = src.indexOf('{', b); k < src.length; k++) { if (src[k] === '{') depth++; else if (src[k] === '}' && --depth === 0) { end = k + 1; break; } } if (end < 0) throw new Error('site defaults: INCI does not close');
  const { CLIN, INCI } = new Function(`${src.slice(a, end)};\nreturn { CLIN, INCI };`)() as { CLIN: Record<string, { studies: Row[] }>; INCI: Record<string, Row> };
  const pairs = (v: unknown, x: string, y: string) => (Array.isArray(v) ? v : []).map(p => ({ [x]: typeof p[0] === 'string' ? decode(p[0]) : p[0], [y]: typeof p[1] === 'string' ? decode(p[1]) : p[1] }));
  return [...new Set([...Object.keys(CLIN), ...Object.keys(INCI)])].map(name => ({ name, studies: (CLIN[name]?.studies ?? []).map(s => ({ title: s.title, kind: s.kind, sub: s.sub ?? '', metrics: pairs(s.metrics, 'name', 'value'), stats: pairs(s.stats, 'big', 'label'), ...(typeof s.target === 'number' ? { target: s.target, achieved: s.achieved } : {}),
    tps: s.tps ?? [], tpLabel: s.tpLabel ?? '', notes: s.notes ?? [], selfEval: s.selfEval ?? [], report: s.report ?? '', lab: s.lab ?? '', date: s.date ?? '', doc: '', pdf: '' })), not: INCI[name]?.not ?? '', actives: INCI[name]?.actives ?? '', inci: INCI[name]?.inci ?? '' }));
}

type Row = Record<string, unknown>;
const strip = (o: Row) => { const r: Row = {}; for (const [k, v] of Object.entries(o)) r[k] = typeof v === 'string' ? decode(v) : v; return r; };

export function readDefaults(): Record<string, Row> {
  const html = readFileSync(here('./home/page.html'), 'utf8');
  const js = readFileSync(here('./src/home/main.ts'), 'utf8');
  const out: Record<string, Row> = {};
  const put = (sec: string, k: string, v: unknown) => { (out[sec] ??= {})[k] = v; };

  for (const m of html.matchAll(/<(\w+)\b[^>]*\sdata-site="([a-z]+)\.([A-Za-z]+)"[^>]*>([\s\S]*?)<\/\1>/g)) put(m[2], m[3], decode(m[4]));
  const marquee = /data-site-marquee="hero\.marquee"[^>]*>\s*<span>([^<]*)<\/span>/.exec(html);
  if (marquee) put('hero', 'marquee', decode(marquee[1]));
  const tel = /<a href="tel:([^"]+)" data-site-tel="footer\.phone">([^<]*)</.exec(html);
  if (tel) put('footer', 'phone', decode(tel[2]));
  const mail = /<a href="mailto:([^"]+)" data-site-mail="footer\.email">/.exec(html);
  if (mail) put('footer', 'email', mail[1]);
  put('evidence', 'metrics', [...html.matchAll(/<div class="metric"><div class="big">([\s\S]*?)<\/div><div class="lbl">([\s\S]*?)<\/div><div class="sub">([\s\S]*?)<\/div><\/div>/g)]
    .map(m => ({ big: decode(m[1]), lbl: decode(m[2]), sub: decode(m[3]) })));

  const kv = /<img class="hero-kv-img" src="([^"]+)"[^>]*alt="([^"]*)"/.exec(html);
  const slides = (arrayOf(js, 'SLIDE_OVERRIDES') as Row[]).map(o => ({ img: o.img, alt: decode(String(o.alt ?? '')), title: '', caption: '', tags: [] }));
  put('hero', 'slides', [...(kv ? [{ img: kv[1], alt: decode(kv[2]), title: '', caption: '', tags: [] }] : []), ...slides]);

  put('range', 'series', (arrayOf(js, 'SERIES') as Row[]).map(s => strip({ key: s.key, desc: s.desc, accent: s.accent })));
  put('range', 'products', (arrayOf(js, 'PRODUCTS') as Row[]).map(p => strip({ name: p.name, cat: p.cat, active: p.active, img: p.img, best: p.best === true, ...(p.shades ? { shades: p.shades } : {}) })));
  put('heroes', 'products', (arrayOf(js, 'HEROES') as Row[]).map(h => strip({ rank: h.rank, name: h.name, tag: h.tag, img: h.img, blurb: h.blurb, chips: h.chips, benefits: h.benefits, kmsg: h.kmsg })));
  put('sheets', 'sheets', sheetsOf(js));
  put('gallery', 'docs', (arrayOf(js, 'GALLERY_DOCS') as Row[]).map(d => strip({ name: d.name, meta: d.meta, url: d.url, cover: '' })));
  return out;
}

export default function siteDefaults(): Plugin {
  return {
    name: 'fx-site-defaults',
    resolveId: id => (id === ID ? '\0' + ID : null),
    load(id) {
      if (id !== '\0' + ID) return null;
      this.addWatchFile(here('./home/page.html')); this.addWatchFile(here('./src/home/main.ts'));
      return `export const DEFAULTS = ${JSON.stringify(readDefaults())};`;
    },
  };
}
