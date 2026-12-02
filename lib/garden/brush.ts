import { mixHex, type Shape, type XY } from "../scene";
import { between, blob, easeOut, ink, leaf, rotate, smoothD, type RNG } from "./core";
import { parts, type Parts } from "./paint";
import { wingShape } from "./creatures";

/* ------------------------------------------------------------------ */
/* Lines                                                               */

/** Catmull-Rom through control points, sampled to n points. */
export function curve(ctrl: XY[], n = 40): XY[] {
  if (ctrl.length < 2) return ctrl.slice();
  const out: XY[] = [];
  const segs = ctrl.length - 1;
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * segs;
    const k = Math.min(segs - 1, Math.floor(u));
    const t = u - k;
    const p0 = ctrl[Math.max(0, k - 1)];
    const p1 = ctrl[k];
    const p2 = ctrl[k + 1];
    const p3 = ctrl[Math.min(ctrl.length - 1, k + 2)];
    const t2 = t * t;
    const t3 = t2 * t;
    const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
    out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
  }
  return out;
}

/** A brush stroke: filled, tapered, with round ends. */
export function brush(pts: XY[], w: number, color: string, opacity = 1, taper: "both" | "end" | "none" = "end"): Shape[] {
  return ink(pts, w, color, opacity, taper);
}

/** A thin pen line. */
export function pen(pts: XY[], w: number, color: string, opacity = 1, closed = false): Shape {
  return { d: smoothD(pts, closed), stroke: color, sw: w, opacity };
}

/** A curling tendril (spiral) that starts at (x,y) heading `ang` (radians, 0 = up). */
export function tendril(x: number, y: number, ang: number, size: number, dir: 1 | -1, g = 1): XY[] {
  const pts: XY[] = [];
  const n = 26;
  let a = ang;
  let px = x;
  let py = y;
  const turns = 1.7;
  for (let i = 0; i <= n * g; i++) {
    const u = i / n;
    const step = (size / n) * 2.2 * (1 - u * 0.85);
    pts.push([px, py]);
    a += dir * ((turns * Math.PI * 2) / n) * (0.25 + u * 1.6);
    px += Math.sin(a) * step;
    py -= Math.cos(a) * step;
  }
  return pts;
}

/* ------------------------------------------------------------------ */
/* Leaves                                                              */

export interface LeafStyle {
  fill: string;
  vein: string;
  /** 0 = lance, 1 = round, 2 = blade (grass), 3 = heart (ivy-ish) */
  shape?: 0 | 1 | 2 | 3;
  veins?: boolean;
  outline?: string;
}

export function leafOutline(x: number, y: number, ang: number, len: number, wid: number, shape = 0, curl = 0) {
  if (shape === 3) {
    // heart / ivy: three lobes
    const lf = leaf(x, y, ang, len, wid, curl, 1);
    const side = (s: number) => leaf(x, y, ang + s * 0.9, len * 0.62, wid * 0.7, curl, 1).outline;
    return { outline: lf.outline, rib: lf.rib, extra: [side(1), side(-1)] };
  }
  const lf = leaf(x, y, ang, len, wid, curl, shape === 1 ? 1 : shape === 2 ? 2 : 0);
  return { outline: lf.outline, rib: lf.rib, extra: [] as XY[][] };
}

export function drawLeaf(x: number, y: number, ang: number, len: number, wid: number, st: LeafStyle, r: RNG, curl = 0): Parts {
  const out = parts();
  if (len < 1) return out;
  const lf = leafOutline(x, y, ang, len, wid, st.shape ?? 0, curl);
  for (const e of lf.extra) out.wash.push({ d: smoothD(e, true), fill: st.fill });
  out.wash.push({ d: smoothD(lf.outline, true), fill: st.fill });
  if (st.outline) out.ink.push(pen(lf.outline, Math.max(0.6, len * 0.012), st.outline, 0.7, true));
  // the drawn midrib, in the light vein colour (like a scratched line)
  out.ink.push(...brush(lf.rib.slice(1, 9), Math.max(0.8, wid * 0.1), st.vein, 0.95, "end"));
  if (st.veins !== false && st.shape !== 2) {
    let d = "";
    for (let k = 3; k < 8; k += 2) {
      const [vx, vy] = lf.rib[k];
      const [nx, ny] = lf.rib[k + 1];
      const ta = Math.atan2(nx - vx, -(ny - vy));
      [-1, 1].forEach((s) => {
        const a = ta + s * 0.75;
        const L = wid * (0.75 - k * 0.05);
        d += `M${vx.toFixed(1)} ${vy.toFixed(1)}q${(Math.sin(a) * L * 0.4).toFixed(1)} ${(-Math.cos(a) * L * 0.2).toFixed(1)} ${(Math.sin(a) * L).toFixed(1)} ${(-Math.cos(a) * L).toFixed(1)}`;
      });
    }
    out.ink.push({ d, stroke: st.vein, sw: Math.max(0.6, wid * 0.05), opacity: 0.85 });
  }
  void r;
  return out;
}

