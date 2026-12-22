/* The few statistics a study report needs, worked out in the browser. Each is the ordinary textbook test, named in the report
   beside its figure; tools/report-stats.test.mjs checks them against values worked out elsewhere. */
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
/* the normal distribution: the part above z, and the point below which a share q lies */
function above(z: number): number { const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.5 * x); const e = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return z >= 0 ? e / 2 : 1 - e / 2; }
function normalAt(q: number): number { let z = 0; for (let lo = -9, hi = 9, i = 0; i < 80; i++) { z = (lo + hi) / 2; if (1 - above(z) < q) lo = z; else hi = z; } return z; }
const poly = (c: readonly number[], x: number) => c.reduceRight((a, k) => a * x + k, 0);
/** Could these values come from a normal distribution: the Shapiro-Wilk test, after Royston (1995). A small p says no. Null for
    fewer than 3 values, or when they are all the same. */
export function shapiroWilk(values: readonly number[]): number | null {
  const x = [...values].sort((a, b) => a - b), n = x.length; if (n < 3 || x[n - 1] - x[0] < 1e-12) return null; const half = Math.floor(n / 2); const a = new Array<number>(half);
  if (n === 3) a[0] = Math.SQRT1_2; else {
    const m = a.fill(0).map((_, i) => normalAt((i + 1 - 0.375) / (n + 0.25))), sum = 2 * m.reduce((t, v) => t + v * v, 0), root = Math.sqrt(sum), r = 1 / Math.sqrt(n);
    const a1 = poly([0, 0.221157, -0.147981, -2.07119, 4.434685, -2.706056], r) - m[0] / root; const more = n > 5; const a2 = more ? poly([0, 0.042981, -0.293762, -1.752461, 5.682633, -3.582633], r) - m[1] / root : 0;
    const f = Math.sqrt((sum - 2 * m[0] ** 2 - (more ? 2 * m[1] ** 2 : 0)) / (1 - 2 * a1 ** 2 - 2 * a2 ** 2)); m.forEach((v, i) => { a[i] = i === 0 ? a1 : more && i === 1 ? a2 : -v / f; });
  }
  const mid = mean(x), ss = x.reduce((t, v) => t + (v - mid) ** 2, 0); const w = Math.min(1, a.reduce((t, v, i) => t + v * (x[n - 1 - i] - x[i]), 0) ** 2 / ss);
  if (n === 3) return Math.max(0, 6 / Math.PI * (Math.asin(Math.sqrt(w)) - Math.asin(Math.sqrt(0.75))));
  let y = Math.log(1 - w); const ln = Math.log(n);
  if (n <= 11) { const g = poly([-2.273, 0.459], n); if (y >= g) return 1e-99; y = -Math.log(g - y); return above((y - poly([0.544, -0.39978, 0.025054, -6.714e-4], n)) / Math.exp(poly([1.3822, -0.77857, 0.062767, -0.0020322], n))); }
  return above((y - poly([-1.5861, -0.31082, -0.083751, 0.0038915], ln)) / Math.exp(poly([-0.4803, -0.082676, 0.0030302], ln)));
}
export type Test = 't' | 'rank';
/** Before and after in the same people, as the laboratories do it: the paired t-test where the differences could be normal, the
    Wilcoxon signed-rank test where they could not, and always for a graded scale or a count. */
export function beforeAfter(a: readonly number[], b: readonly number[], graded: boolean): { test: Test; p: number | null } {
  if (a.length !== b.length || a.length < MIN_PAIRS) return { test: graded ? 'rank' : 't', p: null };
  const fits = graded ? null : shapiroWilk(b.map((x, i) => x - a[i])); return !graded && fits !== null && fits >= 0.05 ? { test: 't', p: pairedT(a, b) } : { test: 'rank', p: signedRank(a, b) };
}
/** A p value as a report prints it. */
export const pText = (p: number) => (p < 0.001 ? '< 0.001' : p.toFixed(3));
/** The marks of a chart: ** under 0.01, * under 0.05, ns otherwise. */
export const stars = (p: number | null | undefined) => (typeof p !== 'number' ? '' : p < 0.01 ? '**' : p < 0.05 ? '*' : 'ns');
