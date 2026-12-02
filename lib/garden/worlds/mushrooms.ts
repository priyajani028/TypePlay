import { frac, mixHex, type Shape, type XY } from "../../scene";
import { between, blob, rng, smoothD } from "../core";
import { berries, brush, daisy, frond, moss, snail, toadstool, bud, type ShroomColors } from "../brush";
import { merge, parts, type Parts } from "../paint";
import { weave, type Kit } from "../weave";
import type { Env, GardenWorld, GPalette } from "../world";

const P0: GPalette = {
  id: "storybook",
  name: "Storybook wood",
  scene: true,
  dark: false,
  paper: "#F3EEDF",
  text: "#33261B",
  stem: "#5F7D3A",
  leaf: "#7E9C4F",
  leaf2: "#A7BC6E",
  vein: "#EEF2DA",
  withered: "#9C8463",
  b1: "#EBA9B9",
  b2: "#FFFFFF",
  b3: "#C8473A",
  shade: "#D98C9E",
  detail: "#FFFFFF",
  center: "#E8C15A",
  line: "#4A3626",
  accent: "#5D7FB8",
  sky: "#EEF0DC",
  sky2: "#F8F4E2",
  ground: "#B9CB8A",
  ground2: "#8FAA62",
  glow: "#FFF2B8",
};

const PALETTES: GPalette[] = [
  P0,
  {
    ...P0,
    id: "toadstool",
    name: "Toadstool & moss",
    scene: false,
    paper: "#F2EDE2",
    text: "#17130F",
    stem: "#2F5B3A",
    leaf: "#2F5B3A",
    leaf2: "#3E7049",
    vein: "#F2EDE2",
    b1: "#D2402B",
    b2: "#F6EFE2",
    b3: "#D2402B",
    shade: "#B23421",
    line: "#17130F",
    accent: "#D2402B",
  },
  {
    ...P0,
    id: "midnight-wood",
    name: "Midnight wood",
    scene: false,
    dark: true,
    paper: "#151E18",
    text: "#EDE6D3",
    stem: "#6D9A5B",
    leaf: "#6D9A5B",
    leaf2: "#86B070",
    vein: "#151E18",
    withered: "#5D5544",
    b1: "#E59AAD",
    b2: "#F3EBDA",
    b3: "#E2563F",
    shade: "#C47A8C",
    line: "#EDE6D3",
    center: "#F0CB62",
    accent: "#9EC1F0",
  },
  { ...P0, id: "chanterelle", name: "Chanterelle", scene: false, paper: "#F4EBD6", text: "#2B2117", stem: "#556B3A", leaf: "#6F8648", leaf2: "#879D5C", vein: "#F4EBD6", b1: "#E59A2F", b2: "#F6E7C4", b3: "#C9692A", shade: "#C47E22", line: "#3A2C1C", accent: "#C9692A" },
];

const shroom = (P: GPalette, kind: number): ShroomColors =>
  kind === 1
    ? { cap: "#8A5A3B", capShade: "#6E4228", spots: P.b2, stalk: "#EADFC8", line: P.line }
    : kind === 2
      ? { cap: "#C49A6C", capShade: "#A57B4F", spots: P.b2, stalk: "#EEE3CE", line: P.line }
      : kind === 3
        ? { cap: "#D6BC93", capShade: "#B79A70", spots: "#7A5A3B", stalk: "#F1E7D2", line: P.line }
        : { cap: P.b3, capShade: mixHex(P.b3, "#000000", 0.25), spots: "#FBF5E8", stalk: "#F1E8D6", line: P.line };