/* ------------------------------------------------------------------ */
/* Blooms                                                              */

export interface BloomColors {
  petal: string;
  shade: string;
  detail: string;
  center: string;
  line: string;
}

/** Cabbage rose: a scalloped mass with drawn spiral line work (the Type Garden look). */
export function rose(x: number, y: number, R: number, c: BloomColors, r: RNG, open = 1, rot = 0): Parts {
  const out = parts();
  if (open <= 0.02) return out;
  const k = easeOut(open);
  const Rk = R * k;
  const n = 34;
  const ph = r() * 6;
  const outline: XY[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const sc = 1 + 0.1 * Math.abs(Math.sin(a * 4.5 + ph)) + (r() - 0.5) * 0.05;
    outline.push([x + Math.cos(a) * Rk * sc, y + Math.sin(a) * Rk * 0.86 * sc]);
  }
  const body = rotate(outline, x, y, rot);
  out.wash.push({ d: smoothD(body, true), fill: c.petal });
  out.wash.push({ d: smoothD(rotate(blob(x + Rk * 0.12, y + Rk * 0.3, Rk * 0.6, Rk * 0.38, r, 14, 0.2), x, y, rot), true), fill: c.shade, opacity: 0.35 });
  // spiral heart
  const spiral: XY[] = [];
  for (let i = 0; i <= 50; i++) {
    const u = i / 50;
    const a = u * Math.PI * 2 * 2.4 + ph;
    const rad = Rk * 0.55 * u;
    spiral.push([x - Rk * 0.08 + Math.cos(a) * rad, y - Rk * 0.1 + Math.sin(a) * rad * 0.8]);
  }
  out.ink.push(pen(rotate(spiral, x, y, rot), Math.max(1, R * 0.045), c.detail, 0.95));
  // scalloped petal lines
  let d = "";
  for (let row = 0; row < 2; row++) {
    const yy = y + Rk * (0.32 + row * 0.22);
    const span = Rk * (0.75 - row * 0.18);
    const waves = 4 - row;
    let s = `M${(x - span).toFixed(1)} ${yy.toFixed(1)}`;
    for (let i = 0; i < waves; i++) {
      const x0 = x - span + ((2 * span) / waves) * i;
      const x1 = x0 + (2 * span) / waves;
      s += `Q${((x0 + x1) / 2).toFixed(1)} ${(yy + Rk * 0.16).toFixed(1)} ${x1.toFixed(1)} ${yy.toFixed(1)}`;
    }
    d += s;
  }
  out.ink.push({ d, stroke: c.detail, sw: Math.max(1, R * 0.04), opacity: 0.9 });
  return out;
}

/** Daisy / chamomile: separate white petals, domed golden centre. tilt squashes it into perspective. */
export function daisy(x: number, y: number, R: number, c: BloomColors, r: RNG, open = 1, tilt = 0.8, rot = 0, petals = 16): Parts {
  const out = parts();
  if (open <= 0.02) return out;
  const k = easeOut(open);
  const off = r() * Math.PI;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < petals; i++) {
      if ((i % 2) !== pass) continue;
      const a = off + (i / petals) * Math.PI * 2 + (r() - 0.5) * 0.1;
      const L = R * k * between(r, 0.85, 1.05);
      const lf = leaf(x, y, a, L, R * 0.14, (r() - 0.5) * 0.15, 1);
      const pts = rotate(lf.outline.map(([px, py]) => [px, y + (py - y) * tilt] as XY), x, y, rot);
      out.wash.push({ d: smoothD(pts, true), fill: pass ? c.shade : c.petal });
      out.ink.push(pen(pts, Math.max(0.6, R * 0.02), c.line, 0.45, true));
    }
  }
  const cr = R * 0.27;
  const disc = rotate(blob(x, y, cr, cr * (0.6 + tilt * 0.4), r, 14, 0.06), x, y, rot);
  out.wash.push({ d: smoothD(disc, true), fill: c.center });
  out.ink.push(pen(disc, Math.max(0.8, R * 0.03), mixHex(c.center, "#000000", 0.4), 0.7, true));
  let d = "";
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2;
    const q = Math.sqrt(r()) * cr * 0.75;
    const px = x + Math.cos(a) * q;
    const py = y + Math.sin(a) * q * tilt;
    d += `M${(px - 0.8).toFixed(1)} ${py.toFixed(1)}h1.6`;
  }
  out.ink.push({ d, stroke: mixHex(c.center, "#000000", 0.5), sw: Math.max(1.2, R * 0.04), opacity: 0.7 });
  return out;
}

