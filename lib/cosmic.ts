import { fitLine, layoutLine, type Glyph, type LoadedFont } from "./fonts";
import type { Palette } from "./palettes";
import { clamp, cmdsToD, Dust, ellipseD, frac, hash, type Shape, type XY } from "./scene";

export type Behavior = "orbit" | "comet" | "pulse" | "levitate" | "constellate";

export const BEHAVIORS: { id: Behavior; name: string; note: string }[] = [
  { id: "orbit", name: "Orbit", note: "A moon circles every letter" },
  { id: "comet", name: "Comet", note: "Light travels the outline" },
  { id: "pulse", name: "Pulse", note: "Stardust breathes out and back" },
  { id: "levitate", name: "Levitate", note: "Letters rise over their reflection" },
  { id: "constellate", name: "Constellate", note: "Stars gather into letters" },
];

/* ---------- Outline sampling (cached per glyph) ---------- */

interface Star {
  x: number;
  y: number;
  nx: number;
  ny: number;
  c: number;
  u: number;
  seed: number;
  ang: number;
  dist: number;
}

interface Outline {
  contours: XY[][];
  lengths: number[];
  stars: Star[];
}

const cache = new WeakMap<Glyph, Outline>();

function flatten(g: Glyph): XY[][] {
  const out: XY[][] = [];
  let cur: XY[] = [];
  let px = 0;
  let py = 0;
  for (const c of g.cmds) {
    if (c.type === "M") {
      if (cur.length > 2) out.push(cur);
      cur = [[c.x!, c.y!]];
      px = c.x!;
      py = c.y!;
    } else if (c.type === "L") {
      cur.push([c.x!, c.y!]);
      px = c.x!;
      py = c.y!;
    } else if (c.type === "Q") {
      for (let s = 1; s <= 6; s++) {
        const t = s / 6;
        const u = 1 - t;
        cur.push([u * u * px + 2 * u * t * c.x1! + t * t * c.x!, u * u * py + 2 * u * t * c.y1! + t * t * c.y!]);
      }
      px = c.x!;
      py = c.y!;
    } else if (c.type === "C") {
      for (let s = 1; s <= 8; s++) {
        const t = s / 8;
        const u = 1 - t;
        cur.push([
          u * u * u * px + 3 * u * u * t * c.x1! + 3 * u * t * t * c.x2! + t * t * t * c.x!,
          u * u * u * py + 3 * u * u * t * c.y1! + 3 * u * t * t * c.y2! + t * t * t * c.y!,
        ]);
      }
      px = c.x!;
      py = c.y!;
    } else if (c.type === "Z") {
      if (cur.length > 2) out.push(cur);
      cur = [];
    }
  }
  if (cur.length > 2) out.push(cur);
  return out;
}

function winding(p: XY, contours: XY[][]) {
  let wn = 0;
  for (const poly of contours) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const isLeft = (b[0] - a[0]) * (p[1] - a[1]) - (p[0] - a[0]) * (b[1] - a[1]);
      if (a[1] <= p[1]) {
        if (b[1] > p[1] && isLeft > 0) wn++;
      } else if (b[1] <= p[1] && isLeft < 0) wn--;
    }
  }
  return wn;
}

function outline(g: Glyph): Outline {
  const hit = cache.get(g);
  if (hit) return hit;
  const contours = flatten(g);
  const lengths = contours.map((poly) => {
    let L = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      L += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    return L;
  });
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  const count = clamp(Math.round(total / 0.045), 18, 120);
  const spacing = total / count;
  const stars: Star[] = [];
  let k = 0;
  contours.forEach((poly, ci) => {
    const n = Math.max(4, Math.round(lengths[ci] / spacing));
    const step = lengths[ci] / n;
    let seg = 0;
    let segStart = 0;
    for (let j = 0; j < n; j++) {
      const target = j * step;
      let a = poly[seg];
      let b = poly[(seg + 1) % poly.length];
      let segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      while (segStart + segLen < target && seg < poly.length - 1) {
        segStart += segLen;
        seg++;
        a = poly[seg];
        b = poly[(seg + 1) % poly.length];
        segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      }
      const f = segLen ? (target - segStart) / segLen : 0;
      const x = a[0] + (b[0] - a[0]) * f;
      const y = a[1] + (b[1] - a[1]) * f;
      let nx = -(b[1] - a[1]) / (segLen || 1);
      let ny = (b[0] - a[0]) / (segLen || 1);
      if (winding([x + nx * 0.01, y + ny * 0.01], contours) !== 0) {
        nx = -nx;
        ny = -ny;
      }
      const seed = hash(k * 13.7 + g.char.charCodeAt(0));
      stars.push({ x, y, nx, ny, c: ci, u: j / n, seed, ang: hash(k * 3.1 + 7) * Math.PI * 2, dist: 0.5 + hash(k * 5.3 + 1) * 1.1 });
      k++;
    }
  });
  const o = { contours, lengths, stars };
  cache.set(g, o);
  return o;
}

