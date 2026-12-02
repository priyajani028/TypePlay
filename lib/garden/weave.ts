import { mixHex, type Shape, type XY } from "../scene";
import { between, lengths, rng, smoothD, type RNG } from "./core";
import { curve, drawLeaf, tendril, type LeafStyle } from "./brush";
import { merge, parts, type Parts } from "./paint";

/** Something a plant can grow around: a letter, or a path you drew. */
export interface Anchor {
  ax: number;
  top: number;
  base: number;
  x1: number;
  x2: number;
  /** type size in px — everything scales from it */
  S: number;
  i: number;
  seed: number;
  /** for drawn strokes: the path itself */
  path?: XY[];
}

/** How far along a plant is. */
export interface Life {
  /** 0..1 growth */
  g: number;
  /** 0..1 withering */
  w: number;
  /** sideways sway at the tip, px */
  sway: number;
  /** 0..1 how open blooms are (the "Daybreak" motion drives this) */
  open: number;
}

export interface Kit {
  stem: string;
  stemW: number;
  leaf: LeafStyle;
  leafLen: number;
  leafWid: number;
  withered: string;
  /** draws a flower head; variant picks a species */
  bloom: (x: number, y: number, R: number, ang: number, open: number, r: RNG, variant: number, life: Life) => Parts;
  bloomSize: number;
  tendrils: boolean;
  /** how many bloom variants this kit has */
  variants: number;
}

/** Ribbon with per-point widths, so a split vine keeps one continuous taper. */
export function ribbon(pts: XY[], widths: number[], color: string, opacity = 1): Shape | null {
  if (pts.length < 2) return null;
  const left: XY[] = [];
  const right: XY[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0];
    let ty = b[1] - a[1];
    const m = Math.hypot(tx, ty) || 1;
    tx /= m;
    ty /= m;
    const hw = widths[i] / 2;
    left.push([pts[i][0] - ty * hw, pts[i][1] + tx * hw]);
    right.push([pts[i][0] + ty * hw, pts[i][1] - tx * hw]);
  }
  return { d: smoothD([...left, ...right.reverse()], true), fill: color, opacity };
}

const swayPts = (pts: XY[], dx: number): XY[] => {
  const acc = lengths(pts);
  const L = acc[acc.length - 1] || 1;
  return pts.map(([x, y], i) => [x + dx * Math.pow(acc[i] / L, 1.6), y] as XY);
};

function tangentAt(pts: XY[], i: number): number {
  const a = pts[Math.max(0, i - 1)];
  const b = pts[Math.min(pts.length - 1, i + 1)];
  return Math.atan2(b[0] - a[0], -(b[1] - a[1]));
}

/**
 * A vine that weaves through a letter: it rises from beside the letter, crosses
 * in front of the stroke, ducks behind, and ends in a bloom or a curl.
 */