function kit(P: GPalette): Kit {
  return {
    stem: P.stem,
    stemW: 0.03,
    leaf: { fill: P.leaf, vein: P.vein, shape: 3 },
    leafLen: 0.26,
    leafWid: 0.1,
    withered: P.withered,
    bloomSize: 0.2,
    tendrils: true,
    variants: 4,
    bloom: (x, y, R, ang, open, r, v) => {
      if (v === 0) return daisy(x, y, R, { petal: P.b1, shade: P.shade, detail: P.detail, center: P.center, line: P.line }, r, open, 0.85, ang * 0.3, 5);
      if (v === 1) return berries(x, y + R * 0.4, R * 0.28 * open, P.b3, "#FFFFFF", r, 5);
      if (v === 2) return berries(x, y + R * 0.4, R * 0.26 * open, P.accent, "#E6EEF8", r, 4);
      return bud(x, y, R * 0.9 * open, { petal: P.b1, shade: P.shade, detail: P.detail, center: P.center, line: P.line }, P.leaf, r, ang);
    },
  };
}

function backdrop(w: number, h: number, P: GPalette): Shape[] {
  const out: Shape[] = [{ d: `M0 0H${w}V${h}H0Z`, fill: P.paper }];
  const r = rng(31);
  if (!P.scene) return out;
  // a glowing clearing between trees
  out.push({ d: smoothD(blob(w * 0.5, h * 0.38, w * 0.35, h * 0.32, r, 20, 0.2), true), fill: "#FBF7E6", opacity: 0.9 });
  const trunk = (x: number, wd: number, col: string, op: number) => {
    const pts: XY[] = [[x - wd * 0.6, h * 1.05], [x - wd * 0.45 + (r() - 0.5) * 20, h * 0.5], [x - wd * 0.35, -20], [x + wd * 0.35, -20], [x + wd * 0.5 + (r() - 0.5) * 20, h * 0.5], [x + wd * 0.7, h * 1.05]];
    out.push({ d: smoothD(pts, true), fill: col, opacity: op });
  };
  trunk(w * 0.06, w * 0.07, "#E6E2D6", 0.95); // birch
  trunk(w * 0.2, w * 0.045, "#A99A7A", 0.6);
  trunk(w * 0.83, w * 0.06, "#9C8A6A", 0.75);
  trunk(w * 0.95, w * 0.05, "#B5A98A", 0.6);
  // birch marks
  let bm = "";
  for (let i = 0; i < 9; i++) bm += `M${(w * 0.06 - w * 0.02).toFixed(1)} ${(h * (0.12 + i * 0.09)).toFixed(1)}h${(w * 0.025 + r() * 14).toFixed(1)}`;
  out.push({ d: bm, stroke: "#3A3128", sw: 3, opacity: 0.55 });
  // canopy washes
  for (let i = 0; i < 12; i++) out.push({ d: smoothD(blob(r() * w, h * between(r, -0.05, 0.25), w * between(r, 0.08, 0.16), h * between(r, 0.08, 0.14), r, 16, 0.3), true), fill: i % 2 ? "#A9C28A" : "#C8D8A4", opacity: 0.7 });
  // light specks
  let sp = "";
  for (let i = 0; i < 40; i++) {
    const x = r() * w;
    const y = r() * h * 0.6;
    const rr = 2 + r() * 6;
    sp += `M${(x - rr).toFixed(1)} ${y.toFixed(1)}a${rr} ${rr} 0 1 0 ${rr * 2} 0a${rr} ${rr} 0 1 0 ${-rr * 2} 0Z`;
  }
  out.push({ d: sp, fill: "#FFF8D2", opacity: 0.55 });
  // mossy ground
  const ground = (y: number, col: string, op: number, ph: number) => {
    const pts: XY[] = [[-40, h + 40]];
    for (let i = 0; i <= 12; i++) pts.push([(w * i) / 12, y - Math.sin(i * 0.8 + ph) * h * 0.03]);
    pts.push([w + 40, h + 40]);
    out.push({ d: smoothD(pts, true), fill: col, opacity: op });
  };
  ground(h * 0.68, P.ground, 0.85, 0.5);
  ground(h * 0.8, P.ground2, 0.8, 2.1);
  let lv = "";
  for (let i = 0; i < 40; i++) {
    const x = r() * w;
    const y = h * (0.75 + r() * 0.25);
    lv += smoothD(blob(x, y, 5 + r() * 6, 2.5 + r() * 2, r, 8, 0.2, r() * 3), true);
  }
  out.push({ d: lv, fill: "#C08A5A", opacity: 0.55 });
  return out;
}

