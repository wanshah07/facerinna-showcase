import type { Plugin } from 'vite';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { ASKED, ITEMS, SERIES, SHOPS, type Item, type L } from './catalogue';
import { readDefaults } from './site-defaults.plugin';
import { WORDS } from './src/home/words';

/* The pages a search leads to: one a product, one list of them all and one of questions, each in English (/products/, /questions/),
   Bahasa Malaysia (/ms/...) and Chinese (/zh/...), and sitemap.xml, which names them. Written by the build beside index.html and
   not kept in the repository. Plain files with no script: what a search engine reads is what a visitor reads.

   The results and the ingredients come from CLIN and INCI in src/home/main.ts, the same the popups show, so there is one copy.
   What the popups say and these pages leave out: what people said of the product, and lines about results still to come. "A dermatologist
   was involved" is said here as "Dermatologically tested", once, the form the cosmetic rules accept. */
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const SITE = 'https://my.facerinna.com';
const LANGS: L[] = ['en', 'ms', 'zh'];
const TAG: Record<L, string> = { en: 'en', ms: 'ms', zh: 'zh-Hans' };
const OG: Record<L, string> = { en: 'en_GB', ms: 'ms_MY', zh: 'zh_CN' };

export const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const listAt = (l: L) => (l === 'en' ? '/products/' : `/${l}/`);
export const itemAt = (l: L, i: Item) => `${l === 'en' ? '' : `/${l}`}/products/${slugOf(i.show ?? i.name)}/`;
export const askAt = (l: L) => `${l === 'en' ? '' : `/${l}`}/questions/`;
export const pictureOf = (i: Item) => i.img ?? `products/${slugOf(i.name)}.webp`;

