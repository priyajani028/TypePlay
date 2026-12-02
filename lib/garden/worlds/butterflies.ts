import { clamp, frac, mixHex, type Shape, type XY } from "../../scene";
import { between, blob, rng, smoothD } from "../core";
import { butterflyB, daisy, bud, type WingColors } from "../brush";
import { SPECIES } from "../creatures";
import { merge } from "../paint";
import { weave, type Kit } from "../weave";
import type { GardenWorld, GPalette } from "../world";

const P0: GPalette = {
  id: "conservatory",
  name: "Conservatory",
  scene: true,
  dark: false,
  paper: "#F4F0E8",
  text: "#3A3129",
  stem: "#6F8F60",
  leaf: "#8FAE7C",
  leaf2: "#B2C9A0",
  vein: "#F1F5EA",
  withered: "#A0927A",
  b1: "#F2C3CF",
  b2: "#F7F2E6",
  b3: "#F0D58C",
  shade: "#E2A8B7",
  detail: "#FFFFFF",
  center: "#E8C25E",
  line: "#5A4A3C",
  accent: "#9DB8E6",
  sky: "#EEEDE6",
  sky2: "#E4EAE3",
  ground: "#D9DCC8",
  ground2: "#C6CDB2",
  glow: "#FFF6D6",
};

const PALETTES: GPalette[] = [
  P0,
  { ...P0, id: "specimen", name: "Specimen box", scene: false, paper: "#EFE7D8", text: "#2B241D", stem: "#6B5E45", leaf: "#8C8060", leaf2: "#A69A78", vein: "#EFE7D8", line: "#2B241D" },
  { ...P0, id: "pastel", name: "Pastel cobalt", scene: false, paper: "#F3EEE6", text: "#1B2A6B", stem: "#2C46B5", leaf: "#2C46B5", leaf2: "#3D57C4", vein: "#F3EEE6", b1: "#F2B6C6", b2: "#F2B6C6", line: "#1B2A6B" },
  { ...P0, id: "monarch", name: "Monarch", scene: false, paper: "#F5EDE0", text: "#1E1A16", stem: "#4D5E3A", leaf: "#6E7F4F", leaf2: "#879866", vein: "#F5EDE0", b1: "#E07B24", b2: "#E07B24", line: "#1E1A16" },
];

function wingsFor(i: number, P: GPalette): { c: WingColors; shape: 0 | 1 | 2 } {
  const sp = SPECIES[i % SPECIES.length];
  // soften towards pastel, like hand-tinted plates
  return {
    c: { wing: mixHex(sp.base, "#FFFFFF", 0.15), edge: mixHex(sp.edge, P.paper, 0.15), spot: sp.mark, body: mixHex(sp.edge, "#000000", 0.35) },
    shape: sp.shape,
  };
}

function kit(P: GPalette): Kit {
  return {
    stem: P.stem,
    stemW: 0.022,
    leaf: { fill: P.leaf, vein: P.vein, shape: 0 },
    leafLen: 0.26,
    leafWid: 0.07,
    withered: P.withered,
    bloomSize: 0.2,
    tendrils: true,
    variants: 3,
    bloom: (x, y, R, ang, open, r, v) =>
      v === 2
        ? bud(x, y, R, { petal: P.b1, shade: P.shade, detail: P.detail, center: P.center, line: P.line }, P.leaf, r, ang)
        : daisy(x, y, R, { petal: v ? P.b3 : P.b1, shade: P.shade, detail: P.detail, center: P.center, line: P.line }, r, open, 0.85, ang * 0.3, 6),
  };
}

function backdrop(w: number, h: number, P: GPalette): Shape[] {
  const out: Shape[] = [{ d: `M0 0H${w}V${h}H0Z`, fill: P.paper }];
  const r = rng(51);
  if (!P.scene) {
    // a specimen-card frame
    const m = Math.min(w, h) * 0.06;
    out.push({ d: `M${m} ${m}H${w - m}V${h - m}H${m}Z`, stroke: P.line, sw: 1, opacity: 0.25 });
    out.push({ d: `M${m + 8} ${m + 8}H${w - m - 8}V${h - m - 8}H${m + 8}Z`, stroke: P.line, sw: 0.6, opacity: 0.18 });
    return out;
  }
  // soft light through glass
  out.push({ d: smoothD(blob(w * 0.5, h * 0.4, w * 0.45, h * 0.4, r, 20, 0.15), true), fill: "#FBFAF4", opacity: 0.9 });
  // glasshouse arches
  const cx = w / 2;
  const base = h * 0.95;
  const R = Math.min(w * 0.48, h * 0.85);
  let d = "";
  for (const k of [1, 0.98, 0.62]) {
    for (let i = 0; i <= 40; i++) {
      const a = Math.PI + (i / 40) * Math.PI;
      d += `${i ? "L" : "M"}${(cx + Math.cos(a) * R * k).toFixed(1)} ${(base + Math.sin(a) * R * k).toFixed(1)}`;
    }
  }
  for (let i = 1; i < 14; i++) {
    const a = Math.PI + (i / 14) * Math.PI;
    d += `M${(cx + Math.cos(a) * R * 0.62).toFixed(1)} ${(base + Math.sin(a) * R * 0.62).toFixed(1)}L${(cx + Math.cos(a) * R).toFixed(1)} ${(base + Math.sin(a) * R).toFixed(1)}`;
  }
  for (let i = -6; i <= 6; i++) {
    const x = cx + (i / 6) * R * 0.6;
    d += `M${x.toFixed(1)} ${base.toFixed(1)}L${x.toFixed(1)} ${(base - Math.sqrt(Math.max(0, (R * 0.62) ** 2 - (x - cx) ** 2))).toFixed(1)}`;
  }
  out.push({ d, stroke: "#8C8A7A", sw: 2, opacity: 0.35 });
  // potted palms and hanging ferns
  for (const fx of [0.08, 0.92]) {
    for (let i = 0; i < 7; i++) {
      const x = w * fx + (r() - 0.5) * 60;
      const L = h * between(r, 0.15, 0.35);
      const pts: XY[] = Array.from({ length: 9 }, (_, k) => [x + Math.sin(k * 0.6 + i) * 10, -10 + (L * k) / 8]);
      out.push({ d: smoothD(pts), stroke: "#7D9A6A", sw: 2, opacity: 0.6 });
      for (let k = 2; k < 9; k++) out.push({ d: smoothD(blob(pts[k][0] + (k % 2 ? 9 : -9), pts[k][1], 10, 4, r, 8, 0.2, k % 2 ? 0.5 : -0.5), true), fill: "#A3BC8E", opacity: 0.75 });
    }
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.3;
      const x0 = w * fx;
      const y0 = h * 0.82;
      out.push({ d: smoothD([[x0, y0], [x0 + Math.cos(a) * h * 0.12, y0 + Math.sin(a) * h * 0.18], [x0 + Math.cos(a) * h * 0.22, y0 + Math.sin(a) * h * 0.2 + 20]]), stroke: "#7FA06C", sw: 5, opacity: 0.6 });
    }
    out.push({ d: smoothD(blob(w * fx, h * 0.9, w * 0.04, h * 0.07, r, 12, 0.08), true), fill: "#C78F6A", opacity: 0.85 });
  }
  out.push({ d: `M0 ${h * 0.93}H${w}V${h}H0Z`, fill: "#D8D2C2", opacity: 0.8 });
  return out;
}