function letter(a: Parameters<NonNullable<GardenWorld["letter"]>>[0], life: Parameters<NonNullable<GardenWorld["letter"]>>[1], env: Env, k: Kit) {
  const P = env.P;
  const res = weave(a, k, life);
  const r = rng(a.seed * 557 + 9);
  const half = Math.max(a.S * 0.2, (a.x2 - a.x1) / 2);
  const g2 = Math.max(0, Math.min(1, (life.g - 0.15) / 0.85)) * (1 - life.w);
  // a fern behind
  if (r() > 0.45) merge(res.back, frond(a.ax + (r() - 0.5) * half * 2, a.base + a.S * 0.04, a.S * between(r, 1.1, 1.7), between(r, -0.5, 0.5), P.stem, P.vein, r, g2, life.sway));
  // moss on the shoulder and at the foot
  merge(res.back, moss(a.ax + (r() - 0.5) * half, a.base + a.S * 0.03, a.S * between(r, 0.7, 1.1), P.leaf2, P.stem, r, g2));
  // mushrooms
  const n = 1 + (r() > 0.55 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const kind = Math.floor(r() * 4);
    const onTop = r() > 0.5;
    const x = onTop ? a.ax + (r() - 0.5) * half : a.ax + (r() > 0.5 ? 1 : -1) * (half + a.S * between(r, 0.05, 0.25));
    const y = onTop ? a.top + a.S * 0.04 : a.base + a.S * 0.04;
    const H = a.S * (onTop ? between(r, 0.35, 0.55) : between(r, 0.65, 1.05));
    const gi = Math.max(0, Math.min(1, (life.g - 0.3 - i * 0.15) / 0.6)) * (1 - life.w);
    merge(res.front, toadstool(x, y, H, kind, shroom(P, kind), rng(a.seed * 99 + i), gi, between(r, -0.2, 0.2) + life.sway * 0.002));
  }
  return res;
}

function spores(env: Env, anchors: { ax: number; top: number; S: number }[], t: number, n: number, seed: number, period: number): Shape[] {
  let d = "";
  let dl = "";
  for (let i = 0; i < n; i++) {
    const s = frac(seed + i * 0.6180339887);
    const a = anchors[Math.floor(s * 997) % Math.max(1, anchors.length)];
    if (!a) continue;
    const u = frac(t / period + s);
    const x = a.ax + (s - 0.5) * a.S * 1.4 + Math.sin(u * 12 + s * 9) * a.S * 0.2;
    const y = a.top - a.S * 0.3 - u * a.S * 2.6;
    const rr = (1.4 + s * 2) * (1 - u * 0.6);
    d += `M${(x - rr).toFixed(1)} ${y.toFixed(1)}a${rr.toFixed(1)} ${rr.toFixed(1)} 0 1 0 ${(rr * 2).toFixed(1)} 0a${rr.toFixed(1)} ${rr.toFixed(1)} 0 1 0 ${(-rr * 2).toFixed(1)} 0Z`;
    dl += `M${(x - rr * 3).toFixed(1)} ${y.toFixed(1)}a${(rr * 3).toFixed(1)} ${(rr * 3).toFixed(1)} 0 1 0 ${(rr * 6).toFixed(1)} 0a${(rr * 3).toFixed(1)} ${(rr * 3).toFixed(1)} 0 1 0 ${(-rr * 6).toFixed(1)} 0Z`;
  }
  return [
    { d: dl, fill: env.P.glow, opacity: 0.25 },
    { d, fill: env.P.dark ? env.P.glow : "#E2C46A", opacity: 0.85 },
  ];
}