const T = {
  products: { en: 'All products', ms: 'Semua produk', zh: '全部产品' }, questions: { en: 'Questions', ms: 'Soalan', zh: '常见问题' }, home: { en: 'Main page', ms: 'Laman utama', zh: '主页' },
  listTitle: { en: 'Skincare and sunscreen by skin type', ms: 'Skincare dan sunscreen mengikut jenis kulit', zh: '按肤质选择护肤品与防晒' },
  listLead: { en: 'Face washes, toners, serums, moisturisers and SPF 50 sunscreens for oily, acne-prone, dry and sensitive skin. Choose what your skin needs.', ms: 'Pencuci muka, toner, serum, pelembap dan sunscreen SPF 50 untuk kulit berminyak, mudah berjerawat, kering dan sensitif. Pilih yang diperlukan oleh kulit anda.', zh: '洁面、爽肤水、精华、保湿霜和 SPF 50 防晒，适合油性、易长痘、干燥和敏感肌肤。选择您的肌肤所需。' },
  askTitle: { en: 'Questions about FACERINNA', ms: 'Soalan tentang FACERINNA', zh: '关于 FACERINNA 的常见问题' },
  askLead: { en: 'Which product suits your skin, how to use them, and what the sunscreen ratings mean.', ms: 'Produk mana yang sesuai dengan kulit anda, cara menggunakannya, dan maksud penarafan sunscreen.', zh: '哪款产品适合您的肌肤、如何使用，以及防晒指数的含义。' },
  goodFor: { en: 'For', ms: 'Untuk', zh: '适合' }, shades: { en: 'Shades', ms: 'Tona', zh: '色号' }, results: { en: 'What the tests showed', ms: 'Apa yang ditunjukkan oleh ujian', zh: '测试结果' },
  tested: { en: 'Dermatologically tested. Results are averages, so your own skin may respond differently.', ms: 'Diuji secara dermatologi. Keputusan ialah purata, jadi kulit anda mungkin memberi kesan yang berbeza.', zh: '经皮肤科测试。结果为平均值，个人肤质不同，效果可能有异。' },
  inci: { en: 'Ingredients', ms: 'Ramuan', zh: '成分' }, main: { en: 'Main ingredients', ms: 'Ramuan utama', zh: '主要成分' }, npra: { en: 'NPRA notification number', ms: 'Nombor notifikasi NPRA', zh: 'NPRA 通报编号' },
  halal: { en: 'Halal certified by BPJPH, Indonesia', ms: 'Disahkan halal oleh BPJPH, Indonesia', zh: '经印尼 BPJPH 清真认证' },
  sun: { en: 'Do not stay too long in the sun, even while using a sunscreen product. Put it on again often, above all after swimming, sweating or drying with a towel.', ms: 'Jangan berada terlalu lama di bawah cahaya matahari, walaupun semasa menggunakan produk pelindung matahari. Sapu semula dengan kerap, terutamanya selepas berenang, berpeluh atau mengelap badan dengan tuala.', zh: '即使使用防晒产品，也不要长时间暴露在阳光下。请经常补涂，尤其是在游泳、出汗或用毛巾擦干后。' },
  shops: { en: 'Where to buy', ms: 'Di mana boleh beli', zh: '购买地点' }, also: { en: 'Also for this', ms: 'Juga untuk keperluan ini', zh: '同类产品' }, wa: { en: 'Ask us on WhatsApp', ms: 'Tanya kami di WhatsApp', zh: '通过 WhatsApp 咨询' }, lang: { en: 'Language', ms: 'Bahasa', zh: '语言' },
  before: { en: 'compared with before use', ms: 'dibandingkan dengan sebelum penggunaan', zh: '与使用前比较' }, privacy: { en: 'Privacy notice', ms: 'Notis privasi', zh: '隐私声明' }, terms: { en: 'Terms of service', ms: 'Terma perkhidmatan', zh: '服务条款' },
} satisfies Record<string, Record<L, string>>;
/* the words of the results that are in no other place: the popups' own, without the part about the dermatologist */
const MORE: Record<string, readonly [string, string]> = {
  '# people · compared with before use': ['# orang · dibandingkan dengan sebelum penggunaan', '# 人 · 与使用前比较'],
  '# people · on skin first warmed or made red for the test': ['# orang · pada kulit yang dihangatkan atau dimerahkan dahulu untuk ujian', '# 人 · 测试前先加热或使皮肤泛红'],
  'Patch test on # people with sensitive skin': ['Ujian tampalan pada # orang berkulit sensitif', '# 名敏感肌人士斑贴测试'],
  '# patch tests, on # and # people with sensitive skin': ['# ujian tampalan, pada # dan # orang berkulit sensitif', '# 次斑贴测试，分别有 # 名和 # 名敏感肌人士'],
  '# people, over # days': ['# orang, selama # hari', '# 人，历时 # 天'], '# tests on skin, # people each': ['# ujian pada kulit, # orang setiap satu', '# 次皮肤测试，每次 # 人'],
  'Tested on the skin of # people': ['Diuji pada kulit # orang', '在 # 人的皮肤上测试'], 'Skin discomfort': ['Rasa tidak selesa pada kulit', '皮肤不适感'],
};
const NUM = /\d+(?:[.,]\d+)*/g;
function say(en: string, l: L): string {
  if (l === 'en') return en;
  const at = l === 'ms' ? 0 : 1, find = (k: string) => (MORE[k] ?? WORDS[k])?.[at], whole = find(en);
  if (whole) return whole;
  const shape = find(en.replace(NUM, '#')), n = en.match(NUM) ?? []; let i = 0;
  if (!shape) throw new Error(`search pages: no ${l} words for "${en}"`);
  return shape.replace(/#/g, () => n[i++] ?? '');
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const much = (v: number, l: L) => { const a = Math.abs(v); return say(`${a < 1 ? a.toFixed(1) : Math.round(a)}% ${v < 0 ? 'less' : 'more'}`, l); };

interface Study { title: string; kind: string; sub: string; metrics: { name: string; value: number }[]; stats: { big: string; label: string }[]; notes: string[] }
interface Sheet { name: string; studies: Study[]; not: string; actives: string; inci: string }

function studyHTML(s: Study, l: L): string {
  const sub = s.sub.replace(/ · (a )?dermatologist (involved|supervised one)/g, ''), notes = s.notes.filter(n => !/will be added here/.test(n));
  if (!s.metrics.length && !s.stats.length && !notes.length) return '';
  return `<section class="card"><h3>${esc(say(s.title, l))}</h3>${sub ? `<p class="who">${esc(say(sub, l))}</p>` : ''}${
    s.metrics.length ? `<dl>${s.metrics.map(m => `<div><dt>${esc(say(m.name === 'Stinging feeling' ? 'Skin discomfort' : m.name, l))}</dt><dd>${esc(much(m.value, l))}</dd></div>`).join('')}</dl>` : ''}${
    s.stats.length ? `<dl>${s.stats.map(({ big, label }) => `<div><dt>${esc(say(label, l))}</dt><dd>${esc(/^\d+ /.test(big) ? say(big, l) : big)}</dd></div>`).join('')}</dl>` : ''}${
    notes.length ? `<ul>${notes.map(n => `<li>${esc(say(n, l))}</li>`).join('')}</ul>` : ''}</section>`;
}

const CSS = `@font-face{font-family:Fraunces;font-style:normal;font-weight:100 900;font-display:swap;src:url(/fonts/fraunces-variable.woff2) format("woff2")}
@font-face{font-family:Inter;font-weight:400;font-display:swap;src:url(/fonts/inter-400.woff2) format("woff2")}@font-face{font-family:Inter;font-weight:600;font-display:swap;src:url(/fonts/inter-600.woff2) format("woff2")}
:root{--brand:#276AA5;--soft:#E9F2FA;--line:#D9E5F1;--ink:#1D344E;--ink2:#52697F;--teal:#0A7278}
*{box-sizing:border-box}body{margin:0;background:#fff;color:var(--ink);font:400 1rem/1.6 Inter,system-ui,sans-serif;-webkit-text-size-adjust:100%}a{color:var(--brand)}img{max-width:100%;height:auto;display:block}
:focus-visible{outline:3px solid var(--brand);outline-offset:3px;border-radius:6px}
.w{max-width:1080px;margin:0 auto;padding-left:max(20px,env(safe-area-inset-left));padding-right:max(20px,env(safe-area-inset-right))}
header{border-bottom:1px solid var(--line)}header .w{display:flex;flex-wrap:wrap;align-items:center;gap:4px 18px;padding-top:8px;padding-bottom:8px}
header a{display:inline-flex;align-items:center;min-height:44px;text-decoration:none;font-size:.92rem}header .name{font-weight:600;letter-spacing:.04em;font-size:1.1rem;margin-right:auto}
.ln{display:flex;gap:4px}.ln a,.ln b{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;font-size:.88rem}.ln b{font-weight:600;border-bottom:2px solid var(--brand)}
h1,h2{font-family:Fraunces,Georgia,serif;line-height:1.15;text-wrap:balance}h1{font-size:clamp(1.75rem,4.6vw,2.7rem);margin:0 0 10px;font-weight:650}h2{font-size:1.45rem;margin:44px 0 12px;font-weight:600}h3{font-size:1rem;margin:0;font-weight:600}
.lead{font-size:1.08rem;color:var(--ink2);max-width:62ch;margin:0}main{padding-bottom:64px}
.top{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:clamp(20px,5vw,56px);align-items:center;padding-top:28px}.pic{background:var(--soft);border-radius:24px;padding:24px;display:grid;place-items:center}.pic img{max-height:380px;width:auto}
.for{color:var(--teal);font-weight:600;margin:0 0 8px}.act{margin:16px 0 0}.btn{display:inline-flex;align-items:center;min-height:48px;margin-top:20px;padding:0 22px;border-radius:12px;background:var(--brand);color:#fff;text-decoration:none;font-weight:600}
.warn{margin:20px 0 0;padding:12px 16px;border-radius:12px;background:#FFF6E3;color:#6B4C08}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:16px;margin-top:16px;align-items:start}.card{border:1px solid var(--line);border-radius:16px;padding:18px}.who{margin:2px 0 0;color:var(--ink2);font-size:.9rem}
dl{margin:12px 0 0}dl div{display:flex;justify-content:space-between;gap:16px;padding:6px 0;border-top:1px solid var(--line)}dt{color:var(--ink2)}dd{margin:0;font-weight:600;text-align:right;white-space:nowrap}.card ul{margin:10px 0 0;padding-left:18px}
.inci{color:var(--ink2);font-size:.9rem;overflow-wrap:anywhere;max-width:90ch}
.grid{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:16px}.grid a{display:block;height:100%;text-decoration:none;color:inherit;border-radius:18px}.grid .pic{padding:16px;border-radius:18px;height:200px}.grid .pic img{max-height:168px}.grid b{display:block;margin-top:10px;font-weight:600;line-height:1.35}.grid span{display:block;color:var(--ink2);font-size:.92rem}.grid a:hover b{color:var(--brand);text-decoration:underline}
.shades{list-style:none;display:grid;grid-template-columns:repeat(3,minmax(0,130px));gap:12px;padding:0;margin:0}.shades li{text-align:center;font-size:.92rem}.shades .pic{padding:12px;border-radius:16px;margin-bottom:6px}
.qa{border-top:1px solid var(--line);padding:18px 0}.qa h2{font:600 1.08rem/1.4 Inter,system-ui,sans-serif;margin:0 0 4px}.qa p{margin:0;color:var(--ink2);max-width:68ch}.asks{margin-top:28px}
footer{background:var(--soft)}footer .w{padding-top:22px;padding-bottom:max(22px,env(safe-area-inset-bottom));display:flex;flex-wrap:wrap;gap:4px 20px;font-size:.9rem}footer a{display:inline-flex;align-items:center;min-height:44px}footer p{width:100%;margin:0;color:var(--ink2)}
@media(max-width:720px){.top{grid-template-columns:1fr;padding-top:18px}.pic img{max-height:260px}.grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,145px),1fr))}.grid .pic{height:150px}.grid .pic img{max-height:122px}}`;

interface Page { l: L; at: string; same: Record<L, string>; title: string; text: string; img?: string; crumbs: [string, string][]; body: string }
function shell(p: Page): string {
  const { l } = p, url = SITE + p.at, img = `${SITE}/${p.img ?? 'docs/share-card.jpg'}`, home = '/';
  const facts = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', '@id': url, url, name: p.title, description: p.text, inLanguage: TAG[l], primaryImageOfPage: img, isPartOf: { '@id': `${SITE}/#site` }, publisher: { '@id': `${SITE}/#facerinna` } },
    { '@type': 'BreadcrumbList', itemListElement: p.crumbs.map(([name, at], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + at })) } ] };
  return `<!doctype html>
<html lang="${TAG[l]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.text)}">
<link rel="canonical" href="${url}">
${LANGS.map(x => `<link rel="alternate" hreflang="${TAG[x]}" href="${SITE}${p.same[x]}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${SITE}${p.same.en}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="FACERINNA Malaysia">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.text)}">
<meta property="og:image" content="${img}">
<meta property="og:locale" content="${OG[l]}">
<meta name="theme-color" content="#276AA5">
<link rel="icon" href="/icon-192.png">
<script type="application/ld+json">${JSON.stringify(facts).replace(/</g, '\\u003c')}</script>
<style>${CSS}</style>
</head>
<body>
<header><nav class="w"><a class="name" href="${home}">FACERINNA</a><a href="${listAt(l)}">${T.products[l]}</a><a href="${askAt(l)}">${T.questions[l]}</a>
<span class="ln" role="group" aria-label="${T.lang[l]}">${LANGS.map(x => { const n = { en: 'EN', ms: 'BM', zh: '中文' }[x]; return x === l ? `<b aria-current="page">${n}</b>` : `<a href="${p.same[x]}" hreflang="${TAG[x]}" lang="${TAG[x]}">${n}</a>`; }).join('')}</span></nav></header>
<main class="w">
${p.body}
</main>
<footer><div class="w"><a href="${home}">${T.home[l]}</a><a href="${listAt(l)}">${T.products[l]}</a><a href="${askAt(l)}">${T.questions[l]}</a><a href="/privacy.html">${T.privacy[l]}</a><a href="/terms.html">${T.terms[l]}</a><p>© ${new Date().getFullYear()} FACERINNA · MY VIRTUE RINNA SDN. BHD. 202401036836 (1582683-K)</p></div></footer>
</body>
</html>
`;
}
const WA = 'https://wa.me/message/YKYI736CG4FZH1';
const called = (i: Item) => i.show ?? i.name;
const card = (i: Item, l: L, lazy = true) => `<li><a href="${itemAt(l, i)}"><div class="pic"><img src="/${pictureOf(i)}" alt="" ${lazy ? 'loading="lazy" ' : ''}decoding="async"></div><b>${esc(called(i))}</b><span>${T.goodFor[l]} ${esc(i.good[l])}</span></a></li>`;

/** Every page, by its address. */
export function searchPages(): Record<string, string> {
  const sheets = new Map((readDefaults().sheets.sheets as Sheet[]).map(s => [s.name, s])), out: Record<string, string> = {};
  const gone = ITEMS.filter(i => !sheets.get(i.name)?.inci).map(i => i.name), extra = [...sheets.keys()].filter(n => !ITEMS.some(i => i.name === n));
  if (gone.length || extra.length) throw new Error(`catalogue.ts and src/home/main.ts do not name the same products: ${[...gone, ...extra].join(', ')}`);
  for (const i of ITEMS) for (const f of [pictureOf(i), ...(i.shades ?? []).map(s => s.img)]) if (!existsSync(here(`../${f}`))) throw new Error(`catalogue.ts: ${f} is not there`);
  const each = (f: (l: L) => string) => Object.fromEntries(LANGS.map(l => [l, f(l)])) as Record<L, string>;
  for (const l of LANGS) {
    const home: [string, string] = ['FACERINNA', '/'], list: [string, string] = [T.products[l], listAt(l)];
    out[listAt(l)] = shell({ l, at: listAt(l), same: each(listAt), title: `${T.listTitle[l]} | FACERINNA Malaysia`, text: T.listLead[l], crumbs: [home, list],
      body: `<div style="padding-top:28px"><h1>${T.listTitle[l]}</h1><p class="lead">${T.listLead[l]}</p></div>\n${SERIES.map((s, k) => `<h2>${s.title[l]}</h2><ul class="grid">${ITEMS.filter(i => i.series === s.key).map(i => card(i, l, k > 0)).join('')}</ul>`).join('\n')}\n<p class="warn">${T.sun[l]}</p>` });
    out[askAt(l)] = shell({ l, at: askAt(l), same: each(askAt), title: `${T.askTitle[l]} | FACERINNA Malaysia`, text: T.askLead[l], crumbs: [home, [T.questions[l], askAt(l)]],
      body: `<div style="padding-top:28px"><h1>${T.askTitle[l]}</h1><p class="lead">${T.askLead[l]}</p></div>\n<div class="asks">${ASKED.map(x => `<section class="qa"><h2>${esc(x.q[l])}</h2><p>${esc(x.a[l])}</p></section>`).join('\n')}</div>\n<p class="warn">${T.sun[l]}</p>\n<a class="btn" href="${WA}" target="_blank" rel="noopener">${T.wa[l]}</a>` });
    for (const i of ITEMS) {
      const s = sheets.get(i.name)!, sun = i.series === 'sun', kin = ITEMS.filter(x => x.series === i.series && x !== i), good = `${called(i)}${l === 'zh' ? '，' : ' '}${T.goodFor[l].toLowerCase()}${l === 'zh' ? '' : ' '}${i.good[l]}`;
      const results = s.studies.map(x => studyHTML(x, l)).filter(Boolean).join('\n');
      out[itemAt(l, i)] = shell({ l, at: itemAt(l, i), same: each(x => itemAt(x, i)), title: `${good} | FACERINNA`, text: `${i.line[l]} ${l === 'en' ? 'See its test results and full ingredient list.' : l === 'ms' ? 'Lihat keputusan ujian dan senarai penuh ramuannya.' : '查看测试结果与完整成分表。'}`, img: pictureOf(i), crumbs: [home, list, [called(i), itemAt(l, i)]],
        body: `<div class="top"><div class="pic"><img src="/${pictureOf(i)}" alt="${esc(called(i))}" fetchpriority="high"></div><div><h1>${esc(called(i))}</h1><p class="for">${T.goodFor[l]} ${esc(i.good[l])}</p><p class="lead">${esc(i.line[l])}</p><a class="btn" href="${WA}" target="_blank" rel="noopener">${T.wa[l]}</a>${sun ? `<p class="warn">${T.sun[l]}</p>` : ''}</div></div>