/** Thistle / knapweed: scaly green bulb and a spray of violet threads. */
export function thistle(x: number, y: number, R: number, c: BloomColors, bulb: string, r: RNG, open = 1, rot = 0): Parts {
  const out = parts();
  if (open <= 0.02) return out;
  const k = easeOut(open);
  const bx = x;
  const by = y + R * 0.35;
  const bulbPts = rotate(blob(bx, by, R * 0.34, R * 0.42, r, 14, 0.06), x, y, rot);
  out.wash.push({ d: smoothD(bulbPts, true), fill: bulb });
  let d = "";
  for (let row = 0; row < 4; row++) {
    for (let i = -2; i <= 2; i++) {
      const sx = bx + i * R * 0.12 + (row % 2) * R * 0.06;
      const sy = by - R * 0.25 + row * R * 0.16;
      d += `M${(sx - R * 0.05).toFixed(1)} ${sy.toFixed(1)}q${(R * 0.05).toFixed(1)} ${(R * 0.08).toFixed(1)} ${(R * 0.1).toFixed(1)} 0`;
    }
  }
  out.ink.push({ d, stroke: mixHex(bulb, "#000000", 0.45), sw: Math.max(0.7, R * 0.025), opacity: 0.8 });
  // threads
  const n = 26;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + ((i / (n - 1)) - 0.5) * 2.1 + (r() - 0.5) * 0.08;
    const L = R * k * between(r, 0.75, 1.05);
    const sx = bx + Math.cos(a) * R * 0.18;
    const sy = by - R * 0.32;
    const pts = rotate([[sx, sy], [sx + Math.cos(a) * L * 0.5, sy + Math.sin(a) * L * 0.55], [sx + Math.cos(a) * L, sy + Math.sin(a) * L]], x, y, rot);
    out.wash.push(...brush(pts, R * 0.075, i % 3 === 0 ? c.shade : c.petal, 0.95, "end"));
  }
  return out;
}

/** Poppy: four crinkled cupped petals, dark heart. */
export function poppy(x: number, y: number, R: number, c: BloomColors, r: RNG, open = 1, rot = 0): Parts {
  const out = parts();
  if (open <= 0.02) return out;
  const k = easeOut(open);
  const off = r() * Math.PI;
  for (let i = 0; i < 4; i++) {
    const a = off + (i / 4) * Math.PI * 2;
    const p = rotate(blob(x + Math.cos(a) * R * 0.4 * k, y + Math.sin(a) * R * 0.32 * k, R * 0.6 * k, R * 0.48 * k, r, 18, 0.12, a), x, y, rot);
    out.wash.push({ d: smoothD(p, true), fill: i % 2 ? c.shade : c.petal });
    // crinkle lines
    const [cx, cy] = [x + Math.cos(a) * R * 0.55 * k, y + Math.sin(a) * R * 0.45 * k];
    out.ink.push(pen([[x + Math.cos(a) * R * 0.2, y + Math.sin(a) * R * 0.16], [cx + Math.cos(a + 0.4) * R * 0.1, cy], [cx + Math.cos(a) * R * 0.25, cy + Math.sin(a) * R * 0.2]], Math.max(0.8, R * 0.025), c.detail, 0.7));
  }
  out.wash.push({ d: smoothD(blob(x, y, R * 0.17, R * 0.15, r, 10, 0.1), true), fill: c.center });
  let d = "";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    d += `M${x.toFixed(1)} ${y.toFixed(1)}l${(Math.cos(a) * R * 0.28).toFixed(1)} ${(Math.sin(a) * R * 0.24).toFixed(1)}`;
  }
  out.ink.push({ d, stroke: c.center, sw: Math.max(0.8, R * 0.025), opacity: 0.85 });
  return out;
}

/** Cornflower / aster: ragged rays. */
export function aster(x: number, y: number, R: number, c: BloomColors, r: RNG, open = 1, tilt = 0.85, rot = 0): Parts {
  const out = parts();
  if (open <= 0.02) return out;
  const k = easeOut(open);
  const n = 11;
  const off = r() * 6;
  for (let i = 0; i < n; i++) {
    const a = off + (i / n) * Math.PI * 2;
    const L = R * k;
    const base: XY = [x + Math.cos(a) * R * 0.12, y + Math.sin(a) * R * 0.12 * tilt];
    const tip: XY = [x + Math.cos(a) * L, y + Math.sin(a) * L * tilt];
    const side = (s: number): XY => [tip[0] + Math.cos(a + s * 1.3) * R * 0.13, tip[1] + Math.sin(a + s * 1.3) * R * 0.13 * tilt];
    const pts = rotate([base, side(-1), [tip[0] + Math.cos(a) * R * 0.08, tip[1] + Math.sin(a) * R * 0.08 * tilt], side(1)], x, y, rot);
    out.wash.push({ d: smoothD([...pts, base], true), fill: i % 3 ? c.petal : c.shade });
  }
  out.wash.push({ d: smoothD(blob(x, y, R * 0.18, R * 0.15, r, 10, 0.1), true), fill: c.center });
  return out;
}

