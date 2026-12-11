/* The two React parts of the main page, each in a shadow root of its own with its own Tailwind
   (tailwind.islands.config.js), so they and the page's prefixed styles never meet.

   - The orbit hero replaces the hero's cross-fading slideshow (style 'orbit', the default; an editor can
     choose 'classic' in the portal). The slideshow's first slide stays in the markup underneath until the
     orbit is up, so the page never opens on an empty hero.
   - The series runway, after the full range: one series at a time walks forward as the page scrolls, its
     products on the rail beside it. Pressing a product opens its clinical data sheet, as everywhere else.

   Both read the page's own lists (window.SERIES, PRODUCTS and the hero slides main.ts prepared), which
   already carry anything an editor switched on. */
import { createRoot } from 'react-dom/client';
import { useState, type ReactNode } from 'react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { OrbitSlider, type OrbitSlide } from '../components/ui/orbit-slider';
import RunwayLookbook, { type RunwayLook } from '../components/ui/runway-lookbook';
import css from './islands.css?inline';
import { site } from './site';
import { SETTINGS } from '../site/schema';

type Product = { name: string; cat: string; active: string; img: string; best?: boolean };
type Series = { key: string; desc?: string };
/* the page writes some series lines with HTML entities ("&amp;") for its own markup */
const unentity = (s: string) => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };
type W = Window & {
  __FX_HERO_SLIDES?: OrbitSlide[]; PRODUCTS?: Product[]; SERIES?: Series[];
  openClin?: (name: string) => void; __DOCASSETS?: Record<string, string>; __deck?: unknown;
};
const w = window as W;
const asset = (u: string) => (w.__DOCASSETS && w.__DOCASSETS[u]) || u;

function mount(host: HTMLElement, node: ReactNode, extraCss = '') {
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = css + extraCss;
  const el = document.createElement('div');
  el.className = 'island';
  root.append(style, el);
  createRoot(el).render(node);
}

function orbitHero() {
  const hero = site('hero') as { style?: string; fit?: string; interval?: number };
  if ((hero.style ?? 'orbit') !== 'orbit') return;
  const show = document.getElementById('heroShow');
  const slides = (w.__FX_HERO_SLIDES ?? []).filter(s => s && s.src);
  if (!show || !show.parentElement || !slides.length) return;
  const host = document.createElement('div');
  host.id = 'heroOrbit';
  host.className = 'hero-orbit';
  show.before(host);
  mount(host, (
    <OrbitSlider
      slides={slides}
      fill
      fit={hero.fit === 'cover' ? 'cover' : 'contain'}
      interval={hero.interval ?? 7}
      showCount={slides.some(s => s.title)}
      /* on a desk the page floats Contact / WhatsApp at the bottom right, over the hero: the arrows keep clear */
      controlsInset={innerWidth >= 768 ? 'max(5vw, 112px)' : undefined}
      ariaLabel="FACERINNA key visuals"
    />
  ));
  show.hidden = true;
  document.documentElement.classList.add('has-orbit');
}

function seriesRunway() {
  const range = site('range') as { hidden?: boolean; lookbook?: boolean; lookTitle?: string; lookBlurb?: string };
  if (range.hidden || range.lookbook === false) return;
  const products = w.PRODUCTS ?? [], series = w.SERIES ?? [];
  /* one product at a time, series by series: the big one at the front carries its details, and pressing it
     opens its clinical data sheet */
  const items = series.flatMap(s => products.filter(p => p.cat === s.key && p.img).map(p => ({ p, s })));
  if (items.length < 2) return;
  const looks: RunwayLook[] = items.map(({ p }) => ({ src: asset(p.img), alt: p.name }));
  const after = [...document.querySelectorAll('.series-slide')].pop() ?? document.getElementById('range');
  if (!after) return;
  const sec = document.createElement('section');
  sec.id = 'seriesRun';
  sec.className = 'series-run no-deck';
  sec.setAttribute('aria-label', 'The range, product by product');
  after.after(sec);
  const top = document.getElementById('nav')?.offsetHeight ?? 64;
  const open = (name: string) => w.openClin?.(name);
  const vars = ':host{--color-background:#F4F8FC;--color-foreground:#0B2A55;--color-muted-foreground:#5A7391;--color-border:#D6E2EE;--color-primary:#276AA5}' +
    `.rwl-pin{top:${top}px !important}` +
    /* the details of the product at the front, a little larger than the stock lookbook's */
    '.rwl-copy{max-width:min(460px,58%)}.rwl-title{font-size:clamp(17px,1.9vw,28px);letter-spacing:.04em}' +
    '.rwl-blurb{font-size:clamp(12px,1vw,15px);max-width:380px}' +
    '.rwl-shop{font-size:11px}';
  mount(sec, <Runway />, vars);
  function Runway() {
    const [at, setAt] = useState(0);
    const { p, s } = items[at] ?? items[0];
    const more = range.lookBlurb ?? String(SETTINGS.range.lookBlurb);
    return (
      <RunwayLookbook
        looks={looks}
        chrome={false}
        rail={false}
        height={`calc(100svh - ${top}px)`}
        title={p.name}
        blurb={[`${s.key}: ${unentity(s.desc ?? '')}`, p.active, more].filter(Boolean).join(' \u00b7 ')}
        numberLabel={range.lookTitle || 'No.'}
        ctaLabel="Clinical data"
        scrollPerLook={0.28}
        loop={false}
        onIndexChange={setAt}
        onShopLook={i => open(items[i].p.name)}
        onPickLook={i => open(items[i].p.name)}
        ariaLabel="FACERINNA products"
      />
    );
  }
  const again = () => ScrollTrigger.refresh();
  if (document.readyState === 'complete') setTimeout(again, 300); else addEventListener('load', () => setTimeout(again, 300), { once: true });
  setTimeout(again, 2500);
}

/* Run by index.ts after main.ts, so the page's lists are final. */
export default function run() {
  for (const part of [orbitHero, seriesRunway]) {
    try { part(); } catch (e) { console.warn('main page part did not start', e); }
  }
}
