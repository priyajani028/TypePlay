import { clamp, frac, mixHex, type Shape, type XY } from "../../scene";
import { between, blob, leaf, rng, smoothD } from "../core";
import { brush, daisy, drawLeaf, fruit } from "../brush";
import { branchTree } from "../forest";
import { merge, parts, type Parts } from "../paint";
import type { Kit, Life } from "../weave";
import type { Env, GardenWorld, GPalette, GState } from "../world";

const SEASONS = ["Spring", "Summer", "Autumn", "Winter"] as const;

const P0: GPalette = {
  id: "blossom",
  name: "Apple blossom",
  scene: true,
  dark: false,
  paper: "#F6EEE2",
  text: "#3B2B20",
  stem: "#7A5A42",
  leaf: "#8FA978",
  leaf2: "#B4C79A",
  vein: "#F1F4E6",
  withered: "#B39878",
  b1: "#F6D9DC",
  b2: "#FBF4EC",
  b3: "#E9917E",
  shade: "#EDB9BF",
  detail: "#FFFFFF",
  center: "#E8C46A",
  line: "#6A4E3A",
  accent: "#E07A62",
  sky: "#F7E9DA",
  sky2: "#F2DCCB",
  ground: "#EFD9C2",
  ground2: "#E6C6AA",
  glow: "#FFF4DE",
};

const PALETTES: GPalette[] = [
  P0,
  { ...P0, id: "country", name: "Country orchard", scene: false, paper: "#F3EDE1", text: "#1D1812", stem: "#4A3427", leaf: "#3F7A47", leaf2: "#4F8D56", vein: "#F3EDE1", b1: "#FBF4EC", accent: "#D9402F", line: "#2D241B" },
  { ...P0, id: "plum", name: "Plum dusk", scene: false, dark: true, paper: "#231822", text: "#F2E6DA", stem: "#B08A6A", leaf: "#8AAE84", leaf2: "#A2C29A", vein: "#231822", b1: "#F2D4E0", b2: "#F8EEF2", accent: "#B65E8C", line: "#E8D6C6" },
  { ...P0, id: "quince", name: "Quince", scene: false, paper: "#F4EBCF", text: "#2A2412", stem: "#5B4630", leaf: "#6E8A3E", leaf2: "#86A04E", vein: "#F4EBCF", b1: "#FBF2E0", accent: "#E2B33A", line: "#3A2E1C" },
];

const FOLIAGE = [
  ["#A8C487", "#C3D6A3"],
  ["#6F9A55", "#86AE68"],
  ["#D98C45", "#C45E36"],
  [] as string[],
];
const FRUIT = ["#D9483A", "#E9B843", "#B6323F", "#8C4F86", "#EAA04E"];

function seasonal(P: GPalette, s: GState): GPalette {
  const k = s.season % 4;
  if (!P.scene) return P;
  const sky = ["#F7E9DA", "#F4EEDB", "#F3DFC6", "#ECEEF1"][k];
  return { ...P, sky, paper: mixHex(P.paper, sky, 0.3), ground: ["#EFD9C2", "#D8DCB0", "#E9C99C", "#F4F4F2"][k], ground2: ["#E6C6AA", "#C2CB91", "#D9AE7A", "#E4E6EA"][k] };
}

function kit(P: GPalette): Kit {
  return {
    stem: P.stem,
    stemW: 0.03,
    leaf: { fill: P.leaf, vein: P.vein, shape: 0 },
    leafLen: 0.28,
    leafWid: 0.08,
    withered: P.withered,
    bloomSize: 0.18,
    tendrils: false,
    variants: 1,
    bloom: (x, y, R, ang, open, r) => daisy(x, y, R, { petal: P.b1, shade: P.shade, detail: P.detail, center: P.center, line: P.line }, r, open, 0.85, ang * 0.3, 5),
  };
}