export function weave(a: Anchor, kit: Kit, life: Life): { back: Parts; front: Parts } {
  const sub = (k: number) => rng(a.seed * 7919 + k * 101 + 3);
  const r = sub(0);
  const back = parts();
  const front = parts();
  const S = a.S;
  const dir = r() > 0.5 ? 1 : -1;
  const half = Math.max(S * 0.18, (a.x2 - a.x1) / 2);
  // three kinds of vine, picked per letter: rising, arching over, trailing beneath
  const kind = r();
  const wob = () => (r() - 0.5) * S * 0.22;
  let ctrl: XY[];
  if (kind < 0.45) {
    ctrl = [
      [a.ax - dir * (half + S * between(r, 0.1, 0.3)), a.base + S * between(r, -0.02, 0.12)],
      [a.ax - dir * half * 0.5 + wob(), a.base - S * 0.22 + wob()],
      [a.ax + dir * half * 0.35 + wob(), a.base - S * 0.55 + wob()],
      [a.ax + dir * (half + S * 0.18), a.top + S * 0.05 + wob()],
      [a.ax + dir * (half + S * 0.32) + wob(), a.top - S * 0.38],
      [a.ax + dir * (half + S * between(r, -0.05, 0.25)), a.top - S * between(r, 0.65, 1.05)],
    ];
  } else if (kind < 0.75) {
    ctrl = [
      [a.ax - dir * (half + S * 0.25), a.base - S * 0.15 + wob()],
      [a.ax - dir * (half + S * 0.1) + wob(), a.top + S * 0.15],
      [a.ax - dir * half * 0.3, a.top - S * between(r, 0.25, 0.45)],
      [a.ax + dir * half * 0.6 + wob(), a.top - S * between(r, 0.2, 0.4)],
      [a.ax + dir * (half + S * 0.2), a.top + S * 0.25 + wob()],
      [a.ax + dir * (half + S * 0.4), a.base - S * 0.2 + wob()],
    ];
  } else {
    ctrl = [
      [a.ax - dir * half * 0.4, a.top + S * 0.2],
      [a.ax - dir * half * 0.1 + wob(), a.base - S * 0.35],
      [a.ax + dir * half * 0.5 + wob(), a.base + S * 0.05],
      [a.ax + dir * (half + S * 0.25), a.base + S * between(r, 0.3, 0.5)],
      [a.ax + dir * (half + S * 0.55) + wob(), a.base + S * between(r, 0.15, 0.45)],
    ];
  }
  const full = swayPts(curve(ctrl, 56), life.sway);
  const pattern = r() > 0.5; // which parts pass in front
  const inFront = (u: number) => (u > 0.3 && u < 0.62 ? pattern : !pattern);
  const shown = life.g * (1 - life.w * 0.65);
  const nShow = Math.max(2, Math.round(full.length * Math.min(1, shown)));
  const vis = full.slice(0, nShow);
  const stem = mixHex(kit.stem, kit.withered, life.w);
  const W = S * kit.stemW;
  const widths = vis.map((_, i) => W * (0.35 + 0.65 * (1 - i / full.length)));

  // split the visible vine into runs by layer
  let start = 0;
  for (let i = 1; i <= vis.length; i++) {
    const u0 = start / (full.length - 1);
    const u1 = i / (full.length - 1);
    if (i === vis.length || inFront(u0) !== inFront(u1)) {
      const seg = vis.slice(start, Math.min(vis.length, i + 1));
      const sh = ribbon(seg, widths.slice(start, start + seg.length), stem);
      if (sh) (inFront(u0) ? front : back).ink.push(sh);
      start = i;
    }
  }

  // leaves
  const leafStyle: LeafStyle = { ...kit.leaf, fill: mixHex(kit.leaf.fill, kit.withered, life.w) };
  const spots = [0.14, 0.28, 0.44, 0.58, 0.74, 0.88];
  const pr = sub(1);
  const plan = spots.map(() => ({ skip: pr() < 0.18, a: pr(), l: pr(), c: pr() }));
  const variant = Math.floor(pr() * kit.variants);
  const endKind = pr();
  const sideBloom = pr() > 0.45;
  const endScale = between(pr, 0.8, 1.15);
  spots.forEach((u, k) => {
    const idx = Math.round(u * (full.length - 1));
    const pl = plan[k];
    if (idx >= vis.length - 1 || pl.skip) return;
    const lr = sub(10 + k);
    const grown = Math.min(1, (vis.length - idx) / 8);
    const side = k % 2 ? 1 : -1;
    const ang = tangentAt(full, idx) + side * (0.7 + 0.45 * pl.a) + life.w * side * 0.6;
    const L = S * kit.leafLen * (0.7 + 0.45 * pl.l) * grown * (1 - life.w * 0.3);
    const lp = drawLeaf(vis[idx][0], vis[idx][1], ang, L, S * kit.leafWid * grown, leafStyle, lr, side * (-0.05 + 0.3 * pl.c));
    merge(inFront(u) && pl.c > 0.35 ? front : back, lp);
  });

  // a tendril mid-way
  if (kit.tendrils && vis.length > full.length * 0.45) {
    const idx = Math.round(full.length * 0.42);
    const ang = tangentAt(full, idx) - dir * 0.9;
    const tp = tendril(vis[idx][0], vis[idx][1], ang, S * 0.34, dir > 0 ? -1 : 1, Math.min(1, (vis.length - idx) / 10));
    (inFront(0.42) ? front : back).ink.push(...brushThin(tp, W * 0.45, stem));
  }
  void r;

  // the bloom at the end, or a curl
  const end = vis[vis.length - 1];
  if (shown > 0.92) {
    const open = Math.min(1, (shown - 0.92) / 0.08) * life.open * (1 - life.w * 0.5);
    const ang = tangentAt(vis, vis.length - 1);
    if (endKind > 0.12) merge(front, kit.bloom(end[0], end[1], S * kit.bloomSize * endScale, ang, open, sub(40), variant, life));
    else if (kit.tendrils) front.ink.push(...brushThin(tendril(end[0], end[1], ang, S * 0.3, dir > 0 ? 1 : -1), W * 0.45, stem));
  }
  // a second bloom on a short side branch, overlapping the letter
  if (shown > 0.8 && sideBloom) {
    const idx = Math.round(full.length * 0.5);
    const p = vis[Math.min(idx, vis.length - 1)];
    const ang = tangentAt(full, idx) + dir * 1.1;
    const br = curve([p, [p[0] + Math.sin(ang) * S * 0.25, p[1] - Math.cos(ang) * S * 0.25], [p[0] + Math.sin(ang) * S * 0.42, p[1] - Math.cos(ang) * S * 0.5]], 10);
    front.ink.push(...brushThin(br, W * 0.6, stem));
    const e = br[br.length - 1];
    const open = Math.min(1, (shown - 0.8) / 0.2) * life.open * (1 - life.w * 0.5);
    merge(front, kit.bloom(e[0], e[1], S * kit.bloomSize * 0.7, ang, open, sub(41), (variant + 1) % kit.variants, life));
  }
  return { back, front };
}