export const butterflies: GardenWorld = {
  id: "butterflies",
  name: "The Butterfly Conservatory",
  fontId: "instrument",
  seedWord: "wings",
  palettes: PALETTES,
  fullFrame: true,
  signature: { name: "Flutter", note: "Wings open, close and take short flights" },
  hints: ["every key hatches a butterfly or moth", "space makes them flutter", "backspace folds their wings", "enter releases the flock"],
  canvasHints: ["draw a vine; butterflies come to it", "space makes them flutter", "backspace removes the last", "enter releases the flock"],
  layout: { y: 0.7, maxH: 0.2, maxW: 0.7 },
  backdrop,
  kit,
  letter: (a, life, env, k, l) => {
    const res = weave(a, k, { ...life, g: life.g });
    const r = rng(a.seed * 911 + 2);
    const s = env.state;
    const species = ((l.ch.codePointAt(0) ?? 0) * 7 + Math.floor(a.seed * 3)) % SPECIES.length;
    const { c, shape } = wingsFor(species, env.P);
    const size = a.S * between(r, 0.45, 0.7);
    let x = a.ax + (r() - 0.5) * a.S * 0.6 + env.osc(1, a.seed * 6) * a.S * 0.08;
    let y = a.top - a.S * between(r, 0.5, 1.6) + env.osc(2, a.seed * 4) * a.S * 0.06;
    let angle = between(r, -0.4, 0.4) + env.osc(1, a.seed * 3) * 0.1;
    let open = 0.6 + 0.4 * Math.abs(env.osc(1, a.seed * 9));
    if (env.motion === "signature") {
      const u = frac(env.t / env.period + a.seed);
      open = Math.cos(env.t * 14 + a.seed * 20);
      x += Math.sin(u * Math.PI * 2) * a.S * 0.5;
      y -= Math.sin(u * Math.PI) * a.S * 0.5;
    }
    let alpha = 1;
    const g = life.g;
    if (g < 1) open = 0.12 + 0.88 * g;
    if (!env.still) {
      const fl = s.extra.flutterAt as number | undefined;
      if (fl !== undefined && env.t - fl < 2.2) {
        const q = (env.t - fl) / 2.2;
        open = Math.cos((env.t - fl) * 26 + a.seed * 5);
        y -= Math.sin(Math.PI * q) * a.S * 0.6;
        x += Math.sin(q * Math.PI * 2 + a.seed * 6) * a.S * 0.25;
      }
      const flyAt = s.extra.flyAt as number | undefined;
      if (flyAt !== undefined && l.born < flyAt && env.t > flyAt) {
        const q = (env.t - flyAt - a.i * 0.06) / 2.6;
        if (q > 0) {
          open = Math.cos(env.t * 24 + a.seed * 5);
          const dir = a.seed > 0.5 ? 1 : -1;
          x += dir * env.w * 0.7 * q * q;
          y -= env.h * 0.9 * q;
          angle = dir * 0.6;
          alpha = clamp(1.2 - q, 0, 1);
        }
      }
    }
    if (life.w > 0) {
      open = Math.max(0.06, open * (1 - life.w * 1.6));
      alpha *= 1 - Math.max(0, life.w - 0.6) / 0.4;
    }
    if (alpha > 0.01 && g > 0.05) merge(res.front, butterflyB(x, y, size * (0.4 + 0.6 * Math.min(1, g * 1.5)), angle, open, c, shape, alpha));
    return res;
  },
  onSpace: (s, t) => {
    s.extra.flutterAt = t;
  },
  onEnter: (s, t) => {
    s.extra.flyAt = t;
    s.letters.forEach((l) => {
      if (l.dying === undefined && !l.path) l.dying = t + 2.4;
    });
  },
};
