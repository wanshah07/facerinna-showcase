/* The main page's editable sections, shared by the portal's editor (admin/site) and the main page itself
   (src/home/site.ts). One section here is one row of public.fx_site. A field's key is the name the page's
   own code already uses (PRODUCTS[].name, HEROES[].blurb ...), so a saved list drops straight in.

   Text fields marked `site` are filled into the element of home/page.html that carries the same
   data-site="section.field" attribute; their default is that element's own text. */

export type Opt = readonly [value: string, label: string];
type Base = { k: string; label: string; hint?: string };
export type Field =
  | (Base & { type: 'text' | 'textarea'; max?: number; site?: boolean })
  | (Base & { type: 'image' | 'file' | 'url' | 'color' })
  | (Base & { type: 'bool' })
  | (Base & { type: 'number'; min?: number; max?: number })
  | (Base & { type: 'select'; options: readonly Opt[] })
  | (Base & { type: 'tags'; max?: number })
  /** several pictures in order, e.g. the frames of a product turning once round */
  | (Base & { type: 'images'; min?: number; max?: number })
  | (Base & { type: 'list'; item: Field[]; title: string; max?: number });

export type Section = {
  key: string;
  label: string;
  /** id of the page section this edits */
  anchor: string;
  about: string;
  /** may the whole section be hidden from the page */
  hideable: boolean;
  fields: Field[];
};

export type SiteData = Record<string, unknown>;

const T = (k: string, label: string, max = 200): Field => ({ k, label, type: 'text', max, site: true });
const P = (k: string, label: string, max = 600): Field => ({ k, label, type: 'textarea', max, site: true });

export const AFTER: readonly Opt[] = [
  ['top', 'After the hero'], ['range', 'After the full range'], ['heroes', 'After the hero products'],
  ['evidence', 'After the clinical study'], ['gallery', 'After the gallery'], ['clinic', 'After clinic activation'],
  ['contact', 'Just before the footer'],
];