/** Bell (harebell / bluebell / moonflower trumpet). Hangs from (x,y) pointing at angle `ang` (0 = down). */
export function bell(x: number, y: number, R: number, c: BloomColors, r: RNG, open = 1, ang = 0, flare = 1): Parts {
  const out = parts();
  if (open <= 0.02) return out;
  const k = easeOut(open);
  const L = R * 1.15 * k;
  const W = R * 0.55 * (0.5 + 0.5 * k) * flare;
  const shape: XY[] = [
    [x - R * 0.14, y],
    [x - W * 0.55, y + L * 0.55],
    [x - W, y + L * 0.95],
    [x - W * 0.45, y + L * 0.85],
    [x, y + L],
    [x + W * 0.45, y + L * 0.85],
    [x + W, y + L * 0.95],
    [x + W * 0.55, y + L * 0.55],
    [x + R * 0.14, y],
  ];
  const pts = rotate(shape, x, y, ang);
  out.wash.push({ d: smoothD(pts, true), fill: c.petal });
  out.wash.push({ d: smoothD(rotate(shape.slice(0, 5).concat([[x, y + L * 0.2]]), x, y, ang), true), fill: c.shade, opacity: 0.55 });
  out.ink.push(pen(rotate([[x, y + L * 0.15], [x, y + L * 0.85]], x, y, ang), Math.max(0.8, R * 0.03), c.detail, 0.8));
  void r;
  return out;
}

/** A closed bud on a little calyx. */
export function bud(x: number, y: number, R: number, c: BloomColors, calyx: string, r: RNG, ang = 0): Parts {
  const out = parts();
  const b = rotate(blob(x, y - R * 0.5, R * 0.32, R * 0.55, r, 12, 0.05), x, y, ang);
  out.wash.push({ d: smoothD(b, true), fill: c.petal });
  [-1, 1].forEach((s) => {
    const lf = leaf(x, y, ang + s * 0.5, R * 0.6, R * 0.14, s * 0.2);
    out.wash.push({ d: smoothD(lf.outline, true), fill: calyx });
  });
  out.ink.push(pen(rotate([[x, y - R * 0.2], [x + R * 0.05, y - R * 0.9]], x, y, ang), Math.max(0.7, R * 0.04), c.detail, 0.7));
  return out;
}

/** A bunch of berries. */
export function berries(x: number, y: number, R: number, color: string, hi: string, r: RNG, n = 5): Parts {
  const out = parts();
  let hl = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r();
    const d = i === 0 ? 0 : R * 0.9;
    const bx = x + Math.cos(a) * d;
    const by = y + Math.sin(a) * d * 0.8;
    out.wash.push({ d: smoothD(blob(bx, by, R * 0.55, R * 0.55, r, 10, 0.05), true), fill: color });
    hl += `M${(bx - R * 0.22).toFixed(1)} ${(by - R * 0.15).toFixed(1)}a${(R * 0.12).toFixed(1)} ${(R * 0.12).toFixed(1)} 0 1 0 ${(R * 0.24).toFixed(1)} 0a${(R * 0.12).toFixed(1)} ${(R * 0.12).toFixed(1)} 0 1 0 ${(-R * 0.24).toFixed(1)} 0Z`;
  }
  out.ink.push({ d: hl, fill: hi, opacity: 0.9 });
  return out;
}

/** Wild grass with a nodding seed head (the meadow references). */
export function seedGrass(x: number, y: number, H: number, color: string, head: string, r: RNG, sway = 0, g = 1): Parts {
  const out = parts();
  const lean = between(r, -0.25, 0.25);
  const ctrl: XY[] = [
    [x, y],
    [x + Math.sin(lean) * H * 0.5 + sway * 0.4, y - H * 0.5],
    [x + Math.sin(lean) * H + sway, y - H * g],
  ];
  const pts = curve(ctrl, 18).slice(0, Math.max(2, Math.round(19 * g)));
  out.ink.push(...brush(pts, Math.max(1, H * 0.012), color, 0.9, "end"));
  if (g > 0.6) {
    const [tx, ty] = pts[pts.length - 1];
    for (let i = 0; i < 7; i++) {
      const u = i / 7;
      const side = i % 2 ? 1 : -1;
      const gx = tx - (tx - pts[pts.length - 6][0]) * u * 1.2;
      const gy = ty + H * 0.22 * u;
      const lf = leaf(gx, gy, lean + side * 0.5 + Math.PI * 0.05, H * 0.07, H * 0.012, side * 0.2, 0);
      out.wash.push({ d: smoothD(lf.outline, true), fill: head });
    }
  }
  return out;
}