${i.shades ? `<h2>${T.shades[l]}</h2><ul class="shades">${i.shades.map(x => `<li><div class="pic"><img src="/${x.img}" alt="" loading="lazy"></div>${esc(x.name)}</li>`).join('')}</ul>` : ''}
<h2>${T.results[l]}</h2><p class="lead">${T.tested[l]}</p><div class="cards">${results}</div>
<h2>${T.inci[l]}</h2><p><b>${T.main[l]}:</b> ${esc(s.actives.split(/;\s*/).join(' · '))}</p><p class="inci" lang="en">${esc(s.inci)}</p><p><b>${T.npra[l]}:</b> ${esc(s.not)}</p><p><b>${T.halal[l]}</b></p>
<h2>${T.shops[l]}</h2><p>${SHOPS.map(esc).join(' · ')}</p>
<h2>${T.also[l]}</h2><ul class="grid">${kin.map(x => card(x, l)).join('')}</ul>` });
    }
  }
  return out;
}

const FIXED = ['/', '/events/', '/privacy.html', '/terms.html', '/cookies.html'];
export function siteMap(pages: Record<string, string>): string {
  const alt = (html: string) => [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map(m => `<xhtml:link rel="alternate" hreflang="${m[1]}" href="${m[2]}"/>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${FIXED.map(p => `  <url><loc>${SITE}${p}</loc></url>`).join('\n')}\n${Object.entries(pages).map(([p, h]) => `  <url><loc>${SITE}${p}</loc>${alt(h)}</url>`).join('\n')}\n</urlset>\n`;
}

export default function seoPages(): Plugin {
  return {
    name: 'fx-search-pages',
    writeBundle() {
      const pages = searchPages();
      for (const [at, html] of Object.entries(pages)) { const f = here(`..${at}index.html`); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, html); }
      writeFileSync(here('../sitemap.xml'), siteMap(pages));
      console.log(`../products/ ../ms/ ../zh/ ../questions/  ${Object.keys(pages).length} pages`);
    },
  };
}
