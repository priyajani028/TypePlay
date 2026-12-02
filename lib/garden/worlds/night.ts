import { clamp, frac, type Shape, type XY } from "../../scene";
import { between, blob, easeInOut, rng, smoothD } from "../core";
import { bell, daisy, glow, rose, type BloomColors } from "../brush";
import { weave, type Anchor, type Kit, type Life } from "../weave";
import type { Env, GardenWorld, GPalette } from "../world";

const P0: GPalette = {
  id: "moonlit",
  name: "Moonlit garden",
  scene: true,
  dark: true,
  paper: "#1B2440",
  text: "#EFE6CC",
  stem: "#4F7A62",
  leaf: "#4E7C63",
  leaf2: "#6A9A7C",
  vein: "#B9D3C2",
  withered: "#4A5148",
  b1: "#F4F0E4",
  b2: "#F1DCE2",
  b3: "#F2E3A8",
  shade: "#D9D3C4",
  detail: "#FFFFFF",
  center: "#E7CF7A",
  line: "#2A3A40",
  accent: "#F6E7A1",
  sky: "#2A355C",
  sky2: "#5B5F8E",
  ground: "#2C4A40",
  ground2: "#21382F",
  glow: "#F8EBB0",
};

const PALETTES: GPalette[] = [
  P0,
  { ...P0, id: "gold", name: "Gold leaf", scene: false, paper: "#0A0A0A", text: "#E9D9A6", stem: "#C8A64E", leaf: "#C8A64E", leaf2: "#D9B862", vein: "#0A0A0A", b1: "#F4EEE0", b2: "#F4EEE0", shade: "#D8CFBC", line: "#C8A64E", glow: "#F3D98A" },
  { ...P0, id: "indigo", name: "Indigo hour", scene: false, paper: "#141B3A", text: "#E8E2F4", stem: "#7D8BD8", leaf: "#6A79CC", leaf2: "#8592E0", vein: "#141B3A", b1: "#F6F1FA", b2: "#E8D8F2", shade: "#D7CDE6", line: "#9CA8EA", glow: "#E9E2FF" },
  { ...P0, id: "aurora-night", name: "Aurora", scene: false, paper: "#0B1A1A", text: "#DFF5EC", stem: "#4FA88A", leaf: "#3F8F77", leaf2: "#58A98E", vein: "#0B1A1A", b1: "#E8FFF6", b2: "#BDF2E0", shade: "#A7DCCB", line: "#7FD3B4", glow: "#C9FFE9" },
];

const bc = (P: GPalette, petal: string): BloomColors => ({ petal, shade: P.shade, detail: P.detail, center: P.center, line: P.line });

function kit(P: GPalette): Kit {
  return {
    stem: P.stem,
    stemW: 0.03,
    leaf: { fill: P.leaf, vein: P.vein, shape: 0 },
    leafLen: 0.32,
    leafWid: 0.08,
    withered: P.withered,
    bloomSize: 0.3,
    tendrils: true,
    variants: 4,
    bloom: (x, y, R, ang, open, r, v) => {
      if (v === 0) return bell(x, y, R * 0.9, bc(P, P.b1), r, open, ang + Math.PI, 1.5); // moonflower trumpet
      if (v === 1) return daisy(x, y, R * 0.55, bc(P, P.b1), r, open, 0.9, ang * 0.3, 5); // jasmine
      if (v === 2) return rose(x, y, R * 0.85, { ...bc(P, P.b2), detail: P.paper }, r, open, ang * 0.2);
      return daisy(x, y, R * 0.7, bc(P, P.b3), r, open, 0.8, ang * 0.3, 4); // evening primrose
    },
  };
}