/** A grass blade clump. */
export function blades(x: number, y: number, H: number, color: string, r: RNG, sway = 0, n = 5, g = 1): Parts {
  const out = parts();
  for (let i = 0; i < n; i++) {
    const a = ((i / (n - 1)) - 0.5) * 1.1 + (r() - 0.5) * 0.2 + sway * 0.003;
    const lf = leaf(x + (i - n / 2) * H * 0.03, y, a, H * between(r, 0.5, 1) * easeOut(g), H * 0.035, a * 0.5, 2);
    out.wash.push({ d: smoothD(lf.outline, true), fill: i % 2 ? color : mixHex(color, "#000000", 0.15) });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Creatures                                                           */


export interface WingColors {
  wing: string;
  edge: string;
  spot: string;
  body: string;
}

/** Butterfly in the hand-drawn style. open: 1 = flat, 0 = edge-on. angle: 0 = head up. */
export function butterflyB(x: number, y: number, size: number, angle: number, open: number, c: WingColors, shape: 0 | 1 | 2 = 1, alpha = 1): Parts {
  const out = parts();
  const k = Math.max(0.08, Math.abs(open));
  const place = (pts: XY[], side: number) => rotate(pts.map(([px, py]) => [x + px * side * k, y + py] as XY), x, y, angle);
  const toRoot = (pts: XY[], f: number) => pts.map(([px, py]) => [pts[0][0] + (px - pts[0][0]) * f, pts[0][1] + (py - pts[0][1]) * f] as XY);
  [1, -1].forEach((side) => {
    [false, true].forEach((fore) => {
      const base = wingShape(shape, fore, size);
      const outer = place(base, side);
      const inner = place(toRoot(base, 0.74), side);
      out.wash.push({ d: smoothD(outer, true), fill: c.edge, opacity: alpha });
      out.wash.push({ d: smoothD(inner, true), fill: c.wing, opacity: alpha });
      if (fore) {
        const tip = base[3];
        const sp = place([[tip[0] * 0.82, tip[1] * 0.82]], side)[0];
        const sp2 = place([[tip[0] * 0.66, tip[1] * 0.9]], side)[0];
        const r1 = size * 0.06 * k;
        out.ink.push({ d: `M${sp[0] - r1} ${sp[1]}a${r1} ${r1} 0 1 0 ${r1 * 2} 0a${r1} ${r1} 0 1 0 ${-r1 * 2} 0ZM${sp2[0] - r1 * 0.7} ${sp2[1]}a${r1 * 0.7} ${r1 * 0.7} 0 1 0 ${r1 * 1.4} 0a${r1 * 0.7} ${r1 * 0.7} 0 1 0 ${-r1 * 1.4} 0Z`, fill: c.spot, opacity: alpha });
      }
      // a couple of drawn veins
      const v = place([base[0], [base[2][0] * 0.6, base[2][1] * 0.6]], side);
      out.ink.push(pen(v, Math.max(0.5, size * 0.02), c.edge, 0.6 * alpha));
    });
  });
  const body = rotate(blob(x, y + size * 0.08, size * 0.07, size * 0.4, (() => { let s = 0.3; return () => (s = (s * 9301 + 49297) % 233280 / 233280); })(), 10, 0.04), x, y, angle);
  out.ink.push({ d: smoothD(body, true), fill: c.body, opacity: alpha });
  [1, -1].forEach((s) => {
    const ant = rotate([[x, y - size * 0.3], [x + s * size * 0.12, y - size * 0.6], [x + s * size * 0.22, y - size * 0.7]], x, y, angle);
    out.ink.push(pen(ant, Math.max(0.6, size * 0.025), c.body, alpha));
  });
  return out;
}

/** A small bumblebee. */
export function bee(x: number, y: number, s: number, angle: number, flap: number, body: string, band: string, wing: string): Parts {
  const out = parts();
  const r = (() => { let v = 0.7; return () => (v = (v * 9301 + 49297) % 233280 / 233280); })();
  [-1, 1].forEach((side) => {
    const w = rotate(blob(x + side * s * 0.35, y - s * 0.45, s * 0.4, s * 0.25 * (0.4 + 0.6 * Math.abs(flap)), r, 10, 0.05, side * 0.5), x, y, angle);
    out.wash.push({ d: smoothD(w, true), fill: wing, opacity: 0.75 });
  });
  const b = rotate(blob(x, y, s * 0.55, s * 0.38, r, 12, 0.05), x, y, angle);
  out.wash.push({ d: smoothD(b, true), fill: body });
  let d = "";
  for (let i = -1; i <= 1; i++) {
    const pts = rotate([[x + i * s * 0.22, y - s * 0.34], [x + i * s * 0.22 + s * 0.03, y + s * 0.34]], x, y, angle);
    d += `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}L${pts[1][0].toFixed(1)} ${pts[1][1].toFixed(1)}`;
  }
  out.ink.push({ d, stroke: band, sw: s * 0.13, opacity: 0.9 });
  return out;
}

/* ------------------------------------------------------------------ */
/* Forest floor                                                        */

export interface ShroomColors {
  cap: string;
  capShade: string;
  spots: string;
  stalk: string;
  line: string;
}

/** A toadstool standing at (x, y). kind: 0 amanita, 1 bolete, 2 slender bonnet, 3 parasol. */
export function toadstool(x: number, y: number, H: number, kind: number, c: ShroomColors, r: RNG, g = 1, lean = 0): Parts {
  const out = parts();
  if (g <= 0.02) return out;
  const k = easeOut(g);
  const h = H * (kind === 3 ? 1 : kind === 2 ? 0.85 : kind === 1 ? 0.55 : 0.7) * k;
  const sw = H * (kind === 1 ? 0.22 : kind === 2 ? 0.07 : kind === 3 ? 0.06 : 0.12);
  const top: XY = [x + Math.sin(lean) * h, y - h];
  const stalk: XY[] = [
    [x - sw * (kind === 1 ? 0.75 : 0.6), y],
    [x - sw * 0.5 + (top[0] - x) * 0.5, y - h * 0.5],
    [top[0] - sw * 0.42, top[1]],
    [top[0] + sw * 0.42, top[1]],
    [x + sw * 0.5 + (top[0] - x) * 0.5, y - h * 0.5],
    [x + sw * (kind === 1 ? 0.75 : 0.6), y],
  ];
  out.wash.push({ d: smoothD(stalk, true), fill: c.stalk });
  out.ink.push(pen([[x + sw * 0.25, y - h * 0.1], [top[0] + sw * 0.18, top[1] + h * 0.2]], Math.max(0.6, H * 0.012), c.line, 0.35));
  if (kind === 0) out.ink.push(pen([[top[0] - sw * 0.75, top[1] + h * 0.25], [top[0], top[1] + h * 0.33], [top[0] + sw * 0.75, top[1] + h * 0.25]], Math.max(0.8, H * 0.018), c.line, 0.6));
  const cw = H * (kind === 1 ? 0.42 : kind === 2 ? 0.17 : kind === 3 ? 0.5 : 0.4) * backOutK(g);
  const ch = H * (kind === 1 ? 0.3 : kind === 2 ? 0.3 : kind === 3 ? 0.14 : 0.28) * backOutK(g);
  const cap: XY[] = [];
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * (i / n);
    const prof = kind === 2 ? Math.pow(Math.sin(a), 0.6) * (1 + 0.7 * Math.exp(-((i / n - 0.5) ** 2) * 30)) : kind === 3 ? Math.pow(Math.sin(a), 0.45) : Math.pow(Math.sin(a), 0.75);
    cap.push([top[0] - Math.cos(a) * cw, top[1] - prof * ch]);
  }
  cap.push([top[0] + cw * 0.9, top[1] + ch * 0.12], [top[0], top[1] + ch * 0.2], [top[0] - cw * 0.9, top[1] + ch * 0.12]);
  const capR = rotate(cap, top[0], top[1], lean * 0.6);
  out.wash.push({ d: smoothD(capR, true), fill: c.cap });
  out.wash.push({ d: smoothD(rotate(blob(top[0] + cw * 0.3, top[1] - ch * 0.45, cw * 0.45, ch * 0.4, r, 12, 0.2), top[0], top[1], lean * 0.6), true), fill: c.capShade, opacity: 0.5 });
  // gills
  let d = "";
  for (let i = -4; i <= 4; i++) {
    const gx = top[0] + (i / 4.5) * cw * 0.85;
    d += `M${gx.toFixed(1)} ${(top[1] + ch * 0.12).toFixed(1)}L${(top[0] + (gx - top[0]) * 0.25).toFixed(1)} ${(top[1] + ch * 0.04).toFixed(1)}`;
  }
  if (kind !== 2) out.ink.push({ d, stroke: c.line, sw: Math.max(0.5, H * 0.008), opacity: 0.45 });
  if (kind === 0 || kind === 3) {
    let sp = "";
    for (let i = 0; i < (kind === 0 ? 9 : 14); i++) {
      const u = r();
      const v = r();
      const px = top[0] + (u - 0.5) * cw * 1.6;
      const py = top[1] - ch * (0.2 + v * 0.65) * Math.sin(Math.PI * u);
      const rr = H * (kind === 0 ? between(r, 0.02, 0.04) : 0.012);
      sp += `M${(px - rr).toFixed(1)} ${py.toFixed(1)}a${rr.toFixed(1)} ${(rr * 0.8).toFixed(1)} 0 1 0 ${(rr * 2).toFixed(1)} 0a${rr.toFixed(1)} ${(rr * 0.8).toFixed(1)} 0 1 0 ${(-rr * 2).toFixed(1)} 0Z`;
    }
    out.ink.push({ d: sp, fill: c.spots, opacity: 0.95 });
  }
  out.ink.push(pen(capR.slice(0, n + 1), Math.max(0.7, H * 0.014), c.line, 0.55));
  return out;
}

function backOutK(k: number) {
  k = Math.max(0, Math.min(1, k));
  const c1 = 1.70158;
  return 1 + (c1 + 1) * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
}

/** A mossy mound with stipple. */
export function moss(x: number, y: number, w: number, color: string, dark: string, r: RNG, g = 1): Parts {
  const out = parts();
  if (g <= 0.02) return out;
  const k = easeOut(g);
  const pts: XY[] = [];
  const n = 16;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    pts.push([x - w / 2 + w * u, y - Math.sin(Math.PI * u) * w * 0.2 * k * (1 + 0.25 * Math.sin(u * 23 + r() * 2))]);
  }
  pts.push([x + w / 2, y + w * 0.04], [x - w / 2, y + w * 0.04]);
  out.wash.push({ d: smoothD(pts, true), fill: color });
  let d = "";
  for (let i = 0; i < 26; i++) {
    const px = x + (r() - 0.5) * w * 0.85;
    const py = y - r() * w * 0.15 * k;
    d += `M${px.toFixed(1)} ${py.toFixed(1)}l1.2 -1.6`;
  }
  out.ink.push({ d, stroke: dark, sw: 1.2, opacity: 0.6 });
  return out;
}

