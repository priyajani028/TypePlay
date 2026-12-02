import { cmdsToD, frac, mixHex, type Shape, type XY } from "../../scene";
import { between, blob, leaf, rng, smoothD } from "../core";
import { aster, brush, curve, dragonfly, lilyPad, waterLily } from "../brush";
import { merge, parts } from "../paint";
import { weave, type Kit } from "../weave";
import type { Env, GardenWorld, GPalette } from "../world";

const P0: GPalette = {
  id: "monet",
  name: "Monet pond",
  scene: true,
  dark: false,
  paper: "#EDF0E8",
  text: "#20343A",
  stem: "#557F52",
  leaf: "#82AB6B",
  leaf2: "#A5C387",
  vein: "#DCEBD0",
  withered: "#9C8C68",
  b1: "#F2C4D0",
  b2: "#FBF7EE",
  b3: "#F2D27A",
  shade: "#E3A5B6",
  detail: "#FFFFFF",
  center: "#E7BE4A",
  line: "#3B5A55",
  accent: "#9CB4DE",
  sky: "#C9DAD5",
  sky2: "#A6C0BC",
  ground: "#6F927E",
  ground2: "#4C6C60",
  glow: "#FFF6D6",
};

const PALETTES: GPalette[] = [
  P0,
  {
    ...P0,
    id: "lotus",
    name: "Lotus & teal",
    scene: false,
    paper: "#F1EEE6",
    text: "#111111",
    stem: "#1E5B57",
    leaf: "#1E5B57",
    leaf2: "#2C7470",
    vein: "#F1EEE6",
    b1: "#EA8399",
    b2: "#F7E4E8",
    b3: "#F2C14E",
    shade: "#D86A82",
    line: "#1E5B57",
  },
  {
    ...P0,
    id: "moon-pond",
    name: "Moon pond",
    scene: false,
    dark: true,
    paper: "#0E1C22",
    text: "#EEE8D8",
    stem: "#5E9A86",
    leaf: "#4E8A76",
    leaf2: "#66A48E",
    vein: "#0E1C22",
    b1: "#F6F0E2",
    b2: "#F8E3EA",
    shade: "#E6D9C2",
    line: "#A7CFC2",
    accent: "#9CC3F0",
  },
  { ...P0, id: "celadon", name: "Celadon", scene: false, paper: "#E8EEE6", text: "#1C2B27", stem: "#4E7F6E", leaf: "#7FA898", leaf2: "#98BCAD", vein: "#E8EEE6", b1: "#F6F3EC", b2: "#E9C7CF", b3: "#E8C76A", shade: "#CFC6B8", line: "#2F5248", accent: "#8DB1D6" },
];

const TILT = 0.4;

function kit(P: GPalette): Kit {
  return {
    stem: P.stem,
    stemW: 0.03,
    leaf: { fill: P.leaf, vein: P.vein, shape: 1 },
    leafLen: 0.3,
    leafWid: 0.12,
    withered: P.withered,
    bloomSize: 0.3,
    tendrils: false,
    variants: 3,
    bloom: (x, y, R, _a, open, r, v) =>
      v === 2 ? aster(x, y, R * 0.75, { petal: P.accent, shade: mixHex(P.accent, "#000000", 0.15), detail: P.detail, center: P.center, line: P.line }, r, open) : waterLily(x, y, R, v ? P.b2 : P.b1, v ? P.b1 : P.b2, P.center, P.line, r, open),
  };
}

