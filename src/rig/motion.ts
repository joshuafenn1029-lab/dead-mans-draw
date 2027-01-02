/** The maths of moving: which numbers make up a body, and curves that pass through their drawings without stopping at each. */

/** Pelvis x y turn, back, chest, neck, head; each foot x y turn; each arm upper, lower, hand; each leg thigh, shin. */
export const DX = 0, DY = 1, PEL = 2, SPI = 3, CHE = 4, NEC = 5, HEA = 6, FNX = 7, FNY = 8, FNA = 9, FFX = 10, FFY = 11, FFA = 12, AN1 = 13, AN2 = 14, HN = 15, AF1 = 16, AF2 = 17, HF = 18, LN1 = 19, LN2 = 20, LF1 = 21, LF2 = 22, COUNT = 23;

export const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);
export const smooth = (t: number): number => { const u = clamp01(t); return u * u * (3 - 2 * u); };
/** Up between a and b, down between c and d. */
export const win = (t: number, a: number, b: number, c: number, d: number): number => (t <= a || t >= d ? 0 : smooth((t - a) / (b - a)) * smooth((d - t) / (d - c)));
/** A swell from a to b that starts and ends at rest. */
export const swell = (t: number, a: number, b: number): number => { if (t <= a || t >= b) return 0; const s = Math.sin(((t - a) / (b - a)) * Math.PI); return s * s; };
/** The same angle, less than half a turn away. */
export const near = (d: number): number => d - Math.round(d / (Math.PI * 2)) * Math.PI * 2;
/** The larger of two, without a corner where they meet. `w` is how wide the meeting is. */
export const over = (a: number, b: number, w: number): number => { const d = (a - b) / w; return d > 12 ? a : d < -12 ? b : b + w * Math.log1p(Math.exp(d)); };

/** One drawing of a whole body. Trunk `m`: x y pelvis back chest neck head. `n`, `f`: near and far foot, x y angle. `a`, `b`: near and far arm, upper, lower, hand. */
export interface Key {
  t: number;
  /** `land`: arrives at speed and is stopped by the ground. `rest`: comes to a halt here. Otherwise it only passes through. */
  by?: 'land' | 'rest';
  m?: (number | null)[]; n?: [number, number, number]; f?: [number, number, number]; a?: [number, number, number]; b?: [number, number, number];
  /** Something for others to see and hear: his gun goes off, or slips out of his hand. */
  mark?: 'shot' | 'gun';
}
export interface Track { len: number; marks: { t: number; what: 'shot' | 'gun' }[]; t: Float64Array[]; v: Float64Array[]; into: Float64Array[]; out: Float64Array[] }

export function track(keys: Key[]): Track {
  const t: number[][] = [], v: number[][] = [], by: (Key['by'])[][] = [];
  for (let c = 0; c < COUNT; c++) { t.push([]); v.push([]); by.push([]); }
  const put = (k: Key, c: number, x: number | null | undefined): void => { if (x === null || x === undefined) return; t[c]!.push(k.t); v[c]!.push(x); by[c]!.push(k.by); };
  for (const k of keys) {
    k.m?.forEach((x, i) => put(k, DX + i, x)); k.n?.forEach((x, i) => put(k, FNX + i, x)); k.f?.forEach((x, i) => put(k, FFX + i, x));
    k.a?.forEach((x, i) => put(k, AN1 + i, x)); k.b?.forEach((x, i) => put(k, AF1 + i, x));
  }
  const into: Float64Array[] = [], out: Float64Array[] = [];
  for (let c = 0; c < COUNT; c++) {
    const n = t[c]!.length;
    const mi = new Float64Array(n), mo = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      // The first drawing is reached from wherever he was, so its own slope comes from what follows.
      const h1 = i + 1 < n ? t[c]![i + 1]! - t[c]![i]! : 0;
      const s1 = h1 ? (v[c]![i + 1]! - v[c]![i]!) / h1 : 0;
      const h0 = i ? t[c]![i]! - t[c]![i - 1]! : 0;
      const s0 = h0 ? (v[c]![i]! - v[c]![i - 1]!) / h0 : 0;
      let m = i === 0 ? s1 * 0.5 : i === n - 1 ? 0 : s0 * s1 <= 0 ? 0 : (s0 * h1 + s1 * h0) / (h0 + h1);
      const cap = 3 * Math.min(Math.abs(i ? s0 : s1), Math.abs(s1 || s0));
      if (i && Math.abs(m) > cap) m = Math.sign(m) * cap;
      const kind = by[c]![i];
      mi[i] = mo[i] = kind === 'rest' ? 0 : m;
      // Gravity: fastest at the moment it meets the ground.
      if (kind === 'land' && (c === DY || c === PEL)) { mi[i] = s0 * 1.75; mo[i] = 0; }
    }
    into.push(mi); out.push(mo);
  }
  return { len: keys[keys.length - 1]!.t, marks: keys.filter((k) => k.mark).map((k) => ({ t: k.t, what: k.mark! })), t: t.map((x) => Float64Array.from(x)), v: v.map((x) => Float64Array.from(x)), into, out };
}

/** Value of a channel at a moment, for a body that began at `x0` with speed `v0`. */
export function sample(tr: Track, c: number, t: number, x0: number, v0: number): number {
  const ts = tr.t[c]!;
  const n = ts.length;
  if (!n) return x0;
  let i = 0;
  while (i < n && t >= ts[i]!) i++;
  if (i === n) return tr.v[c]![n - 1]!;
  const t1 = ts[i]!;
  const t0 = i ? ts[i - 1]! : 0;
  const a = i ? tr.v[c]![i - 1]! : x0;
  const b = tr.v[c]![i]!;
  const h = t1 - t0;
  const u = (t - t0) / h;
  const ma = (i ? tr.out[c]![i - 1]! : v0) * h;
  const mb = tr.into[c]![i]! * h;
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * ma + (3 * u2 - 2 * u3) * b + (u3 - u2) * mb;
}

/** A path for a hand: through points at given moments, starting from where the hand is, at the speed it has. */
export class Route {
  private readonly k: number[] = [];
  private readonly p: [number[], number[], number[]] = [[], [], []];
  private readonly v0 = [0, 0, 0];
  n = 0;
  begin(x: number, y: number, a: number, vx: number, vy: number, va: number): void { this.n = 0; this.add(0, x, y, a); this.v0[0] = vx; this.v0[1] = vy; this.v0[2] = va; }
  add(k: number, x: number, y: number, a: number): void { const { n } = this; this.k[n] = k; this.p[0][n] = x; this.p[1][n] = y; this.p[2][n] = a; this.n = n + 1; }
  /** Everything but the start is laid down afresh each step, because the body it is measured from moves. */
  again(): void { this.n = 1; }
  at(axis: 0 | 1 | 2, k: number): number {
    const { k: ks, n } = this;
    const p = this.p[axis];
    let i = 1;
    while (i < n - 1 && k > ks[i]!) i++;
    const h = ks[i]! - ks[i - 1]!;
    const u = clamp01((k - ks[i - 1]!) / h);
    const slope = (j: number): number => (j === 0 ? this.v0[axis]! : j === n - 1 ? (0.35 * (p[j]! - p[j - 1]!)) / (ks[j]! - ks[j - 1]!) : (p[j + 1]! - p[j - 1]!) / (ks[j + 1]! - ks[j - 1]!));
    const u2 = u * u;
    const u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p[i - 1]! + (u3 - 2 * u2 + u) * h * slope(i - 1) + (3 * u2 - 2 * u3) * p[i]! + (u3 - u2) * h * slope(i);
  }
}
