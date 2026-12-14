import { LABELS, fact, type Product } from './products';

/* Problems in the registry rows, for an admin to put right in MYRA itself (the next update brings the fix in).
   Only products that came from the registry are checked. */
export type Check = { key: string; en: string; ms: string; items: string[] };
const dmy = (s: string) => { const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (!m) return null; const d = new Date(+m[3], +m[2] - 1, +m[1]); return d.getDate() === +m[1] && d.getMonth() === +m[2] - 1 ? d : null; };

export function registryChecks(all: Product[], today = new Date()): Check[] {
  const rows = all.filter(p => p.source_key);
  const sku = (p: Product) => fact(p, LABELS.sku);
  const bySku = new Map<string, Set<string>>();
  for (const p of rows) { const s = sku(p).toUpperCase(); if (s && s !== 'NA' && s !== 'N/A') { if (!bySku.has(s)) bySku.set(s, new Set()); bySku.get(s)!.add(p.title); } }
  const byName = new Map<string, number>(); for (const p of rows) byName.set(p.title, (byName.get(p.title) ?? 0) + 1);
  const checks: Check[] = [
    { key: 'sku-shared', en: 'One SKU code used for different products', ms: 'Satu kod SKU digunakan untuk produk berlainan',
      items: [...bySku].filter(([, n]) => n.size > 1).map(([s, n]) => `${s}: ${[...n].join(' / ')}`) },
    { key: 'sku-missing', en: 'No SKU code, or "NA"', ms: 'Tiada kod SKU, atau "NA"',
      items: rows.filter(p => !sku(p) || /^(NA|N\/A|-)$/i.test(sku(p))).map(p => p.title) },
    { key: 'halal', en: 'Halal ID not in the usual form (ID followed by digits)', ms: 'ID Halal bukan dalam bentuk biasa (ID diikuti angka)',
      items: rows.filter(p => { const h = fact(p, LABELS.halal); return h && !/^ID\d{8,}$/.test(h); }).map(p => `${p.title}: ${fact(p, LABELS.halal)}`) },
    { key: 'not-form', en: 'NPRA notification number not in the usual form (NOT, 9 digits, a letter)', ms: 'Nombor notifikasi NPRA bukan dalam bentuk biasa (NOT, 9 angka, satu huruf)',
      items: rows.filter(p => { const n = fact(p, LABELS.not); return n && !/^NOT\d{9}[A-Z]$/.test(n); }).map(p => `${p.title}: ${fact(p, LABELS.not)}`) },
    { key: 'active-no-not', en: 'Approved, but no notification number', ms: 'Diluluskan, tetapi tiada nombor notifikasi',
      items: rows.filter(p => p.status === 'Active' && !fact(p, LABELS.not)).map(p => p.title) },
    { key: 'expiry-form', en: 'Expiry date that is not a real DD/MM/YYYY date', ms: 'Tarikh luput yang bukan tarikh DD/MM/YYYY yang sah',
      items: rows.filter(p => { const e = fact(p, LABELS.exp); return e && !dmy(e); }).map(p => `${p.title}: ${fact(p, LABELS.exp)}`) },
    { key: 'expired-active', en: 'Still approved, but the notification expiry has passed', ms: 'Masih diluluskan, tetapi tarikh luput notifikasi telah berlalu',
      items: rows.filter(p => { const d = dmy(fact(p, LABELS.exp)); return p.status === 'Active' && d && d < today; }).map(p => `${p.title}: ${fact(p, LABELS.exp)}`) },
    { key: 'listed-twice', en: 'Listed more than once (often an old denotified notification beside the current one)', ms: 'Disenaraikan lebih sekali (selalunya notifikasi lama yang dibatalkan di sebelah yang semasa)',
      items: [...byName].filter(([, n]) => n > 1).map(([t, n]) => `${t} (${n})`) },
  ];
  return checks.filter(c => c.items.length);
}