function backdrop(w: number, h: number, P: GPalette): Shape[] {
  const out: Shape[] = [{ d: `M0 0H${w}V${h}H0Z`, fill: P.paper }];
  const r = rng(61);
  let st = "";
  for (let i = 0; i < (w * h) / 5000; i++) {
    const x = r() * w;
    const y = r() * h * 0.6;
    const rr = 0.5 + r() * 1.1;
    st += `M${(x - rr).toFixed(1)} ${y.toFixed(1)}a${rr.toFixed(1)} ${rr.toFixed(1)} 0 1 0 ${(rr * 2).toFixed(1)} 0a${rr.toFixed(1)} ${rr.toFixed(1)} 0 1 0 ${(-rr * 2).toFixed(1)} 0Z`;
  }
  if (!P.scene) {
    out.push({ d: st, fill: P.text, opacity: 0.35 });
    return out;
  }
  // purple-blue sky with clouds
  out.push({ d: `M0 ${h * 0.25}H${w}V${h * 0.6}H0Z`, fill: P.sky2, opacity: 0.4 });
  for (let i = 0; i < 6; i++) out.push({ d: smoothD(blob(w * (0.1 + i * 0.17), h * (0.12 + r() * 0.15), w * between(r, 0.1, 0.18), h * 0.05, r, 16, 0.3), true), fill: "#8E8FB8", opacity: 0.35 });
  out.push({ d: st, fill: "#F3EBD2", opacity: 0.6 });
  // cypress & topiary silhouettes
  const cypress = (x: number, hh: number, wd: number, col: string) => out.push({ d: smoothD([[x - wd, h * 0.62], [x - wd * 0.7, h * 0.62 - hh * 0.6], [x, h * 0.62 - hh], [x + wd * 0.7, h * 0.62 - hh * 0.6], [x + wd, h * 0.62]], true), fill: col, opacity: 0.95 });
  [0.12, 0.22, 0.7, 0.78, 0.88].forEach((fx, i) => cypress(w * fx, h * between(r, 0.25, 0.42), w * 0.025, i % 2 ? "#2D4A3E" : "#35574A"));
  // hedge with arches
  const hedge: XY[] = [[-30, h + 30], [-30, h * 0.58]];
  for (let i = 0; i <= 10; i++) hedge.push([(w * i) / 10, h * 0.56 - Math.abs(Math.sin(i * 1.3)) * h * 0.02]);
  hedge.push([w + 30, h * 0.58], [w + 30, h + 30]);
  out.push({ d: smoothD(hedge, true), fill: "#2E4D42" });
  [0.18, 0.82].forEach((fx) => out.push({ d: smoothD([[w * fx - w * 0.05, h * 0.66], [w * fx - w * 0.05, h * 0.5], [w * fx, h * 0.44], [w * fx + w * 0.05, h * 0.5], [w * fx + w * 0.05, h * 0.66]], true), fill: "#1F3530" }));
  // stone path
  out.push({ d: `M0 ${h * 0.7}H${w}V${h}H0Z`, fill: P.ground2 });
  for (let i = 0; i < 30; i++) {
    const y = h * (0.72 + Math.pow(r(), 0.8) * 0.28);
    const k = (y / h - 0.7) * 3;
    out.push({ d: smoothD(blob(r() * w, y, 20 + k * 40, 6 + k * 14, r, 12, 0.15), true), fill: "#5E6B78", opacity: 0.5 });
  }
  return out;
}

function nightLetter(a: Anchor, life: Life, env: Env, k: Kit) {
  const res = weave(a, k, life);
  const P = env.P;
  const light = clamp(1 - life.w * 2.4, 0, 1) * (0.7 + 0.3 * (0.5 + 0.5 * env.osc(2, a.seed * 8)));
  const r = rng(a.seed * 444);
  // glow around the letter's blooms: approximate at the vine end
  const half = Math.max(a.S * 0.2, (a.x2 - a.x1) / 2);
  const gx = a.ax + (r() > 0.5 ? 1 : -1) * (half + a.S * 0.2);
  const gy = a.top - a.S * 0.4;
  const glowShapes = glow(gx, gy, a.S * 0.32, P.glow, light * life.g * 0.7);
  // fireflies around the letter
  const flies: Shape[] = [];
  for (let i = 0; i < 2; i++) {
    const fx = a.ax + env.osc(1, a.seed * 10 + i * 2) * a.S * 0.8;
    const fy = a.top - a.S * (0.6 + i * 0.6) + env.osc(2, a.seed * 7 + i) * a.S * 0.3;
    const blink = 0.4 + 0.6 * (0.5 + 0.5 * env.osc(3, a.seed * 13 + i * 3));
    flies.push(...glow(fx, fy, a.S * 0.09, P.glow, light * blink * life.g * 1.5));
    flies.push({ d: `M${fx - 2.2} ${fy}a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0Z`, fill: "#FFF9DE", opacity: light * blink * life.g });
  }
  return { ...res, glow: [...glowShapes, ...flies] };
}

