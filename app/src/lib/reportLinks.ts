import { LABELS, fact, type Product } from './products';

/* Which test reports belong to which product. The reports book keys a report by its SKU code, and its SKUs tab
   gives each code a product name and other names it goes by. A product is matched to a code when its name is the
   same as that code's name or one of its other names (letters and numbers only, "FACERINNA" left out), when its
   registry SKU is that code, or when an admin has written the code on the product ("Report codes"). Nothing is
   guessed beyond that: a product whose name differs is left unmatched until an admin links it. */
export type Report = { no: number; code: string; sku: string; reportNo: string; lab: string; date: string; subject: string; param: string; claimsInstrument: string; claimsPanel: string; claimsOther: string };
export type SkuRow = { code: string; sku: string; aliases: string };
export const REPORT_CODES = 'Report codes';

export const norm = (s: string) => s.toUpperCase().replace(/FACERINNA/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
const list = (s: string) => s.split(/[;,/\n]+/).map(x => x.trim()).filter(Boolean);

export function linkReports(products: Product[], reports: Report[], skus: SkuRow[]): Map<string, Report[]> {
  const byName = new Map<string, Set<string>>();
  const add = (name: string, code: string) => { const k = norm(name); if (!k || !code) return; if (!byName.has(k)) byName.set(k, new Set()); byName.get(k)!.add(code.toUpperCase()); };
  for (const s of skus) { add(s.sku, s.code); for (const a of list(s.aliases || '')) add(a, s.code); }
  for (const r of reports) add(r.sku, r.code);
  const known = new Set(skus.map(s => s.code.toUpperCase()));
  const out = new Map<string, Report[]>();
  for (const p of products) {
    const codes = new Set<string>(byName.get(norm(p.title)) ?? []);
    const own = fact(p, LABELS.sku).toUpperCase(); if (own && known.has(own)) codes.add(own);
    for (const c of list(fact(p, REPORT_CODES))) codes.add(c.toUpperCase());
    out.set(p.id, reports.filter(r => r.code && codes.has(r.code.toUpperCase())));
  }
  return out;
}