/* ---------- Helpers ---------- */

const easeOutCubic = (k: number) => 1 - Math.pow(1 - k, 3);
const ACTIVE = 0.72;

/** Where the curve editor's dot should sit (0..1), or -1 while idle. */
export function cosmicProgress(t: number, cycle: number, behavior: Behavior) {
  const p = frac(t / cycle);
  if (behavior === "constellate") return p < 0.45 ? p / 0.45 : -1;
  return p < ACTIVE ? p / ACTIVE : -1;
}

/** A deterministic background sky. Twinkles loop exactly when `loop` is given. */
export function starfield(w: number, h: number, p: Palette, t: number, loop?: number): Shape[] {
  const dust = new Dust();
  const n = Math.min(320, Math.round((w * h) / 7000));
  const unit = Math.max(w, h) / 1100;
  for (let i = 0; i < n; i++) {
    const s = hash(i * 1.37 + 0.5);
    const x = hash(i * 7.11 + 2) * w;
    const y = hash(i * 3.97 + 9) * h;
    const r = (0.45 + s * s * 1.5) * unit;
    const fq = loop ? (1 + Math.floor(s * 3)) / loop : 0.15 + s * 0.5;
    const tw = 0.5 + 0.5 * Math.sin(2 * Math.PI * (t * fq + s));
    dust.add(x, y, r, s > 0.93 ? p.accent2 : p.ink, (0.15 + 0.5 * tw) * (0.4 + 0.6 * s));
  }
  return dust.shapes();
}

/* ---------- Letters ---------- */

export interface CosmicLetter {
  glyph: Glyph;
  x: number;
  seed: number;
  born?: number;
  dying?: number;
  pulseAt?: number;
}

export interface CosmicOptions {
  palette: Palette;
  font: LoadedFont;
  size: number;
  originX: number;
  baseline: number;
  t: number;
  cycle: number;
  stagger: number;
  amp: number;
  behavior: Behavior;
  ease: (x: number) => number;
  pointer?: XY | null;
  loop?: number;
}

