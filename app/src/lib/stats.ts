/* The few statistics a study report needs, worked out in the browser. Each is the ordinary textbook test, named in the report
   beside its figure; tools/doctor-report.test.mjs checks them against values worked out elsewhere. */
export const mean = (v: readonly number[]) => v.reduce((a, b) => a + b, 0) / v.length;
/** The standard deviation of a sample (n - 1); null for one value. */
export const sd = (v: readonly number[]) => { if (v.length < 2) return null; const m = mean(v); return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)); };

const lnGamma = (x: number): number => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = x; const t = x + 5.5 - (x + 0.5) * Math.log(x + 5.5); let s = 1.000000000190015; for (const k of c) s += k / ++y; return -t + Math.log(2.5066282746310005 * s / x); };
/* the incomplete beta function, by its continued fraction */
function beta(x: number, a: number, b: number): number {
  if (x <= 0) return 0; if (x >= 1) return 1;
  if (x > (a + 1) / (a + b + 2)) return 1 - beta(1 - x, b, a);
  const front = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x)) / a; const tiny = 1e-300;
  let c = 1, d = 1 / Math.max(tiny, Math.abs(1 - (a + b) * x / (a + 1))) * Math.sign(1 - (a + b) * x / (a + 1) || 1), h = d;
  for (let m = 1; m <= 300; m++) {
    for (const n of [m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m)), -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1))]) {
      d = 1 + n * d; if (Math.abs(d) < tiny) d = tiny; c = 1 + n / c; if (Math.abs(c) < tiny) c = tiny; d = 1 / d; h *= d * c;
      if (n < 0 && Math.abs(d * c - 1) < 1e-13) return front * h;
    }
  }
  return front * h;
}
/** Student's t, two-sided. */
export const tTwoSided = (t: number, df: number) => beta(df / (df + t * t), df / 2, 0.5);

/** Under this many pairs no test is run: the report shows the figures and says so. */
export const MIN_PAIRS = 6;
/** Before and after in the same people: the paired t-test, two-sided. Null when there are too few pairs, or nothing varies. */
export function pairedT(a: readonly number[], b: readonly number[]): number | null {
  if (a.length !== b.length || a.length < MIN_PAIRS) return null; const d = b.map((x, i) => x - a[i]); const s = sd(d)!;
  if (s < 1e-12) return null;
  return tTwoSided(mean(d) / (s / Math.sqrt(d.length)), d.length - 1);
}
/** Before and after on a graded scale: the Wilcoxon signed-rank test, two-sided and exact, ties shared, no change left out.
    Null when fewer than MIN_PAIRS people were graded twice; 1 when nobody changed. */
export function signedRank(a: readonly number[], b: readonly number[]): number | null {
  if (a.length !== b.length || a.length < MIN_PAIRS) return null;
  const d = b.map((x, i) => Number((x - a[i]).toFixed(9))).filter(x => x !== 0); const n = d.length; if (!n) return 1;
  const by = d.map(Math.abs).sort((x, y) => x - y); const rank = (x: number) => by.indexOf(x) + by.lastIndexOf(x) + 2;   // twice the shared rank, so that it is a whole number
  const r = d.map(x => rank(Math.abs(x))), all = r.reduce((x, y) => x + y, 0), up = d.reduce((s, x, i) => s + (x > 0 ? r[i] : 0), 0);
  let ways = new Array<number>(all + 1).fill(0); ways[0] = 1;
  for (const k of r) { const next = ways.map(w => w / 2); for (let i = k; i <= all; i++) next[i] += ways[i - k] / 2; ways = next; }
  const low = Math.min(up, all - up); let p = 0; for (let i = 0; i <= low; i++) p += ways[i];
  return Math.min(1, 2 * p);
}
/** So many of n agreed: the chance of that many or more if the true share were `share`. Exact binomial, one-sided. */
export function atLeast(k: number, n: number, share: number): number {
  let p = 0; for (let i = k; i <= n; i++) p += Math.exp(lnGamma(n + 1) - lnGamma(i + 1) - lnGamma(n - i + 1) + i * Math.log(share) + (n - i) * Math.log(1 - share)); return Math.min(1, p);
}
/** A p value as a report prints it. */
export const pText = (p: number) => (p < 0.0001 ? '< 0.0001' : p < 0.001 ? '< 0.001' : p.toFixed(p < 0.01 ? 4 : 3).replace(/^1\.000$/, '1.00'));
export const stars = (p: number | null) => (p === null ? '' : p < 0.0001 ? '****' : p < 0.001 ? '***' : p < 0.01 ? '**' : p < 0.05 ? '*' : 'ns');
