import { norm } from './reportLinks';

/* What the reports script answers for `data`, shaped for the reports page. Nothing here holds a row: the rows
   arrive from the script when a signed-in person who may read them opens the page, and are only ever in memory. */
export type VReport = { no: number; code: string; sku: string; reportNo: string; lab: string; date: string; subject: string; param: string; claimsInstrument: string; claimsPanel: string; claimsOther: string; genericClaims: string; disclaimer: string };
export type VSeries = { no: number; series: string; skus: string; genericClaims: string; disclaimer: string };
export type VItem = { key: string; code: string; name: string; series: string; aliases: string; variants: string[]; img: string; /** the shades of a product sold in more than one: the picture tab's rows under its code and three more figures (FFC114, then FFC114001 ...) */ shades: { name: string; img: string }[]; reports: VReport[] };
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
    if (!it) { it = { key, code, name: sku, series: s(r.series), aliases: s(r.aliases), variants: [], img: '', shades: [], reports: [] }; byKey.set(key, it); items.push(it); most.set(key, count); }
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
      it = { key, code, name: r.sku || r.code || r.reportNo, series: '', aliases: '', variants: [], img: '', shades: [], reports: [] }; byKey.set(key, it); items.push(it); name(r.sku, it);
    }
    it.reports.push(r);
  }
  for (const x of raw.thumbs ?? []) {
    const t = x as Loose; const img = s(t.img); if (!/^https:\/\//i.test(img)) continue;
    const code = realCode(s(t.code)); const it = (code ? byKey.get(`C:${code}`) : undefined) ?? byName.get(norm(s(t.name)));
    if (it) { if (!it.img) it.img = img; continue; }
    const of = /^[A-Z0-9]+\d{3}$/.test(code) ? byKey.get(`C:${code.slice(0, -3)}`) : undefined; if (!of) continue;
    /* the shade is what its name says beyond the product's own: "01 Light" */
    const own = new Set(of.name.toUpperCase().split(/\s+/)); of.shades.push({ name: s(t.name).split(/\s+/).filter(x => !own.has(x.toUpperCase())).join(' ') || code, img });
  }
  const seriesNames = [...new Set([...series.map(x => x.series), ...items.map(x => x.series)].filter(Boolean))];
  const labs = [...new Set(reports.map(r => r.lab).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return { items, series, seriesNames, labs, reportCount: reports.length };
}

const REPORT_TEXT = (r: VReport) => [r.code, r.sku, r.reportNo, r.lab, r.date, r.subject, r.param, r.claimsInstrument, r.claimsPanel, r.claimsOther, r.genericClaims, r.disclaimer].join('\n').toLowerCase();
export const reportHas = (r: VReport, q: string) => !q || REPORT_TEXT(r).includes(q);
export const itemHas = (it: VItem, q: string) => !q || [it.name, it.code, it.aliases, it.series, ...it.variants].join('\n').toLowerCase().includes(q) || it.reports.some(r => reportHas(r, q));

/* The comparison chart: one measure, how many test reports stand behind a product, a laboratory or a series.
   Counted from the rows the script answered, never written down here. */
export type CompareBy = 'product' | 'lab' | 'series';
export type CompareRow = { key: string; name: string; value: number; products: number; series: string; itemKey: string };
export type Compare = { rows: CompareRow[]; total: number; max: number; merged: string[][]; unplaced: number };
/* one laboratory spelled two ways ("Co. Ltd." and "Co., Ltd.") is one bar: grouped without punctuation and case */
const labKey = (x: string) => x.toLowerCase().replace(/[.,]/g, '').replace(/\s+/g, ' ').trim();

export function compareRows(view: VaultView, by: CompareBy, series = ''): Compare {
  const rows: CompareRow[] = []; const merged: string[][] = [];
  if (by === 'product') {
    for (const it of view.items) if (it.reports.length && (!series || it.series === series)) rows.push({ key: it.key, name: it.name, value: it.reports.length, products: 1, series: it.series, itemKey: it.key });
  } else if (by === 'series') {
    for (const name of view.seriesNames) {
      const its = view.items.filter(x => x.series === name); const value = its.reduce((t, x) => t + x.reports.length, 0);
      if (value) rows.push({ key: name, name, value, products: its.length, series: '', itemKey: '' });
    }
  } else {
    const groups = new Map<string, { spell: Map<string, number>; count: number; items: Set<string> }>();
    for (const it of view.items) for (const r of it.reports) {
      if (!r.lab) continue; const k = labKey(r.lab);
      const g = groups.get(k) ?? { spell: new Map(), count: 0, items: new Set() }; groups.set(k, g);
      g.spell.set(r.lab, (g.spell.get(r.lab) ?? 0) + 1); g.count++; g.items.add(it.key);
    }
    for (const [k, g] of groups) {
      const spell = [...g.spell.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
      if (spell.length > 1) merged.push(spell);
      rows.push({ key: k, name: spell[0], value: g.count, products: g.items.size, series: '', itemKey: '' });
    }
  }
  rows.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  const total = rows.reduce((t, r) => t + r.value, 0);
  /* reports that fall in no bar (no laboratory written, or a product in no series); a series filter leaves the rest out on purpose */
  const unplaced = by === 'product' && series ? 0 : Math.max(0, view.reportCount - total);
  return { rows, total, max: rows.reduce((m, r) => Math.max(m, r.value), 0), merged, unplaced };
}

/** The product a visitor's page means by its name: the same words, or the one product whose name begins with them ("... SPF50" and "... SPF50 PA++++"). */
export function itemByName(view: VaultView, name: string): VItem | null {
  const k = norm(name); if (!k) return null; const names = (it: VItem) => [it.name, ...it.variants].map(norm);
  const same = view.items.find(it => names(it).includes(k)); if (same) return same;
  const near = view.items.filter(it => names(it).some(x => x.startsWith(k + ' ') || k.startsWith(x + ' '))); return near.length === 1 ? near[0] : null;
}
/** The first percentage of a result line, for the bar beside it; null when the line has none. */
export const firstPercent = (line: string): number | null => { const m = /(\d+(?:\.\d+)?)\s?%/.exec(line); return m ? Number(m[1]) : null; };
/** "3. Quantity: 32 enrolled / 31 completed" and the ages of a report's subjects, in one short line. */
export function takingPart(subject: string): string {
  const l = parseList(subject); const pick = (re: RegExp) => l.map(x => re.exec(x)?.[1]?.trim()).find(Boolean) ?? '';
  const parts = [pick(/^Quantity:\s*(.+)$/i), pick(/^Sex:\s*(.+)$/i), pick(/^Age:\s*(.+)$/i)].filter(Boolean); return parts.length ? parts.join(' · ') : l[0] ?? '';
}
