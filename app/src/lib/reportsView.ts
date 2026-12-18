import { norm } from './reportLinks';

/* What the reports script answers for `data`, shaped for the reports page. Nothing here holds a row: the rows
   arrive from the script when a signed-in person who may read them opens the page, and are only ever in memory. */
export type VReport = { no: number; code: string; sku: string; reportNo: string; lab: string; date: string; subject: string; param: string; claimsInstrument: string; claimsPanel: string; claimsOther: string; genericClaims: string; disclaimer: string };
export type VSeries = { no: number; series: string; skus: string; genericClaims: string; disclaimer: string };
export type VItem = { key: string; code: string; name: string; series: string; aliases: string; variants: string[]; img: string; reports: VReport[] };
export type VaultRaw = { reports?: unknown[]; series?: unknown[]; skus?: unknown[]; thumbs?: unknown[] };
export type VaultView = { items: VItem[]; series: VSeries[]; seriesNames: string[]; labs: string[]; reportCount: number };

type Loose = Record<string, unknown>;
const s = (v: unknown) => (v == null ? '' : String(v)).trim();
const n = (v: unknown) => Number(v) || 0;
/** A SKU code that really names one product: the workbook writes "NA" or "-" where there is none. */
export const realCode = (c: string) => { const u = c.trim().toUpperCase(); return u && u !== 'NA' && u !== 'N/A' && u !== '-' ? u : ''; };

/** "1. first\n2. second" as its items; anything else as the one text it is. */
export function parseList(text: string): string[] {
  const t = text.replace(/\r/g, '').trim(); if (!t) return [];
  const parts = t.split(/\n(?=\s*\d+[.)]\s)/).map(x => x.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);
  return parts.length ? parts : [t];
}

/** Products (one per SKU code, a shared code's other rows listed as variants), each with its own reports. */
export function buildView(raw: VaultRaw): VaultView {
  const reports: VReport[] = (raw.reports ?? []).map(x => { const r = x as Loose; return { no: n(r.no), code: s(r.code), sku: s(r.sku), reportNo: s(r.reportNo), lab: s(r.lab), date: s(r.date), subject: s(r.subject), param: s(r.param), claimsInstrument: s(r.claimsInstrument), claimsPanel: s(r.claimsPanel), claimsOther: s(r.claimsOther), genericClaims: s(r.genericClaims), disclaimer: s(r.disclaimer) }; });
  const series: VSeries[] = (raw.series ?? []).map(x => { const r = x as Loose; return { no: n(r.no), series: s(r.series), skus: s(r.skus), genericClaims: s(r.genericClaims), disclaimer: s(r.disclaimer) }; }).filter(x => x.series);
  const items: VItem[] = []; const byKey = new Map<string, VItem>(); const byName = new Map<string, VItem>(); const most = new Map<string, number>();
  const name = (label: string, it: VItem) => { const k = norm(label); if (k && !byName.has(k)) byName.set(k, it); };
  for (const x of raw.skus ?? []) {
    const r = x as Loose; const sku = s(r.sku); if (!sku) continue;
    const code = realCode(s(r.code)); const key = code ? `C:${code}` : `N:${norm(sku)}`; const count = n(r.reportCount);
    let it = byKey.get(key);
    if (!it) { it = { key, code, name: sku, series: s(r.series), aliases: s(r.aliases), variants: [], img: '', reports: [] }; byKey.set(key, it); items.push(it); most.set(key, count); }
    else if (count > (most.get(key) ?? 0)) { it.variants.push(it.name); it.name = sku; it.series = s(r.series) || it.series; it.aliases = s(r.aliases) || it.aliases; most.set(key, count); }
    else it.variants.push(sku);
    name(sku, it);
  }
  for (const it of items) for (const a of it.aliases.split(/[;,/\n]+/)) name(a, it);
  for (const r of reports) {
    const code = realCode(r.code);
    let it = (code ? byKey.get(`C:${code}`) : undefined) ?? byName.get(norm(r.sku));
    if (!it) { /* a report whose product is not in the SKUs tab is still shown, under the name the report gives */
      const key = code ? `C:${code}` : `N:${norm(r.sku)}`;
      it = { key, code, name: r.sku || r.code || r.reportNo, series: '', aliases: '', variants: [], img: '', reports: [] }; byKey.set(key, it); items.push(it); name(r.sku, it);
    }
    it.reports.push(r);
  }
  for (const x of raw.thumbs ?? []) {
    const t = x as Loose; const img = s(t.img); if (!/^https:\/\//i.test(img)) continue;
    const code = realCode(s(t.code)); const it = (code ? byKey.get(`C:${code}`) : undefined) ?? byName.get(norm(s(t.name)));
    if (it && !it.img) it.img = img;
  }
  const seriesNames = [...new Set([...series.map(x => x.series), ...items.map(x => x.series)].filter(Boolean))];
  const labs = [...new Set(reports.map(r => r.lab).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return { items, series, seriesNames, labs, reportCount: reports.length };
}

const REPORT_TEXT = (r: VReport) => [r.code, r.sku, r.reportNo, r.lab, r.date, r.subject, r.param, r.claimsInstrument, r.claimsPanel, r.claimsOther, r.genericClaims, r.disclaimer].join('\n').toLowerCase();
export const reportHas = (r: VReport, q: string) => !q || REPORT_TEXT(r).includes(q);
export const itemHas = (it: VItem, q: string) => !q || [it.name, it.code, it.aliases, it.series, ...it.variants].join('\n').toLowerCase().includes(q) || it.reports.some(r => reportHas(r, q));