export function cosmicShapes(letters: CosmicLetter[], o: CosmicOptions): Shape[] {
  const { palette: P, size, originX, baseline, t, cycle, stagger, amp, behavior, ease } = o;
  const back: Shape[] = [];
  const mid: Shape[] = [];
  const front: Shape[] = [];
  const dust = new Dust();
  const lineW = Math.max(0.6, size * 0.006);

  letters.forEach((l, i) => {
    const g = l.glyph;
    if (g.empty) return;
    const ol = outline(g);
    const cxL = (g.x1 + g.x2) / 2;
    const cyL = (g.y1 + g.y2) / 2;
    const ax = originX + (l.x + cxL) * size;
    const cy = baseline + cyL * size;

    const p = frac(t / cycle - i * stagger);
    const active = p < ACTIVE;
    const a = active ? p / ACTIVE : 1;
    const tri = active ? 1 - Math.abs(2 * a - 1) : 0;
    const e = ease(tri);

    let dy = 0;
    let bodyOp = 1;
    let starOp = 0.4;
    let halo = 1;
    let spread = 0;
    let gather = 1;
    let aura = 0.25 + 0.75 * clamp(Math.abs(e), 0, 1.2);

    // typing envelopes
    let born = 1;
    if (l.born !== undefined) born = clamp((t - l.born) / 0.9, 0, 1);
    let dying = 0;
    if (l.dying !== undefined) dying = clamp((t - l.dying) / 0.8, 0, 1);
    let push = 0;
    if (l.pulseAt !== undefined) {
      const k = (t - l.pulseAt - i * 0.04) / 0.7;
      if (k > 0 && k < 1) push = Math.sin(Math.PI * k) * (1 - k);
    }

    switch (behavior) {
      case "pulse":
        spread = e * 0.32 * amp;
        bodyOp = 1 - 0.7 * clamp(e, 0, 1);
        starOp = 0.5 + 0.5 * clamp(e, 0, 1);
        break;
      case "levitate":
        dy = -size * 0.32 * amp * e;
        starOp = 0.35;
        break;
      case "comet":
        bodyOp = 0.92;
        starOp = 0.22;
        aura = 0.2;
        break;
      case "constellate": {
        if (p < 0.45) gather = ease(p / 0.45);
        else if (p < 0.75) gather = 1;
        else gather = 1 - ease((p - 0.75) / 0.25);
        bodyOp = clamp(gather, 0, 1) ** 3;
        starOp = 0.45 + 0.55 * (1 - clamp(gather, 0, 1) * 0.4);
        aura = 0.2 + 0.8 * clamp(gather, 0, 1);
        halo = 0.3;
        break;
      }
      case "orbit":
        aura = 0.3;
        starOp = 0.3;
        break;
    }

    gather *= easeOutCubic(born);
    bodyOp *= born * born * (1 - dying) ** 2;
    spread += push * 0.25;
    aura = aura * born * (1 - dying) + push * 0.6;

    const map = (gx: number, gy: number, sc = 1): XY => [ax + (gx - cxL) * size * sc, cy + (gy - cyL) * size * sc + dy];

    // Aura: soft scaled copies in the accent colour
    if (aura > 0.02) {
      [1.09, 1.045].forEach((sc, k) => {
        back.push({ d: cmdsToD(g.cmds, (x, y) => map(x, y, sc)), fill: P.accent, opacity: aura * (k ? 0.1 : 0.05) });
      });
    }

    // Reflection for levitate
    if (behavior === "levitate") {
      const lift = -dy;
      back.push({
        d: cmdsToD(g.cmds, (x, y) => [ax + (x - cxL) * size, baseline + size * 0.08 + lift - y * size * 0.9]),
        fill: P.ink,
        opacity: 0.07 * bodyOp * (1 - 0.6 * clamp(e, 0, 1)),
      });
    }

    // Body
    mid.push({ d: cmdsToD(g.cmds, (x, y) => map(x, y)), fill: P.ink, opacity: clamp(bodyOp, 0, 1) });

    // Stars along the outline
    const fqBase = o.loop ? 1 / o.loop : 1;
    for (const s of ol.stars) {
      const off = halo * (0.02 + 0.05 * s.seed) + spread * (0.4 + s.seed);
      let [x, y] = map(s.x + s.nx * off, s.y + s.ny * off);
      // scattered position for gather / birth / dissolve
      if (gather < 1 || dying > 0) {
        const far = size * s.dist * 1.2;
        const sx = ax + Math.cos(s.ang) * far + (s.x - cxL) * size * 0.4;
        const sy = cy + Math.sin(s.ang) * far * 0.7 + dy;
        const gk = clamp(gather, -0.4, 1.4);
        x = sx + (x - sx) * gk;
        y = sy + (y - sy) * gk;
        if (dying > 0) {
          const k = easeOutCubic(dying);
          x += Math.cos(s.ang) * size * 0.5 * k;
          y += (Math.sin(s.ang) * 0.4 - 0.6) * size * 0.5 * k;
        }
      }
      if (o.pointer) {
        const vx = o.pointer[0] - x;
        const vy = o.pointer[1] - y;
        const d = Math.hypot(vx, vy);
        const R = size * 1.1;
        if (d < R && d > 0.1) {
          const f = ((R - d) / R) ** 2 * size * 0.14;
          x += (vx / d) * f;
          y += (vy / d) * f;
        }
      }
      const fq = o.loop ? fqBase * (1 + Math.floor(s.seed * 3)) : 0.4 + s.seed * 1.1;
      const tw = 0.55 + 0.45 * Math.sin(2 * Math.PI * (t * fq + s.seed));
      const r = size * (0.0035 + 0.0085 * s.seed * s.seed) * (1 + spread);
      dust.add(x, y, r, s.seed > 0.88 ? P.accent : P.ink, starOp * tw * (1 - dying) * Math.min(1, born * 1.5));
    }

    // Constellation lines once the stars have nearly gathered
    if (behavior === "constellate" && gather > 0.55 && dying === 0) {
      const lop = ((gather - 0.55) / 0.45) * 0.35 * (1 - bodyOp * 0.6);
      let d = "";
      ol.contours.forEach((_, ci) => {
        const pts = ol.stars.filter((s) => s.c === ci);
        pts.forEach((s, j) => {
          const [x, y] = map(s.x, s.y);
          d += `${j ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
        });
        if (pts.length) d += "Z";
      });
      front.push({ d, stroke: P.ink, sw: lineW, opacity: lop });
    }

    // Comet: a bright head runs each contour, tail length shows speed
    if (behavior === "comet" && active && dying === 0) {
      const env = clamp(Math.min(a * 10, (1 - a) * 10), 0, 1) * born;
      ol.contours.forEach((poly, ci) => {
        const L = ol.lengths[ci];
        if (L < 0.05) return;
        const at = (u: number) => {
          let target = frac(u) * L;
          for (let j = 0; j < poly.length; j++) {
            const A = poly[j];
            const B = poly[(j + 1) % poly.length];
            const sl = Math.hypot(B[0] - A[0], B[1] - A[1]);
            if (target <= sl || j === poly.length - 1) {
              const f = sl ? target / sl : 0;
              return map(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f);
            }
            target -= sl;
          }
          return map(poly[0][0], poly[0][1]);
        };
        const offset = hash(ci + i * 3);
        for (let k = 26; k >= 1; k--) {
          const ak = Math.max(0, a - k * 0.01);
          const [x, y] = at(ease(ak) + offset);
          const fade = 1 - k / 27;
          dust.add(x, y, size * (0.002 + 0.009 * fade * fade), P.accent, env * fade * 0.9);
        }
        const [hx, hy] = at(ease(a) + offset);
        front.push({ d: ellipseD(hx, hy, size * 0.04, size * 0.04), fill: P.accent, opacity: env * 0.16 });
        front.push({ d: ellipseD(hx, hy, size * 0.011, size * 0.011), fill: P.ink, opacity: env });
      });
    }

    // Orbit: tilted ring, a moon whose trail shows the curve's speed
    if (behavior === "orbit") {
      const rx = Math.min(size * 1.5, ((g.x2 - g.x1) / 2 + 0.12) * size * Math.min(1.25, amp * 0.3 + 0.8));
      const ry = rx * 0.24;
      const tilt = -16 + (l.seed - 0.5) * 10;
      const tr = (tilt * Math.PI) / 180;
      const ringOp = 0.14 * born * (1 - dying);
      // ring back half, then front half
      const pt = (th: number): XY => {
        const ex = Math.cos(th) * rx;
        const ey = Math.sin(th) * ry;
        return [ax + ex * Math.cos(tr) - ey * Math.sin(tr), cy + dy + ex * Math.sin(tr) + ey * Math.cos(tr)];
      };
      const arc = (from: number, to: number) => {
        let d = "";
        for (let k = 0; k <= 40; k++) {
          const [x, y] = pt(from + ((to - from) * k) / 40);
          d += `${k ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
        }
        return d;
      };
      back.push({ d: arc(Math.PI, 2 * Math.PI), stroke: P.ink, sw: lineW, opacity: ringOp });
      front.push({ d: arc(0, Math.PI), stroke: P.ink, sw: lineW, opacity: ringOp });
      const th0 = l.seed * Math.PI * 2;
      for (let k = 16; k >= 0; k--) {
        const ak = Math.max(0, a - k * 0.014);
        const th = th0 + 2 * Math.PI * ease(ak);
        const [x, y] = pt(th);
        const behind = Math.sin(th) < 0;
        const fade = 1 - k / 17;
        const r = size * (k === 0 ? 0.02 : 0.003 + 0.009 * fade);
        const op = (k === 0 ? 1 : fade * 0.6) * born * (1 - dying);
        const target = behind ? back : front;
        if (k === 0) target.push({ d: ellipseD(x, y, size * 0.05, size * 0.05), fill: P.accent, opacity: op * 0.14 });
        target.push({ d: ellipseD(x, y, r, r), fill: k === 0 ? P.accent : P.accent2, opacity: op });
      }
    }
  });

  return [...back, ...mid, ...dust.shapes(), ...front];
}

/* ---------- Poster ---------- */

export interface CosmicPosterSpec {
  text: string;
  w: number;
  h: number;
  palette: Palette;
  font: LoadedFont;
  behavior: Behavior;
  ease: (x: number) => number;
  amp: number;
  stagger: number;
  loop: number;
  sky: boolean;
}

export function cosmicPosterShapes(s: CosmicPosterSpec, t: number): Shape[] {
  const lay = layoutLine(s.font, s.text || " ");
  const fit = fitLine(s.font, lay.width, s.w, s.h, { maxH: 0.3, maxW: 0.72, lift: 0.4 });
  const cycles = Math.max(1, Math.round(s.loop / 2));
  const letters: CosmicLetter[] = lay.glyphs.map((g, i) => ({ glyph: g, x: lay.xs[i], seed: hash(i + 3) }));
  const sky = s.sky ? starfield(s.w, s.h, s.palette, t, s.loop) : [];
  return [
    ...sky,
    ...cosmicShapes(letters, {
      palette: s.palette,
      font: s.font,
      size: fit.size,
      originX: fit.originX,
      baseline: fit.baseline,
      t,
      cycle: s.loop / cycles,
      stagger: s.stagger,
      amp: s.amp,
      behavior: s.behavior,
      ease: s.ease,
      loop: s.loop,
    }),
  ];
}
