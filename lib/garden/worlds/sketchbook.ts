import { clamp, frac, type Shape } from "../../scene";
import { blob, easeInOut, hatch, rng, smoothD } from "../core";
import { bud, daisy, pen } from "../brush";
import { weave, type Kit } from "../weave";
import type { GardenWorld, GPalette } from "../world";

/* Line-art world: fills are paper-coloured (so lines behind are hidden), everything else is pen work. */

const BASE: GPalette = {
  id: "graphite",
  name: "Graphite",
  scene: true,
  dark: false,
  paper: "#F1E8D2",
  text: "#2E2A24",
  stem: "#3C3833",
  leaf: "#F1E8D2",
  leaf2: "#F1E8D2",
  vein: "#3C3833",
  withered: "#9A9080",
  b1: "#F1E8D2",
  b2: "#F1E8D2",
  b3: "#F1E8D2",
  shade: "#E4D9C0",
  detail: "#3C3833",
  center: "#E4D9C0",
  line: "#3C3833",
  accent: "#3C3833",
  sky: "#E6D9BC",
  sky2: "#D9C9A6",
  ground: "#E4D7BA",
  ground2: "#D8C8A8",
  glow: "#FFF6DA",
};

const PALETTES: GPalette[] = [
  BASE,
  { ...BASE, id: "sepia", name: "Sepia ink", paper: "#EFE2C8", text: "#2A1D12", stem: "#3B2616", vein: "#3B2616", detail: "#3B2616", line: "#3B2616", leaf: "#EFE2C8", leaf2: "#EFE2C8", b1: "#EFE2C8", b2: "#EFE2C8", b3: "#EFE2C8", shade: "#E1D0AE", center: "#E1D0AE", accent: "#3B2616" },
  { ...BASE, id: "watercolour", name: "Watercolour study", paper: "#F5EFE2", text: "#3A3026", stem: "#5D7348", leaf: "#B7C79A", leaf2: "#CBD7B0", vein: "#4A5A3A", detail: "#4A3F33", line: "#4A3F33", b1: "#E7B7C0", b2: "#C9B7DE", b3: "#F0D49A", shade: "#D7A2AE", center: "#E5C26A", accent: "#4A3F33" },
  { ...BASE, id: "cyanotype", name: "Cyanotype", scene: false, dark: true, paper: "#1F4E8C", text: "#F2F5FB", stem: "#F2F5FB", leaf: "#1F4E8C", leaf2: "#1F4E8C", vein: "#F2F5FB", detail: "#F2F5FB", line: "#F2F5FB", b1: "#1F4E8C", b2: "#1F4E8C", b3: "#1F4E8C", shade: "#2A5D9E", center: "#2A5D9E", accent: "#F2F5FB", withered: "#8AA3C9" },
  { ...BASE, id: "sanguine", name: "Red chalk", paper: "#F2E6D6", text: "#5A2416", stem: "#8A3A24", vein: "#8A3A24", detail: "#8A3A24", line: "#8A3A24", leaf: "#F2E6D6", leaf2: "#F2E6D6", b1: "#F2E6D6", b2: "#F2E6D6", b3: "#F2E6D6", shade: "#E6D2BC", center: "#E6D2BC", accent: "#8A3A24" },
];

