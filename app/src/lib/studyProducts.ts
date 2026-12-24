import { useEffect, useState } from 'react';
import { supabase } from './supabase';

/** A FACERINNA product as the main page lists it: its name and its pack picture. */
export interface SiteProduct { name: string; img: string; /** its series, what is in it, and what the series is for: as the main page says them */ cat?: string; active?: string; about?: string; best?: boolean }

/* Pictures are kept as site-relative paths (products/x.webp). The portal lives one folder below the site root. */
const SITE_ROOT = new URL('../', location.origin + location.pathname).href;
export const productImg = (u: string) => { if (!u) return ''; try { return new URL(u, SITE_ROOT).href; } catch { return u; } };

const str = (v: unknown) => (typeof v === 'string' ? v : '').replace(/&amp;/g, '&').trim();
const clean = (list: unknown, series: unknown = []): SiteProduct[] => { const about = new Map((Array.isArray(series) ? series : []).map(s => [str((s as { key?: unknown })?.key), str((s as { desc?: unknown })?.desc)] as const));
  return (Array.isArray(list) ? list : []).filter(p => (p as { off?: unknown })?.off !== true)
    .map(p => { const o = p as Record<string, unknown>, cat = str(o.cat); return { name: str(o.name), img: str(o.img), cat, active: str(o.active), about: about.get(cat) ?? '', best: o.best === true }; })
    .filter((p, i, all) => p.name && all.findIndex(x => x.name === p.name) === i); };

/* The main page's own product list: what is live in fx_site under 'range', or else what the page's code has.
   Asked once per visit to the portal. */
let cache: Promise<SiteProduct[]> | null = null;
export function loadSiteProducts(): Promise<SiteProduct[]> {
  return cache ??= (async () => {
    let live: SiteProduct[] = []; const { DEFAULTS } = await import('virtual:fx-site-defaults');
    try {
      const { data } = await supabase.from('fx_site').select('key,data').eq('key', 'range').eq('live', true);
      const d = ((data as { data?: { products?: unknown; series?: unknown } }[] | null) ?? [])[0]?.data; live = clean(d?.products, d?.series ?? (DEFAULTS.range as { series?: unknown } | undefined)?.series);
    } catch { /* the page's own list will do */ }
    if (live.length) return live;
    return clean((DEFAULTS.range as { products?: unknown } | undefined)?.products, (DEFAULTS.range as { series?: unknown } | undefined)?.series);
  })().catch(() => { cache = null; return []; });
}

const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** If the study names its products, only those are offered; a study that names none (or none we know) offers all. */
export function forStudy(all: SiteProduct[], studyProducts: string | null | undefined): SiteProduct[] {
  const text = ` ${flat(studyProducts ?? '')} `; if (!text.trim()) return all;
  const named = all.filter(p => text.includes(` ${flat(p.name)} `));
  return named.length ? named : all;
}

/** The packs for the picture of a study: the products its words name, or, when a name is written a little differently, the one that is nearest
    to it (most of its words are there). None: no picture is guessed. */
export function packsFor(all: SiteProduct[], words: string): string[] {
  const text = ` ${flat(words)} `, has = (w: string) => text.includes(` ${w} `); const named = all.filter(p => p.img && has(flat(p.name))); if (named.length) return named.slice(0, 3).map(p => productImg(p.img));
  const near = all.filter(p => p.img).map(p => { const w = flat(p.name).split(' '); return { p, s: w.filter(has).length / w.length }; }).sort((a, b) => b.s - a.s)[0]; return near && near.s >= 0.7 ? [productImg(near.p.img)] : [];
}
export function useAllProducts(): SiteProduct[] { const [all, setAll] = useState<SiteProduct[]>([]); useEffect(() => { let alive = true; void loadSiteProducts().then(l => { if (alive) setAll(l); }); return () => { alive = false; }; }, []); return all; }

export function useSiteProducts(studyProducts?: string | null): SiteProduct[] | null {
  const [all, setAll] = useState<SiteProduct[] | null>(null);
  useEffect(() => { let alive = true; loadSiteProducts().then(l => { if (alive) setAll(l); }); return () => { alive = false; }; }, []);
  return all ? forStudy(all, studyProducts) : null;
}