/** Fern frond with a curled fiddlehead tip. */
export function frond(x: number, y: number, len: number, ang: number, color: string, vein: string, r: RNG, g = 1, sway = 0): Parts {
  const out = parts();
  if (g <= 0.02) return out;
  const n = 18;
  const pts: XY[] = [[x, y]];
  let a = ang;
  let px = x;
  let py = y;
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    a += 0.05 + (u > 0.8 ? 0.35 : 0) + (sway * 0.0012) / n;
    const step = (len / n) * (u > 0.8 ? 0.6 : 1);
    px += Math.sin(a) * step;
    py -= Math.cos(a) * step;
    pts.push([px, py]);
  }
  const shown = Math.max(2, Math.round(pts.length * easeOut(g)));
  const vis = pts.slice(0, shown);
  out.ink.push(...brush(vis, Math.max(1.2, len * 0.025), color, 1, "end"));
  for (let i = 1; i < vis.length - 1; i++) {
    const u = i / n;
    if (u > 0.82) continue;
    const [lx, ly] = vis[i];
    const t = Math.atan2(vis[i + 1][0] - lx, -(vis[i + 1][1] - ly));
    [-1, 1].forEach((s) => {
      const L = len * 0.2 * (1 - u * 0.8);
      const lf = leaf(lx, ly, t + s * 1.05, L, L * 0.2, s * 0.15);
      out.wash.push({ d: smoothD(lf.outline, true), fill: color });
      out.ink.push(pen(lf.rib.slice(1, 8), Math.max(0.5, L * 0.04), vein, 0.7));
    });
  }
  void r;
  return out;
}