function backdrop(w: number, h: number, P: GPalette, s: GState): Shape[] {
  const out: Shape[] = [{ d: `M0 0H${w}V${h}H0Z`, fill: P.paper }];
  const r = rng(81);
  const k = s.season % 4;
  if (!P.scene) return out;
  out.push({ d: smoothD(blob(w * 0.52, h * 0.38, w * 0.3, h * 0.26, r, 20, 0.2), true), fill: "#FFFBF2", opacity: 0.85 });
  // distant trees and a cottage
  for (let i = 0; i < 14; i++) {
    const x = r() * w;
    const y = h * between(r, 0.38, 0.5);
    const R = h * between(r, 0.05, 0.1);
    out.push({ d: `M${x} ${y + R}V${y + R * 1.8}`, stroke: "#9A7A60", sw: 3, opacity: 0.5 });
    out.push({ d: smoothD(blob(x, y, R * 1.2, R, r, 14, 0.25), true), fill: k === 3 ? "#DCDCD8" : FOLIAGE[k][i % 2], opacity: 0.55 });
  }
  const cx = w * 0.7;
  const cy = h * 0.48;
  out.push({ d: `M${cx - 60} ${cy}h120v55h-120Z`, fill: "#F2E2CF", opacity: 0.9 });
  out.push({ d: `M${cx - 72} ${cy + 4}L${cx} ${cy - 50}L${cx + 72} ${cy + 4}Z`, fill: k === 3 ? "#F4F4F2" : "#C9937A", opacity: 0.9 });
  out.push({ d: `M${cx - 20} ${cy + 22}h14v18h-14ZM${cx + 10} ${cy + 22}h14v18h-14Z`, fill: "#8A6A55", opacity: 0.55 });
  // meadow floor full of little flowers
  const ground: XY[] = [[-40, h + 40], [-40, h * 0.58]];
  for (let i = 0; i <= 12; i++) ground.push([(w * i) / 12, h * 0.56 - Math.sin(i * 0.7) * h * 0.015]);
  ground.push([w + 40, h * 0.58], [w + 40, h + 40]);
  out.push({ d: smoothD(ground, true), fill: P.ground });
  out.push({ d: `M0 ${h * 0.75}H${w}V${h}H0Z`, fill: P.ground2, opacity: 0.6 });
  if (k !== 3) {
    let d = "";
    for (let i = 0; i < (w * h) / 1800; i++) {
      const x = r() * w;
      const y = h * (0.58 + Math.pow(r(), 0.7) * 0.42);
      const rr = 1 + ((y - h * 0.58) / h) * 10 * r();
      d += `M${(x - rr).toFixed(1)} ${y.toFixed(1)}a${rr.toFixed(1)} ${rr.toFixed(1)} 0 1 0 ${(rr * 2).toFixed(1)} 0a${rr.toFixed(1)} ${rr.toFixed(1)} 0 1 0 ${(-rr * 2).toFixed(1)} 0Z`;
    }
    out.push({ d, fill: ["#F2B9A8", "#F6E2A4", "#E8A06C"][k] ?? "#F2B9A8", opacity: 0.7 });
  } else {
    let d = "";
    for (let i = 0; i < (w * h) / 4000; i++) {
      const x = r() * w;
      const y = r() * h;
      d += `M${x.toFixed(1)} ${y.toFixed(1)}a2 2 0 1 0 4 0a2 2 0 1 0 -4 0Z`;
    }
    out.push({ d, fill: "#FFFFFF", opacity: 0.85 });
  }
  return out;
}

interface TreeCache {
  skel: ReturnType<typeof branchTree>;
}
const cache = new Map<number, TreeCache>();

function treeAt(seed: number) {
  let c = cache.get(seed);
  if (!c) {
    c = { skel: branchTree(0, 0, 1, rng(seed * 1000), { depth: 2, spread: 0.85, trunk: 0.55 }) };
    if (cache.size > 200) cache.clear();
    cache.set(seed, c);
  }
  return c.skel;
}