function kit(P: GPalette): Kit {
  return {
    stem: P.stem,
    stemW: 0.012,
    leaf: { fill: P.leaf, vein: P.vein, shape: 0, outline: P.line },
    leafLen: 0.3,
    leafWid: 0.075,
    withered: P.withered,
    bloomSize: 0.28,
    tendrils: true,
    variants: 3,
    bloom: (x, y, R, ang, open, r, v) => {
      const c = { petal: P.b1, shade: P.shade, detail: P.detail, center: P.center, line: P.line };
      if (v === 0) {
        const p = daisy(x, y, R, { ...c, petal: P.b1, shade: P.b2 }, r, open, 0.7, ang * 0.3, 18);
        // stronger pen outline on the petals
        p.ink = p.ink.map((s) => (s.stroke ? { ...s, opacity: 0.95, sw: Math.max(0.8, (s.sw ?? 1) * 1.6) } : s));
        p.ink.push(hatch(x + R * 0.12, y + R * 0.05, R * 0.22, R * 0.14, 0.8, 2.2, P.line, r, 0.6, 0.6));
        return p;
      }
      if (v === 1) {
        // seed-head study: a scaly bulb and fine radiating threads, all pen work
        const p = { wash: [] as Shape[], ink: [] as Shape[] };
        const bulb = blob(x, y + R * 0.3, R * 0.3, R * 0.38, r, 14, 0.06);
        p.wash.push({ d: smoothD(bulb, true), fill: P.paper });
        p.ink.push({ d: smoothD(bulb, true), stroke: P.line, sw: 1, opacity: 0.9 });
        p.ink.push(hatch(x, y + R * 0.3, R * 0.26, R * 0.32, 0.7, 3, P.line, r, 0.5, 0.6));
        let d = "";
        for (let i = 0; i < 24; i++) {
          const a = -Math.PI / 2 + (i / 23 - 0.5) * 2.2;
          const L = R * open * (0.7 + 0.3 * r());
          d += `M${x.toFixed(1)} ${(y - R * 0.05).toFixed(1)}q${(Math.cos(a) * L * 0.4).toFixed(1)} ${(Math.sin(a) * L * 0.6).toFixed(1)} ${(Math.cos(a) * L).toFixed(1)} ${(Math.sin(a) * L).toFixed(1)}`;
        }
        p.ink.push({ d, stroke: P.line, sw: 0.8, opacity: 0.85 });
        return p;
      }
      const p = bud(x, y, R, c, P.leaf, r, ang);
      p.ink.push({ d: smoothD(blob(x, y - R * 0.5, R * 0.32, R * 0.55, r, 12, 0.05), true), stroke: P.line, sw: 1, opacity: 0.9 });
      return p;
    },
  };
}

function backdrop(w: number, h: number, P: GPalette): Shape[] {
  const out: Shape[] = [{ d: `M0 0H${w}V${h}H0Z`, fill: P.paper }];
  const r = rng(71);
  if (P.scene) {
    // aged page: warm edges, a soft shadow falling across, the gutter of a book
    out.push({ d: smoothD(blob(w * 0.5, h * 0.5, w * 0.48, h * 0.46, r, 24, 0.12), true), fill: "#FBF5E6", opacity: 0.5 });
    out.push({ d: `M0 0L${w * 0.42} 0L0 ${h * 0.7}Z`, fill: "#C9B48C", opacity: 0.18 });
    out.push({ d: `M${w * 0.5 - 1} 0V${h}`, stroke: "#B9A57E", sw: 2, opacity: 0.45 });
    out.push({ d: `M${w * 0.5 - 18} 0V${h}`, stroke: "#C9B48C", sw: 24, opacity: 0.12 });
    out.push({ d: `M${w * 0.5 - 8} ${h * 0.12}a6 6 0 1 0 12 0a6 6 0 1 0 -12 0Z`, fill: "#3A2E22", opacity: 0.7 });
    // grid notes in the corner
    let gd = "";
    for (let i = 0; i <= 5; i++) {
      gd += `M${w * 0.56} ${h * 0.08 + i * 18}H${w * 0.56 + 90}`;
      gd += `M${w * 0.56 + i * 18} ${h * 0.08}V${h * 0.08 + 90}`;
    }
    out.push({ d: gd, stroke: P.line, sw: 0.7, opacity: 0.3 });
    // a coffee ring
    out.push({ d: smoothD(blob(w * 0.86, h * 0.8, 46, 44, r, 24, 0.03), true), stroke: "#B48B5A", sw: 4, opacity: 0.18 });
  }
  const m = Math.min(w, h) * 0.045;
  out.push({ d: `M${m} ${m}H${w - m}V${h - m}H${m}Z`, stroke: P.line, sw: 0.8, opacity: 0.35 });
  let d = "";
  for (let k = 0; k < 3; k++) d += `M${m * 2} ${(h * 0.84 + k * 22).toFixed(1)}H${w * 0.45}`;
  out.push({ d, stroke: P.line, sw: 0.5, opacity: 0.15 });
  return out;
}