/** A snail. */
export function snail(x: number, y: number, s: number, shell: string, body: string, line: string, dir = 1): Parts {
  const out = parts();
  const r = (() => { let v = 0.41; return () => (v = (v * 9301 + 49297) % 233280 / 233280); })();
  const foot: XY[] = [[x - dir * s * 0.9, y], [x - dir * s * 0.2, y - s * 0.12], [x + dir * s * 0.6, y - s * 0.1], [x + dir * s * 0.95, y - s * 0.45], [x + dir * s * 1.05, y - s * 0.05], [x + dir * s * 0.4, y + s * 0.06], [x - dir * s * 0.9, y + s * 0.04]];
  out.wash.push({ d: smoothD(foot, true), fill: body });
  out.ink.push(pen([[x + dir * s * 0.95, y - s * 0.45], [x + dir * s * 1.05, y - s * 0.85]], Math.max(0.7, s * 0.05), line, 0.8));
  out.ink.push(pen([[x + dir * s * 0.88, y - s * 0.42], [x + dir * s * 0.8, y - s * 0.75]], Math.max(0.7, s * 0.05), line, 0.8));
  const sh = blob(x - dir * s * 0.05, y - s * 0.5, s * 0.55, s * 0.5, r, 16, 0.04);
  out.wash.push({ d: smoothD(sh, true), fill: shell });
  out.ink.push(pen(tendril(x - dir * s * 0.05, y - s * 0.95, dir * 1.6, s * 0.7, dir > 0 ? 1 : -1), Math.max(0.8, s * 0.06), line, 0.7));
  return out;
}

/* ------------------------------------------------------------------ */
/* Water                                                               */

export function lilyPad(x: number, y: number, R: number, tilt: number, notch: number, fill: string, vein: string, r: RNG): Parts {
  const out = parts();
  const pts: XY[] = [[x, y]];
  const n = 26;
  for (let i = 0; i <= n; i++) {
    const a = notch + 0.2 + (i / n) * (Math.PI * 2 - 0.4);
    const k = 1 + (r() - 0.5) * 0.04;
    pts.push([x + Math.cos(a) * R * k, y + Math.sin(a) * R * tilt * k]);
  }
  out.wash.push({ d: smoothD(pts, true), fill });
  let d = "";
  for (let i = 1; i < 10; i++) {
    const a = notch + (i / 10) * Math.PI * 2;
    d += `M${x.toFixed(1)} ${y.toFixed(1)}L${(x + Math.cos(a) * R * 0.88).toFixed(1)} ${(y + Math.sin(a) * R * tilt * 0.88).toFixed(1)}`;
  }
  out.ink.push({ d, stroke: vein, sw: Math.max(0.6, R * 0.025), opacity: 0.6 });
  return out;
}