function brushThin(pts: XY[], w: number, color: string): Shape[] {
  const s = ribbon(pts, pts.map((_, i) => w * (1 - (i / pts.length) * 0.7)), color);
  return s ? [s] : [];
}

/** A vine that follows a path you drew (Canvas mode). */
export function alongPath(path: XY[], S: number, kit: Kit, life: Life, seed: number): Parts {
  const out = parts();
  if (path.length < 2) return out;
  const sub = (k: number) => rng(seed * 7919 + k * 101 + 5);
  const acc = lengths(path);
  const L = acc[acc.length - 1];
  const full = swayPts(path, life.sway * Math.min(1, L / (S * 3)));
  const shown = life.g * (1 - life.w * 0.65);
  const nShow = Math.max(2, Math.round(full.length * Math.min(1, shown)));
  const vis = full.slice(0, nShow);
  const stem = mixHex(kit.stem, kit.withered, life.w);
  const W = S * kit.stemW;
  const sh = ribbon(vis, vis.map((_, i) => W * (0.4 + 0.6 * (1 - i / full.length))), stem);
  if (sh) out.ink.push(sh);
  const leafStyle: LeafStyle = { ...kit.leaf, fill: mixHex(kit.leaf.fill, kit.withered, life.w) };
  // plan every leaf first so growth never reshuffles them
  const pr = sub(0);
  const step = S * 0.42;
  const plan: { d: number; a: number; tendril: boolean; bloom: boolean; v: number }[] = [];
  for (let d = step * 0.6; d < L - step * 0.3; d += step * between(pr, 0.8, 1.2)) plan.push({ d, a: pr(), tendril: pr() > 0.78, bloom: pr() > 0.82, v: Math.floor(pr() * kit.variants) });
  plan.forEach((pl, k) => {
    let idx = acc.findIndex((v) => v >= pl.d);
    if (idx < 0) idx = acc.length - 1;
    if (idx >= vis.length - 1) return;
    const side = k % 2 ? 1 : -1;
    const grown = Math.min(1, (vis.length - idx) / 6);
    const ang = tangentAt(full, idx) + side * (0.7 + 0.4 * pl.a);
    merge(out, drawLeaf(vis[idx][0], vis[idx][1], ang, S * kit.leafLen * 0.85 * grown, S * kit.leafWid * grown, leafStyle, sub(10 + k), side * 0.15));
    if (kit.tendrils && pl.tendril) {
      const tp = tendril(vis[idx][0], vis[idx][1], ang - side * 1.4, S * 0.26, side > 0 ? 1 : -1, grown);
      out.ink.push(...brushThin(tp, W * 0.4, stem));
    }
    if (pl.bloom && grown > 0.9) merge(out, kit.bloom(vis[idx][0], vis[idx][1], S * kit.bloomSize * 0.7, ang, life.open * (1 - life.w * 0.5), sub(200 + k), pl.v, life));
  });
  if (shown > 0.92) {
    const e = vis[vis.length - 1];
    merge(out, kit.bloom(e[0], e[1], S * kit.bloomSize, tangentAt(vis, vis.length - 1), Math.min(1, (shown - 0.92) / 0.08) * life.open * (1 - life.w * 0.5), sub(99), Math.floor(sub(98)() * kit.variants), life));
  }
  return out;
}