function orchardLetter(a: { ax: number; top: number; base: number; x1: number; x2: number; S: number; seed: number; i: number }, life: Life, env: Env) {
  const P = env.P;
  const season = env.state.season % 4;
  const back = parts();
  const front = parts();
  const H = a.S * (1.4 + 0.9 * frac(a.seed * 7.31));
  const skel = treeAt(a.seed);
  const x0 = a.ax;
  const y0 = a.top + a.S * 0.05;
  const g = life.g * (1 - life.w * 0.5);
  const shake = life.sway * 0.6;
  const m = ([px, py]: XY, depth: number): XY => [x0 + px * H + shake * depth * 0.35, y0 + py * H];
  // branches, trunk first
  for (const b of skel.branches) {
    const start = b.depth / 4;
    const k = clamp((g - start) * 4, 0, 1);
    if (k <= 0) continue;
    const pts = b.pts.map((p, i) => m(p, b.depth + i / b.pts.length));
    const vis = pts.slice(0, Math.max(2, Math.round(pts.length * k)));
    back.ink.push(...brush(vis, b.width * H * 0.9, mixHex(P.stem, P.withered, life.w), 1, "end"));
  }
  const fol = clamp((g - 0.55) / 0.45, 0, 1);
  if (fol <= 0) return { back, front };
  const tipR = rng(a.seed * 77);
  // soft painted canopy masses behind the leaves
  if (season !== 3) {
    const cr = rng(a.seed * 13);
    const tips = skel.tips.map((t) => m(t.p, t.depth + 1));
    const cx = tips.reduce((q, p) => q + p[0], 0) / tips.length;
    const cy = tips.reduce((q, p) => q + p[1], 0) / tips.length;
    const spread = Math.max(...tips.map((p) => Math.abs(p[0] - cx))) + a.S * 0.2;
    for (let k = 0; k < 4; k++) {
      const bx = cx + (cr() - 0.5) * spread * 1.1;
      const by = cy + (cr() - 0.5) * a.S * 0.5;
      back.wash.push({ d: smoothD(blob(bx, by, spread * 0.55 * fol, a.S * 0.42 * fol, cr, 16, 0.22), true), fill: P.scene ? FOLIAGE[season][k % 2] : mixHex(P.leaf, P.paper, 0.35), opacity: 0.45 });
    }
  }
  const fruitCol = FRUIT[Math.floor(a.seed * 997) % FRUIT.length];
  const dropped = (env.state.extra[`drop:${a.seed}`] as number[] | undefined) ?? [];
  skel.tips.forEach((t, i) => {
    const [tx, ty] = m(t.p, t.depth + 1);
    const lr = rng(a.seed * 31 + i);
    if (season === 3) {
      back.wash.push({ d: smoothD(blob(tx, ty - 2, a.S * 0.08, a.S * 0.035, lr, 8, 0.2), true), fill: "#FFFFFF", opacity: 0.95 * fol });
      return;
    }
    const cols = FOLIAGE[season];
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2 + lr() * 2;
      merge(back, drawLeaf(tx, ty, ang, a.S * 0.24 * fol, a.S * 0.075 * fol, { fill: P.scene ? cols[k % 2] : P.leaf, vein: P.vein, veins: false }, lr, 0.1));
    }
    if (season === 0 && i % 2 === 0) merge(front, daisy(tx + a.S * 0.05, ty - a.S * 0.04, a.S * 0.14, { petal: P.b1, shade: P.shade, detail: P.detail, center: P.center, line: P.line }, lr, fol * life.open, 0.85, 0, 5));
    if ((season === 1 || season === 2) && i % 2 === 0 && i < 12) {
      const fi = i / 2;
      let fx = tx;
      let fy = ty + a.S * 0.18;
      const at = dropped[fi];
      if (at !== undefined) {
        const q = env.t - at;
        const ground = a.base + a.S * 0.15 + (fi % 3) * a.S * 0.05;
        const fallT = Math.sqrt((2 * Math.max(1, ground - fy)) / 2400);
        if (q < fallT) fy += 0.5 * 2400 * q * q;
        else {
          const b = q - fallT;
          fy = ground - Math.abs(Math.sin(b * 9)) * a.S * 0.2 * Math.exp(-b * 4);
          fx += Math.min(b, 0.6) * a.S * 0.5 * (fi % 2 ? 1 : -1);
        }
      }
      const ripe = season === 2 ? fruitCol : mixHex(fruitCol, "#8AAE5E", 0.4);
      merge(front, fruit(fx, fy, a.S * 0.1 * fol, ripe, "#FFFFFF", P.stem, (Math.floor(a.seed * 3) % 3) as 0 | 1 | 2, tipR));
    }
  });
  return { back, front };
}