export const SECTIONS: Section[] = [
  {
    key: 'hero', label: 'Hero', anchor: 'top', hideable: false,
    about: 'The big slides at the top of the page and the moving line under them.',
    fields: [
      { k: 'style', label: 'Slide style', type: 'select', options: [['orbit', 'Orbit: each slide opens out of a dot on a ring'], ['classic', 'Classic: slides fade one into the next']] },
      { k: 'fit', label: 'Pictures', type: 'select', options: [['contain', 'Show the whole picture (finished banners)'], ['cover', 'Fill the screen, cropped (photographs)']] },
      { k: 'interval', label: 'Seconds per slide', type: 'number', min: 3, max: 30 },
      { k: 'slides', label: 'Slides', type: 'list', title: 'alt', max: 12, item: [
        { k: 'img', label: 'Picture', type: 'image' },
        { k: 'alt', label: 'What the picture shows (read out to blind visitors)', type: 'text', max: 160 },
        { k: 'title', label: 'Big title over the picture (leave empty for banners that carry their own words)', type: 'text', max: 80 },
        { k: 'caption', label: 'Small line under the title', type: 'text', max: 160 },
        { k: 'tags', label: 'Up to three words that ride the ring (orbit style)', type: 'tags', max: 3 },
      ] },
      { k: 'hideSlides', label: 'Hide the slides (the hero keeps its strip and moving line)', type: 'bool' },
      T('marquee', 'Moving line under the slides', 60),
    ],
  },
  {
    key: 'events', label: 'Events strip', anchor: 'eventsNow', hideable: true,
    about: 'The strip of events on now or coming up. The events themselves are edited in the Events segment.',
    fields: [T('eyebrow', 'Small heading', 60)],
  },
  {
    key: 'range', label: 'Full range series', anchor: 'range', hideable: true,
    about: 'The shelf of every product, the series they belong to, and the series-by-series runway.',
    fields: [
      T('eyebrow', 'Small heading', 120), T('title', 'Heading', 120), P('intro', 'Line under the heading', 300),
      { k: 'hideShelf', label: 'Hide the product carousel (the row of packs to flick through)', type: 'bool' },
      { k: 'hideGrid', label: 'Hide the product rack (every product in rows, series by series)', type: 'bool' },
      { k: 'lookbook', label: 'Show the product runway (one product at a time, series by series, as the page scrolls)', type: 'bool' },
      { k: 'lookTitle', label: 'Runway: the word before the number at the bottom', type: 'text', max: 20 },
      { k: 'lookBlurb', label: 'Runway: line after each product\'s details', type: 'textarea', max: 300 },
      { k: 'series', label: 'Series', type: 'list', title: 'key', max: 16, item: [
        { k: 'key', label: 'Series name (products name it exactly)', type: 'text', max: 40 },
        { k: 'desc', label: 'What it is for', type: 'text', max: 120 },
        { k: 'accent', label: 'Colour', type: 'color' },
      ] },
      { k: 'products', label: 'Products', type: 'list', title: 'name', max: 60, item: [
        { k: 'name', label: 'Product name', type: 'text', max: 120, hint: 'The clinical data sheet and the ingredient list are found by this name: keep it exactly as it is for an existing product.' },
        { k: 'cat', label: 'Series (one of the series names above)', type: 'text', max: 40 },
        { k: 'active', label: 'Key actives line', type: 'text', max: 120 },
        { k: 'img', label: 'Picture (a pack shot on a plain or clear background)', type: 'image' },
        { k: 'spin', label: 'Turntable photos (the pack turning once round, for the 360 view)', type: 'images', min: 8, max: 72,
          hint: 'Photograph the pack on a turntable from one fixed camera, the same step each time: 24 or 36 shots for one full turn. Name the files in order (01, 02, 03 ...) and choose them all at once.' },
        { k: 'best', label: 'Best-seller badge', type: 'bool' },
      ] },
    ],
  },
  {
    key: 'heroes', label: 'Hero products', anchor: 'heroes', hideable: true,
    about: 'The featured products with their study results.',
    fields: [
      T('eyebrow', 'Small heading', 60), T('title', 'Heading', 120),
      { k: 'products', label: 'Hero products', type: 'list', title: 'name', max: 8, item: [
        { k: 'rank', label: 'Number shown on the card', type: 'text', max: 4 },
        { k: 'name', label: 'Product name', type: 'text', max: 120 },
        { k: 'tag', label: 'Line above the name (category and NPRA notification number)', type: 'text', max: 120 },
        { k: 'img', label: 'Picture', type: 'image' },
        { k: 'blurb', label: 'Paragraph', type: 'textarea', max: 900 },
        { k: 'chips', label: 'Key ingredients (short chips)', type: 'tags', max: 5 },
        { k: 'benefits', label: 'Results (short lines, only figures from a study report)', type: 'tags', max: 6 },
        { k: 'kmsg', label: 'Key message', type: 'textarea', max: 400 },
      ] },
    ],
  },
  {
    key: 'evidence', label: 'Clinical study', anchor: 'evidence', hideable: true,
    about: 'The clinical and dermatological evidence: the heading and the four headline figures. Each product\'s own study data stays with the product.',
    fields: [
      T('eyebrow', 'Small heading', 80), T('title', 'Heading', 120), P('intro', 'Paragraph', 700),
      { k: 'metrics', label: 'Headline figures (only figures from a study report)', type: 'list', title: 'lbl', max: 6, item: [
        { k: 'big', label: 'Figure', type: 'text', max: 16 },
        { k: 'lbl', label: 'What it measures', type: 'text', max: 60 },
        { k: 'sub', label: 'Study, product and method', type: 'text', max: 140 },
      ] },
    ],
  },
  {
    key: 'gallery', label: 'Gallery', anchor: 'gallery', hideable: true,
    about: 'The fan of documents. A built-in document keeps its own page-turning view; a new one opens its PDF.',
    fields: [
      T('eyebrow', 'Small heading', 60), T('title', 'Heading', 80), P('intro', 'Line under the heading', 300),
      { k: 'docs', label: 'Documents', type: 'list', title: 'name', max: 20, item: [
        { k: 'name', label: 'Title on the card', type: 'text', max: 80 },
        { k: 'meta', label: 'Small line under it', type: 'text', max: 80 },
        { k: 'url', label: 'The PDF', type: 'file' },
        { k: 'cover', label: 'Cover picture (empty keeps the built-in cover)', type: 'image' },
      ] },
    ],
  },
  {
    key: 'clinic', label: 'Clinic activation', anchor: 'clinic', hideable: true,
    about: 'The clinic partnership programme and its brochure.',
    fields: [
      T('eyebrow', 'Small heading', 80), T('title', 'Heading', 120), P('intro', 'Line under the heading', 400),
      T('broEyebrow', 'Brochure small heading', 60), T('broTitle', 'Brochure heading', 80),
      T('offerEyebrow', 'Offer line', 80), T('note', 'Line under the brochure', 300),
    ],
  },
  {
    key: 'subscribe', label: 'Subscribe', anchor: 'subscribe', hideable: true,
    about: 'A box near the bottom of the page where visitors leave their e-mail for news. It is off until you switch this section on. The addresses are listed under Admin, Subscribers.',
    fields: [T('eyebrow', 'Small label', 40), T('title', 'Heading', 80), P('text', 'Line under the heading', 240), T('button', 'Button', 24), T('consent', 'Consent line (the Privacy notice link follows it)', 200)],
  },
  {
    key: 'footer', label: 'Footer', anchor: 'footer', hideable: false,
    about: 'The bottom of the page: the brand line and how to reach FACERINNA.',
    fields: [
      P('about', 'Brand line', 300), T('company', 'Company name', 80), P('address', 'Address', 200),
      { k: 'phone', label: 'Phone', type: 'text', max: 30 }, { k: 'email', label: 'E-mail', type: 'text', max: 80 },
      T('fine', 'Fine print', 160),
    ],
  },
  {
    key: 'extra', label: 'Extra sections', anchor: '', hideable: false,
    about: 'Sections of your own: a heading, words, a picture and a button, placed where you choose.',
    fields: [
      { k: 'blocks', label: 'Sections', type: 'list', title: 'title', max: 12, item: [
        { k: 'after', label: 'Where it goes', type: 'select', options: AFTER },
        { k: 'eyebrow', label: 'Small heading', type: 'text', max: 60 },
        { k: 'title', label: 'Heading', type: 'text', max: 120 },
        { k: 'text', label: 'Words', type: 'textarea', max: 1500 },
        { k: 'img', label: 'Picture', type: 'image' },
        { k: 'button', label: 'Button words', type: 'text', max: 40 },
        { k: 'link', label: 'Button goes to (a page address, or #contact for a part of this page)', type: 'url' },
      ] },
    ],
  },
];