function backdrop(w: number, h: number, P: GPalette): Shape[] {
  const out: Shape[] = [{ d: `M0 0H${w}V${h}H0Z`, fill: P.paper }];
  const r = rng(41);
  if (!P.scene) return out;
  // far bank of trees and reeds
  out.push({ d: `M0 0H${w}V${h * 0.3}H0Z`, fill: "#7F9A84", opacity: 0.8 });
  for (let i = 0; i < 16; i++) out.push({ d: smoothD(blob(r() * w, h * between(r, 0.05, 0.25), w * between(r, 0.06, 0.12), h * between(r, 0.08, 0.14), r, 16, 0.3), true), fill: i % 2 ? "#5E7B66" : "#91AD93", opacity: 0.8 });
  // water
  out.push({ d: `M0 ${h * 0.28}H${w}V${h}H0Z`, fill: P.sky });
  // reflections and light
  for (let i = 0; i < 18; i++) {
    const y = h * between(r, 0.32, 0.98);
    out.push({ d: smoothD(blob(r() * w, y, w * between(r, 0.05, 0.16), h * 0.012 + r() * 6, r, 12, 0.2), true), fill: i % 3 ? "#E9F1EE" : P.sky2, opacity: 0.7 });
  }
  for (let i = 0; i < 10; i++) out.push({ d: smoothD(blob(r() * w, h * between(r, 0.3, 0.45), w * 0.04, h * 0.08, r, 12, 0.3), true), fill: "#5E7B66", opacity: 0.25 });
  // distant pads in perspective
  for (let i = 0; i < 46; i++) {
    const y = h * (0.34 + Math.pow(r(), 1.3) * 0.62);
    const k = (y / h - 0.3) * 1.6;
    const x = r() * w;
    const R = 10 + k * 46 * (0.6 + r() * 0.6);
    out.push({ d: smoothD(blob(x, y, R, R * TILT, r, 14, 0.08), true), fill: i % 3 ? "#9DBB86" : "#B7CDA0", opacity: 0.85 });
  }
  // reeds left and right
  let rd = "";
  for (let i = 0; i < 40; i++) {
    const side = i % 2 ? 0.04 : 0.96;
    const x = w * side + (r() - 0.5) * w * 0.08;
    const L = h * between(r, 0.2, 0.5);
    rd += `M${x.toFixed(1)} ${h.toFixed(1)}q${((r() - 0.5) * 30).toFixed(1)} ${(-L / 2).toFixed(1)} ${((r() - 0.5) * 50).toFixed(1)} ${(-L).toFixed(1)}`;
  }
  out.push({ d: rd, stroke: "#5E8160", sw: 2.2, opacity: 0.6 });
  return out;
}

/** The letter's reflection, broken by little ripples. */
function reflection(env: Env, a: { ax: number; base: number; S: number; seed: number }, l: { glyph: { cmds: { type: string }[]; x1: number; x2: number; empty: boolean } }, op: number): Shape[] {
  if (l.glyph.empty || op <= 0.01) return [];
  const cxL = (l.glyph.x1 + l.glyph.x2) / 2;
  const d = cmdsToD(l.glyph.cmds as never, (gx, gy) => {
    const y = a.base - gy * a.S * 0.75 + a.S * 0.04;
    return [a.ax + (gx - cxL) * a.S + Math.sin(y * 0.09 + env.t * 2.2) * a.S * 0.015, y];
  });
  return [{ d, fill: env.P.text, opacity: 0.12 * op }];
}