/** Water lily / lotus seen from the side: pointed petals in two rings, sorted back to front. */
export function waterLily(x: number, y: number, R: number, petal: string, inner: string, center: string, line: string, r: RNG, open = 1): Parts {
  const out = parts();
  if (open <= 0.02) return out;
  const o = easeOut(open);
  const ring = (n: number, len: number, wid: number, lift: number, col: string, off: number) => {
    const ps: { pts: XY[]; depth: number }[] = [];
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2;
      const ang = Math.atan2(Math.cos(a) * 0.9, -(Math.sin(a) * 0.35 - lift));
      const lf = leaf(x + Math.cos(a) * R * 0.08, y + Math.sin(a) * R * 0.04, ang, len * o, wid, 0, 0);
      ps.push({ pts: lf.outline, depth: Math.sin(a) });
    }
    ps.sort((p, q) => p.depth - q.depth);
    for (const p of ps) {
      out.wash.push({ d: smoothD(p.pts, true), fill: col });
      out.ink.push(pen(p.pts, Math.max(0.5, R * 0.015), line, 0.35, true));
    }
  };
  ring(10, R, R * 0.2, 0.45, petal, r() * 3);
  ring(7, R * 0.72, R * 0.17, 1.2, inner, r() * 3);
  out.wash.push({ d: smoothD(blob(x, y - R * 0.12, R * 0.15, R * 0.1, r, 10, 0.1), true), fill: center });
  return out;
}

/** Dragonfly. */
export function dragonfly(x: number, y: number, s: number, angle: number, flap: number, body: string, wing: string): Parts {
  const out = parts();
  const r = (() => { let v = 0.13; return () => (v = (v * 9301 + 49297) % 233280 / 233280); })();
  [-1, 1].forEach((side) => {
    [0, 1].forEach((k) => {
      const w = rotate(blob(x + side * s * 0.55, y - s * (0.15 - k * 0.22), s * 0.55, s * 0.12 * (0.5 + 0.5 * Math.abs(flap)), r, 10, 0.05, side * (k ? 0.15 : -0.15)), x, y, angle);
      out.wash.push({ d: smoothD(w, true), fill: wing, opacity: 0.55 });
    });
  });
  out.ink.push(...brush(rotate([[x, y - s * 0.3], [x, y + s * 0.9]], x, y, angle), s * 0.09, body, 1, "end"));
  out.ink.push({ d: smoothD(rotate(blob(x, y - s * 0.32, s * 0.09, s * 0.09, r, 8, 0.05), x, y, angle), true), fill: body });
  return out;
}

/* ------------------------------------------------------------------ */
/* Orchard & night                                                     */

export function fruit(x: number, y: number, R: number, color: string, hi: string, stalk: string, shape: 0 | 1 | 2 = 0, r?: RNG): Parts {
  const out = parts();
  const rr = r ?? (() => { let v = 0.7; return () => (v = (v * 9301 + 49297) % 233280 / 233280); })();
  const body = shape === 1 ? [...blob(x, y + R * 0.3, R * 0.85, R * 0.75, rr, 12, 0.04).slice(0, 7), ...blob(x, y - R * 0.35, R * 0.5, R * 0.55, rr, 12, 0.04).slice(6, 12)] : shape === 2 ? blob(x, y, R * 0.7, R, rr, 12, 0.04) : blob(x, y, R, R * 0.92, rr, 12, 0.04);
  out.ink.push(pen([[x, y - R * 0.85], [x + R * 0.15, y - R * 1.4]], Math.max(0.8, R * 0.1), stalk, 1));
  out.wash.push({ d: smoothD(body, true), fill: color });
  out.wash.push({ d: smoothD(blob(x + R * 0.25, y + R * 0.2, R * 0.55, R * 0.5, rr, 10, 0.1), true), fill: mixHex(color, "#000000", 0.2), opacity: 0.45 });
  out.ink.push({ d: smoothD(blob(x - R * 0.32, y - R * 0.3, R * 0.2, R * 0.13, rr, 8, 0.1, -0.6), true), fill: hi, opacity: 0.75 });
  return out;
}

/** Soft glow: concentric discs, drawn additively on dark paper. */
export function glow(x: number, y: number, R: number, color: string, k: number): Shape[] {
  if (k <= 0.01) return [];
  const kk = Math.min(1.5, k);
  return [0.2, 0.4, 0.65, 1, 1.45].map((m, i) => ({ d: `M${(x - R * m).toFixed(1)} ${y.toFixed(1)}a${(R * m).toFixed(1)} ${(R * m).toFixed(1)} 0 1 0 ${(R * m * 2).toFixed(1)} 0a${(R * m).toFixed(1)} ${(R * m).toFixed(1)} 0 1 0 ${(-R * m * 2).toFixed(1)} 0Z`, fill: color, opacity: (0.05 - i * 0.006) * kk }));
}