export const sketchbook: GardenWorld = {
  id: "sketchbook",
  name: "The Botanical Sketchbook",
  fontId: "caveat",
  seedWord: "botanica",
  palettes: PALETTES,
  wet: 0.5,
  signature: { name: "Redraw", note: "The pen draws it, then lifts it away" },
  hints: ["type to draw a specimen", "space changes the drawing style", "backspace erases the latest strokes", "enter turns to a fresh page"],
  canvasHints: ["draw a stem; it becomes a study", "space changes the drawing style", "backspace erases the last", "enter turns the page"],
  layout: { y: 0.7, maxH: 0.2, maxW: 0.66 },
  growFor: 2.6,
  backdrop,
  kit,
  paletteFor: (P, s) => {
    const i = PALETTES.findIndex((p) => p.id === P.id);
    return PALETTES[(Math.max(0, i) + s.style) % PALETTES.length];
  },
  backdropKey: (s) => `${s.style}|${s.page}`,
  letter: (a, life, env, k, l) => {
    let g = life.g;
    if (env.motion === "signature") {
      const p = frac(env.t / env.period - a.i * 0.04);
      g = Math.min(g, clamp(p / 0.45, 0, 1)) * (1 - clamp((p - 0.8) / 0.18, 0, 1));
    }
    const res = weave(a, k, { ...life, g });
    // a handwritten figure label above the specimen
    if (g > 0.9 && life.w === 0 && !l.path && a.i % 2 === 0) {
      const n = env.state.letters.filter((x) => !x.path && x.ch !== " ").indexOf(l) + 1;
      res.front.ink.push(env.text(`fig. ${n || a.i + 1}`, a.x1 - a.S * 0.1, a.base + a.S * 0.42, a.S * 0.2, env.P.line, 0.7 * clamp((g - 0.9) * 10, 0, 1), "left"));
    }
    // a little cross-hatched shadow at the foot
    if (g > 0.3) res.back.ink.push(hatch(a.ax, a.base + a.S * 0.08, a.S * 0.35, a.S * 0.05, 1.2, 4, env.P.line, rng(a.seed * 3), 0.35 * g, 0.6));
    return res;
  },
  extras: (env) => {
    const out = { frontWash: [] as Shape[], frontInk: [] as Shape[] };
    const s = env.state;
    out.frontInk.push(env.text(`Plate ${["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"][(s.page - 1) % 10]}`, env.w * 0.5, env.h * 0.14, env.h * 0.05, env.P.line, 0.8, "center"));
    out.frontInk.push(env.text(`${env.P.name.toLowerCase()} study`, env.w * 0.94, env.h * 0.92, env.h * 0.028, env.P.line, 0.55, "right"));
    const at = s.extra.turnAt as number | undefined;
    if (at !== undefined && !env.still) {
      const k = (env.t - at) / 0.9;
      if (k > 0 && k < 1) {
        const x = env.w * (1 - easeInOut(k) * 1.15);
        const curl = env.w * 0.08 * Math.sin(Math.PI * k);
        out.frontWash.push({ d: smoothD([[x - 30, 0], [x - 30 + curl, env.h], [x + curl, env.h], [x, 0]], true), fill: "#000000", opacity: 0.08 });
        out.frontWash.push({ d: `M${x.toFixed(1)} 0L${env.w + 10} 0L${env.w + 10} ${env.h}L${(x + curl).toFixed(1)} ${env.h}Z`, fill: env.P.paper });
        out.frontInk.push(pen([[x, 0], [x + curl, env.h]], 1, env.P.line, 0.3));
      }
    }
    return out;
  },
  onSpace: (s) => {
    s.style = (s.style + 1) % PALETTES.length;
  },
  onEnter: (s, t) => {
    s.extra.turnAt = t;
    s.letters.forEach((l) => {
      if (l.dying === undefined) l.dying = t + 0.35;
    });
    s.page += 1;
  },
};