export const pond: GardenWorld = {
  id: "pond",
  name: "The Floating Garden",
  fontId: "instrument",
  seedWord: "lily pond",
  palettes: PALETTES,
  signature: { name: "Ripples & dragonfly", note: "Slow rings and a passing dragonfly" },
  hints: ["type to float pads and water lilies", "space sends ripples", "backspace removes the latest", "enter releases petals"],
  canvasHints: ["draw on the water; lilies follow", "space sends ripples", "backspace removes the last", "enter releases petals"],
  layout: { y: 0.6, maxH: 0.2, maxW: 0.72 },
  backdrop,
  kit,
  letter: (a, life, env, k, l) => {
    const P = env.P;
    const res = { back: parts(), front: parts() };
    const r = rng(a.seed * 811 + 4);
    const g = Math.min(1, life.g * 1.2) * (1 - life.w);
    const half = Math.max(a.S * 0.2, (a.x2 - a.x1) / 2);
    const bob = env.osc(1, a.seed * 6) * a.S * 0.025;
    // reflection under the letter
    res.back.wash.push(...reflection(env, a, l, g));
    // a big pad under the letter, smaller ones drifting near it
    const pads: [number, number, number][] = [
      [a.ax + (r() - 0.5) * half, a.base + a.S * 0.12, a.S * between(r, 0.55, 0.75)],
      [a.ax + (r() > 0.5 ? 1 : -1) * (half + a.S * between(r, 0.3, 0.7)), a.base + a.S * between(r, 0.35, 0.7), a.S * between(r, 0.3, 0.45)],
    ];
    pads.forEach(([x, y, R], i) => {
      const k2 = Math.min(1, g * 1.3 - i * 0.2);
      if (k2 <= 0) return;
      const drift = env.osc(1, a.seed * 3 + i) * a.S * 0.04;
      merge(i ? res.front : res.back, lilyPad(x + drift, y + bob, R * k2, TILT, r() * 6 + env.osc(1, a.seed) * 0.06, i ? P.leaf2 : P.leaf, mixHex(P.leaf, "#000000", 0.3), rng(a.seed * 7 + i)));
    });
    // a stem rising through or beside the letter with a bloom; sometimes a woven vine of pickerelweed
    const kind = r();
    if (kind < 0.6) {
      const x0 = pads[0][0] + (r() - 0.5) * a.S * 0.3;
      const y0 = pads[0][1] + bob;
      const top: XY = [x0 + (r() - 0.5) * a.S * 0.6 + life.sway, a.top - a.S * between(r, 0.1, 0.7)];
      const st = curve([[x0, y0], [x0 + (top[0] - x0) * 0.3 + (r() - 0.5) * a.S * 0.2, (y0 + top[1]) / 2], top], 18);
      const n = Math.max(2, Math.round(st.length * Math.min(1, g * 1.2)));
      const vis = st.slice(0, n);
      (r() > 0.5 ? res.front : res.back).ink.push(...brush(vis, a.S * 0.025, P.stem, 1, "none"));
      if (g > 0.75) {
        const open = ((g - 0.75) / 0.25) * life.open;
        const e = vis[vis.length - 1];
        merge(res.front, k.bloom(e[0], e[1], a.S * between(r, 0.3, 0.42), 0, open, rng(a.seed * 31), Math.floor(r() * 2), life));
      }
    } else {
      const w = weave(a, k, { ...life, g: life.g * (1 - life.w) });
      merge(res.back, w.back);
      merge(res.front, w.front);
    }
    // a lily resting on the side pad
    if (r() > 0.5 && g > 0.6) {
      const [x, y, R] = pads[1];
      merge(res.front, waterLily(x, y - R * 0.15 + bob, R * 0.75, P.b2, P.b1, P.center, P.line, rng(a.seed * 77), ((g - 0.6) / 0.4) * life.open));
    }
    return res;
  },
  extras: (env, anchors) => {
    const out = { backInk: [] as Shape[], frontWash: [] as Shape[], frontInk: [] as Shape[] };
    const ring = (x: number, y: number, q: number, S: number, op: number) => {
      const rr = S * (0.4 + q * 2.4);
      out.backInk.push({ d: smoothD(blob(x, y, rr, rr * TILT, rng(x), 24, 0.02), true), stroke: mixHex(env.P.sky2 ?? env.P.line, env.P.line, 0.4), sw: Math.max(1, S * 0.012), opacity: op * (1 - q) });
    };
    if (env.motion === "signature" && anchors.length) {
      anchors.forEach((a, i) => {
        const q = frac(env.t / env.period + a.seed);
        if (i % 2 === 0) ring(a.ax, a.base + a.S * 0.15, q, a.S, 0.6);
      });
      const u = frac(env.t / env.period);
      const x = -60 + (env.w + 120) * u;
      const y = env.h * 0.3 + Math.sin(u * Math.PI * 4) * env.h * 0.08;
      const df = dragonfly(x, y, env.size * 0.22, Math.PI / 2 + Math.sin(u * 30) * 0.1, Math.cos(env.t * 30), "#2F5D7A", "#DDEBF2");
      out.frontWash.push(...df.wash);
      out.frontInk.push(...df.ink);
    }
    if (!env.still) {
      const s = env.state;
      s.effects = s.effects.filter((e) => env.t - e.born < (e.kind === "petal" ? 12 : 3));
      for (const e of s.effects) {
        const tau = env.t - e.born;
        if (tau < 0) continue;
        if (e.kind === "ripple") [0, 0.15, 0.3].forEach((d) => tau / 3 - d > 0 && ring(e.x!, e.y!, tau / 3 - d, env.size, 0.8));
        else if (e.kind === "petal") {
          const k = tau / 12;
          const dir = e.seed > 0.5 ? 1 : -1;
          const x = (e.x ?? 0) + dir * env.w * 0.8 * k + Math.sin(tau * 0.8 + e.seed * 9) * 30;
          const y = (e.y ?? 0) + Math.sin(tau * 0.6 + e.seed * 4) * 12;
          const lf = leaf(x, y, tau * 0.5 + e.seed * 6, env.size * 0.16, env.size * 0.05, 0.1, 1);
          out.frontWash.push({ d: smoothD(lf.outline.map(([px, py]) => [px, y + (py - y) * 0.55] as XY), true), fill: e.seed > 0.3 ? env.P.b1 : env.P.b2 });
        }
      }
    }
    return out;
  },
  onSpace: (s, t, anchors) => {
    anchors.forEach((a, i) => s.effects.push({ kind: "ripple", born: t + i * 0.05, seed: Math.random(), x: a.ax, y: a.base + a.S * 0.15 }));
  },
  onEnter: (s, t, _a, w, h) => {
    for (let i = 0; i < 14; i++) {
      const left = Math.random() > 0.5;
      s.effects.push({ kind: "petal", born: t + i * 0.25, seed: left ? 0.5 + Math.random() * 0.5 : Math.random() * 0.5, x: left ? -40 - Math.random() * 200 : w + 40 + Math.random() * 200, y: h * (0.4 + Math.random() * 0.5) });
    }
  },
};

