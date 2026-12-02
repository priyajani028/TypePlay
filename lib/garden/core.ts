import type { Glyph } from "../fonts";
import { clamp, type Shape, type XY } from "../scene";

/* ------------------------------------------------------------------ */
/* Randomness                                                          */

export type RNG = () => number;

export function rng(seed: number): RNG {
  let a = Math.floor(seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const between = (r: RNG, a: number, b: number) => a + (b - a) * r();
export const pick = <T,>(r: RNG, arr: readonly T[]) => arr[Math.floor(r() * arr.length) % arr.length];
export const seedOf = (ch: string, i: number) => ((ch.codePointAt(0) ?? 0) * 0.6180339887 + i * 0.137) % 1;

export const easeOut = (k: number) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
export const easeInOut = (k: number) => {
  k = clamp(k, 0, 1);
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
};
export const backOut = (k: number) => {
  k = clamp(k, 0, 1);
  const c1 = 1.70158;
  return 1 + (c1 + 1) * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
};

/* ------------------------------------------------------------------ */
/* Geometry                                                            */

const f1 = (v: number) => (Math.round(v * 10) / 10).toString();

export function smoothD(pts: XY[], closed = false): string {
  const n = pts.length;
  if (n < 2) return "";
  if (n === 2) return `M${f1(pts[0][0])} ${f1(pts[0][1])}L${f1(pts[1][0])} ${f1(pts[1][1])}${closed ? "Z" : ""}`;
  const get = (i: number) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${f1(c1x)} ${f1(c1y)} ${f1(c2x)} ${f1(c2y)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return closed ? d + "Z" : d;
}

export function lengths(pts: XY[]) {
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return acc;
}



/** A curving stem from (x,y) at angle (radians, 0 = up), bending as it goes. */
export function stem(x: number, y: number, len: number, angle: number, bend: number, n = 14): XY[] {
  const pts: XY[] = [[x, y]];
  let a = angle;
  const step = len / n;
  let px = x;
  let py = y;
  for (let i = 1; i <= n; i++) {
    a += bend / n;
    px += Math.sin(a) * step;
    py -= Math.cos(a) * step;
    pts.push([px, py]);
  }
  return pts;
}



/** Wobbly ellipse outline. */
export function blob(cx: number, cy: number, rx: number, ry: number, r: RNG, n = 18, irr = 0.16, rot = 0): XY[] {
  const out: XY[] = [];
  const ph = r() * 6.28;
  const ph2 = r() * 6.28;
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + irr * (0.6 * Math.sin(a * 2 + ph) + 0.4 * Math.sin(a * 3 + ph2)) + (r() - 0.5) * irr * 0.5;
    const ex = Math.cos(a) * rx * k;
    const ey = Math.sin(a) * ry * k;
    out.push([cx + ex * cr - ey * sr, cy + ex * sr + ey * cr]);
  }
  return out;
}

/** Leaf / petal outline along a midrib. profile: 0 = leaf, 1 = petal (wide tip), 2 = blade. */
export function leaf(x: number, y: number, angle: number, len: number, wid: number, curl = 0, profile = 0): { outline: XY[]; rib: XY[] } {
  const n = 10;
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  const nx = -dy;
  const ny = dx;
  const left: XY[] = [];
  const right: XY[] = [];
  const rib: XY[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const c = curl * u * u * len;
    const cx = x + dx * len * u + nx * c;
    const cy = y + dy * len * u + ny * c;
    rib.push([cx, cy]);
    let hw: number;
    if (profile === 1) hw = wid * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.65)), 0.85);
    else if (profile === 2) hw = wid * (1 - u) * Math.min(1, u * 8);
    else hw = wid * Math.pow(Math.sin(Math.PI * u), 0.9);
    left.push([cx + nx * hw, cy + ny * hw]);
    right.push([cx - nx * hw, cy - ny * hw]);
  }
  return { outline: [...left, ...right.slice(1, -1).reverse()], rib };
}

/** Rotate points around a pivot. */
export function rotate(pts: XY[], cx: number, cy: number, a: number): XY[] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
}


/* ------------------------------------------------------------------ */
/* Marks                                                               */

/** Tapered ink line (a filled ribbon), like a dip pen. */
export function ink(pts: XY[], width: number, color: string, opacity = 1, taper: "both" | "end" | "none" = "end"): Shape[] {
  if (pts.length < 2 || width <= 0) return [];
  const n = pts.length;
  const left: XY[] = [];
  const right: XY[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0];
    let ty = b[1] - a[1];
    const m = Math.hypot(tx, ty) || 1;
    tx /= m;
    ty /= m;
    const u = i / (n - 1);
    let k = 1;
    if (taper === "end") k = 1 - 0.75 * u;
    if (taper === "both") k = 0.25 + 0.75 * Math.sin(Math.PI * u);
    const hw = (width / 2) * k;
    left.push([pts[i][0] - ty * hw, pts[i][1] + tx * hw]);
    right.push([pts[i][0] + ty * hw, pts[i][1] - tx * hw]);
  }
  return [{ d: smoothD([...left, ...right.reverse()], true), fill: color, opacity }];
}





/** Hatching lines clipped roughly to a blob: a quick shading texture. */
export function hatch(cx: number, cy: number, rx: number, ry: number, angle: number, gap: number, color: string, r: RNG, opacity = 0.35, width = 0.7): Shape {
  let d = "";
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  for (let k = -rx; k <= rx; k += gap) {
    const span = Math.sqrt(Math.max(0, 1 - (k / rx) ** 2)) * ry * (0.75 + r() * 0.25);
    if (span < 1) continue;
    const ax = cx + k * c - -span * s;
    const ay = cy + k * s + -span * c;
    const bx = cx + k * c - span * s;
    const by = cy + k * s + span * c;
    d += `M${f1(ax)} ${f1(ay)}L${f1(bx)} ${f1(by)}`;
  }
  return { d, stroke: color, sw: width, opacity };
}


/* ------------------------------------------------------------------ */
/* Paper                                                               */