/** Settings that are not on the page as text: their defaults, as the page behaves today. */
export const SETTINGS: Record<string, SiteData> = {
  hero: { style: 'orbit', fit: 'contain', interval: 7 },
  range: { lookbook: true, lookTitle: 'No.', lookBlurb: 'Tap the product for its clinical data' },
  extra: { blocks: [] },
};

export const sectionOf = (key: string) => SECTIONS.find(s => s.key === key);

/* ── cleaning what was saved before the page uses it ─────────────────────────────────────────────────── */

const str = (v: unknown, max = 2000) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max);

/** An address the page may point at: a path on this site, a #part of the page, or https. Nothing else. */
export function safeUrl(v: unknown): string {
  const s = str(v, 600).trim();
  if (!s) return '';
  if (/^#[\w-]*$/.test(s)) return s;
  if (/^https:\/\/[^\s"'<>()\\;`]+$/i.test(s)) return s;
  if (/^(?![a-z][a-z0-9+.-]*:)(?!\/\/)[\w./%?=&#~-]+$/i.test(s)) return s;
  return '';
}

function cleanField(f: Field, v: unknown): unknown {
  switch (f.type) {
    case 'text': case 'textarea': return str(v, f.max ?? 2000);
    case 'image': case 'file': case 'url': return safeUrl(v);
    case 'color': { const s = str(v, 9); return /^#[0-9a-f]{3,8}$/i.test(s) ? s : ''; }
    case 'bool': return v === true;
    case 'number': { const n = Number(v); if (!Number.isFinite(n)) return undefined; return Math.min(f.max ?? 1e6, Math.max(f.min ?? -1e6, n)); }
    case 'select': return f.options.some(o => o[0] === v) ? v : f.options[0][0];
    case 'images': return (Array.isArray(v) ? v : []).map(safeUrl).filter(Boolean).slice(0, f.max ?? 72);
    case 'tags': return (Array.isArray(v) ? v : []).map(x => str(x, 120)).filter(Boolean).slice(0, f.max ?? 12);
    case 'list': return (Array.isArray(v) ? v : []).slice(0, f.max ?? 50).map(row => {
      const o: Record<string, unknown> = {};
      // a row can be hidden from the page without being removed
      if ((row as Record<string, unknown> | null)?.off === true) o.off = true;
      for (const g of f.item) { const c = cleanField(g, (row as Record<string, unknown> | null)?.[g.k]); if (c !== undefined) o[g.k] = c; }
      return o;
    });
  }
}

/** A saved section with every field checked against its type. Keys the section does not have are dropped. */
export function cleanSection(key: string, data: unknown): SiteData {
  const s = sectionOf(key); const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const out: SiteData = {};
  if (!s) return out;
  if (s.hideable && d.hidden === true) out.hidden = true;
  for (const f of s.fields) if (f.k in d) { const c = cleanField(f, d[f.k]); if (c !== undefined) out[f.k] = c; }
  return out;
}