function falling(env: Env, t: number, n: number, seed: number, period: number, anchors: { ax: number; top: number; S: number }[]): Parts {
  const out = parts();
  const season = env.state.season % 4;
  for (let i = 0; i < n; i++) {
    const s = frac(seed + i * 0.6180339887);
    const a = anchors[Math.floor(s * 977) % Math.max(1, anchors.length)];
    if (!a) continue;
    const u = frac(t / period + s);
    const x = a.ax + (s - 0.5) * a.S * 2 + Math.sin(u * 9 + s * 7) * a.S * 0.4 + u * a.S * 0.8;
    const y = a.top - a.S * 2 + u * (env.h - a.top + a.S * 2);
    if (season === 3) out.ink.push({ d: `M${x - 2.5} ${y}a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0Z`, fill: "#FFFFFF", opacity: 1 - u });
    else {
      const lf = leaf(x, y, u * 12 + s * 6, env.size * 0.12, env.size * 0.04, 0.15, season === 0 ? 1 : 0);
      out.wash.push({ d: smoothD(lf.outline, true), fill: season === 0 ? env.P.b1 : FOLIAGE[season][i % 2], opacity: 1 - u * 0.6 });
    }
  }
  return out;
}

export const orchard: GardenWorld = {
  id: "orchard",
  name: "The Orchard",
  fontId: "fraunces",
  seedWord: "orchard",
  palettes: PALETTES,
  signature: { name: "Falling petals", note: "Petals, leaves or snow drift down" },
  hints: ["type to plant a fruit tree", "space shakes the trees", "backspace drops the latest fruit", "enter changes the season"],
  canvasHints: ["draw a branch; it leafs and fruits", "space shakes the trees", "backspace removes the last", "enter changes the season"],
  layout: { y: 0.74, maxH: 0.16, maxW: 0.74 },
  growFor: 2.6,
  backdrop,
  backdropKey: (s) => `${s.season % 4}`,
  paletteFor: seasonal,
  kit,
  letter: (a, life, env) => orchardLetter(a, life, env),
  extras: (env, anchors) => {
    const out = { frontWash: [] as Shape[], frontInk: [] as Shape[], backInk: [] as Shape[] };
    out.backInk.push(env.text(SEASONS[env.state.season % 4], env.w / 2, env.h * 0.15, env.h * 0.04, env.P.line, 0.5, "center"));
    const add = (p: Parts) => {
      out.frontWash.push(...p.wash);
      out.frontInk.push(...p.ink);
    };
    if (env.motion === "signature") add(falling(env, env.t, 24, 0.2, env.period, anchors));
    if (!env.still) {
      const s = env.state;
      s.effects = s.effects.filter((e) => env.t - e.born < 3.5);
      for (const e of s.effects) if (env.t - e.born >= 0) add(falling(env, env.t - e.born, 16, e.seed, 3.5, anchors));
    }
    return out;
  },
  onSpace: (s, t) => {
    s.effects.push({ kind: "fall", born: t, seed: Math.random() });
  },
  onEnter: (s, t) => {
    s.season = (s.season + 1) % 4;
    s.extra.seasonAt = t;
    Object.keys(s.extra).forEach((k) => k.startsWith("drop:") && delete s.extra[k]);
  },
  onBackspace: (s, t) => {
    const season = s.season % 4;
    if (season !== 1 && season !== 2) return false;
    const live = s.letters.filter((l) => l.dying === undefined && !l.path && l.ch !== " ");
    const last = live[live.length - 1];
    if (!last) return false;
    const key = `drop:${last.seed}`;
    const list: number[] = (s.extra[key] ??= []);
    const count = Math.min(6, treeAt(last.seed).tips.filter((_, i) => i % 2 === 0 && i < 12).length);
    if (list.length >= count) return false;
    list.push(t);
    return true;
  },
};