function tree(x: number, baseY: number, H: number, seed: number, g: number, P: GPalette, sway: number): Parts {
  const out = parts();
  const r = rng(seed * 1000);
  const k = Math.min(1, g * 1.4);
  const top: XY = [x + (r() - 0.5) * H * 0.1, baseY - H * 0.55 * k];
  out.wash.push({ d: smoothD([[x - H * 0.06, baseY], [x - H * 0.03, baseY - H * 0.3 * k], [top[0] - H * 0.02, top[1]], [top[0] + H * 0.02, top[1]], [x + H * 0.03, baseY - H * 0.3 * k], [x + H * 0.08, baseY]], true), fill: "#8B6A48" });
  for (let i = 0; i < 3; i++) {
    const a = -0.9 + i * 0.9 + (r() - 0.5) * 0.3;
    out.ink.push(...brush([top, [top[0] + Math.sin(a) * H * 0.18 * k, top[1] - Math.cos(a) * H * 0.18 * k]], H * 0.02, "#8B6A48", 1, "end"));
  }
  const cg = Math.max(0, (g - 0.4) / 0.6);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const c = blob(top[0] + Math.cos(a) * H * 0.16 * cg + sway, top[1] - H * 0.12 + Math.sin(a) * H * 0.1 * cg, H * 0.17 * cg, H * 0.14 * cg, r, 14, 0.2);
    out.wash.push({ d: smoothD(c, true), fill: i % 2 ? P.leaf : P.leaf2, opacity: 0.9 });
  }
  return out;
}

export const mushrooms: GardenWorld = {
  id: "mushrooms",
  name: "The Little Mushroom Forest",
  fontId: "fraunces",
  seedWord: "forest",
  palettes: PALETTES,
  fullFrame: true,
  signature: { name: "Spores & snail", note: "Glowing spores and a slow snail" },
  hints: ["type to grow mushrooms and moss", "space releases spores", "backspace removes the latest growth", "enter grows a new tree"],
  canvasHints: ["draw ivy; it sprouts as you go", "space releases spores", "backspace removes the last vine", "enter grows a new tree"],
  layout: { y: 0.66, maxH: 0.2, maxW: 0.7 },
  backdrop,
  kit,
  letter: (a, life, env, k) => letter(a, life, env, k),
  extras: (env, anchors) => {
    const out = { backWash: [] as Shape[], backInk: [] as Shape[], frontWash: [] as Shape[], frontInk: [] as Shape[], glow: [] as Shape[] };
    const s = env.state;
    const trees: { x: number; born: number; seed: number; h: number }[] = s.extra.trees ?? [];
    for (const tr of trees) {
      const g = env.still ? 1 : Math.min(1, (env.t - tr.born) / 2.4);
      const p = tree(tr.x * env.w, env.baseline + env.size * 0.05, env.h * tr.h, tr.seed, g, env.P, env.osc(1, tr.seed * 5) * 6);
      out.backWash.push(...p.wash);
      out.backInk.push(...p.ink);
    }
    if (env.motion === "signature" && anchors.length) {
      out.glow.push(...spores(env, anchors, env.t, 28, 0.3, env.period));
      const u = frac(env.t / env.period);
      const first = anchors[0];
      const last = anchors[anchors.length - 1];
      const x = first.x1 - first.S + (last.x2 - first.x1 + first.S * 2) * u;
      const sn = snail(x, first.base + first.S * 0.02, first.S * 0.22, "#C9A27A", "#D8C8B0", env.P.line, 1);
      out.frontWash.push(...sn.wash);
      out.frontInk.push(...sn.ink);
    }
    if (!env.still) {
      s.effects = s.effects.filter((e) => env.t - e.born < 4.5);
      for (const e of s.effects) {
        if (env.t - e.born < 0) continue;
        out.glow.push(...spores(env, anchors, env.t - e.born, 30, e.seed, 4.5));
      }
    }
    return out;
  },
  onSpace: (s, t) => {
    s.effects.push({ kind: "spores", born: t, seed: Math.random() });
  },
  onEnter: (s, t) => {
    const trees: { x: number; born: number; seed: number; h: number }[] = (s.extra.trees ??= []);
    let x = Math.random();
    for (let k = 0; k < 8 && trees.some((tr) => Math.abs(tr.x - x) < 0.12); k++) x = Math.random();
    trees.push({ x: 0.06 + x * 0.88, born: t, seed: Math.random(), h: 0.5 + Math.random() * 0.25 });
    if (trees.length > 6) trees.shift();
  },
};