export const night: GardenWorld = {
  id: "night",
  name: "The Secret Garden at Night",
  fontId: "instrument",
  seedWord: "nocturne",
  palettes: PALETTES,
  fullFrame: true,
  signature: { name: "Fireflies", note: "A drifting cloud of fireflies" },
  hints: ["type to grow night blooms and fireflies", "space scatters fireflies", "backspace dims the latest light", "enter brings out the moon"],
  canvasHints: ["draw a vine of moonflowers", "space scatters fireflies", "backspace dims the last", "enter brings out the moon"],
  layout: { y: 0.68, maxH: 0.19, maxW: 0.7 },
  backdrop,
  kit,
  letter: (a, life, env, k) => {
    const res = nightLetter(a, life, env, k);
    // glow is attached through extras via the shared state for this frame
    (env.state.extra.__glow ??= []).push(...res.glow);
    return { back: res.back, front: res.front };
  },
  extras: (env) => {
    const out = { backWash: [] as Shape[], backInk: [] as Shape[], glow: [] as Shape[] };
    const s = env.state;
    out.glow.push(...(s.extra.__glow ?? []));
    s.extra.__glow = [];
    // the moon
    const moonAt = s.extra.moonAt as number | undefined;
    if (moonAt !== undefined || env.still) {
      const k = env.still ? 1 : easeInOut((env.t - (moonAt ?? 0)) / 3.2);
      const up = env.still ? 1 : s.extra.moonUp ? k : 1 - k;
      if (up > 0.001) {
        const mx = env.w * 0.76;
        const my = env.h * (0.95 - 0.74 * up);
        const R = Math.min(env.w, env.h) * 0.075;
        out.glow.push(...glow(mx, my, R * 2.4, "#F3EAC8", up));
        const r = rng(77);
        // a crescent: disc minus an offset disc
        const disc = blob(mx, my, R, R, r, 28, 0.01);
        out.backWash.push({ d: smoothD(disc, true), fill: "#F4EBCB", opacity: up });
        out.backWash.push({ d: smoothD(blob(mx + R * 0.45, my - R * 0.2, R * 0.92, R * 0.92, r, 28, 0.01), true), fill: env.P.scene ? "#2A355C" : env.P.paper, opacity: up });
      }
    }
    // signature: a cloud of fireflies
    if (env.motion === "signature") {
      for (let i = 0; i < 30; i++) {
        const sd = frac(i * 0.6180339887);
        const u = frac(env.t / env.period + sd);
        const x = env.w * (0.1 + 0.8 * frac(sd * 7.3)) + Math.sin(u * Math.PI * 2 + sd * 9) * env.w * 0.05;
        const y = env.h * (0.25 + 0.45 * frac(sd * 3.7)) + Math.cos(u * Math.PI * 2 + sd * 5) * env.h * 0.04;
        const blink = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 3 + sd * 20);
        out.glow.push(...glow(x, y, env.size * 0.07, env.P.glow, blink * 1.4));
        out.glow.push({ d: `M${x - 2} ${y}a2 2 0 1 0 4 0a2 2 0 1 0 -4 0Z`, fill: "#FFF9DE", opacity: blink });
      }
    }
    if (!env.still) {
      s.effects = s.effects.filter((e) => env.t - e.born < 6);
      for (const e of s.effects) {
        const tau = env.t - e.born;
        if (tau < 0) continue;
        const q = tau / 6;
        const a = e.seed * Math.PI * 2;
        const dist = env.size * (0.5 + 4.5 * Math.sqrt(q));
        const x = (e.x ?? env.w / 2) + Math.cos(a) * dist + Math.sin(tau * 3 + e.seed * 9) * 12;
        const y = (e.y ?? env.h / 2) + Math.sin(a) * dist * 0.6 - tau * 14;
        const blink = 0.55 + 0.45 * Math.sin(tau * 6 + e.seed * 20);
        out.glow.push(...glow(x, y, env.size * 0.07, env.P.glow, blink * (1 - q) * 1.5));
        out.glow.push({ d: `M${x - 2} ${y}a2 2 0 1 0 4 0a2 2 0 1 0 -4 0Z`, fill: "#FFF9DE", opacity: blink * (1 - q) });
      }
    }
    return out;
  },
  onSpace: (s, t, anchors) => {
    for (let i = 0; i < 28; i++) {
      const a = anchors[Math.floor(Math.random() * anchors.length)];
      s.effects.push({ kind: "fly", born: t + Math.random() * 0.4, seed: Math.random(), x: a?.ax, y: a ? a.top - a.S * 0.6 : undefined });
    }
  },
  onEnter: (s, t) => {
    s.extra.moonUp = !s.extra.moonUp;
    s.extra.moonAt = t;
  },
};

