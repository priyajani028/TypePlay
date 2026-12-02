import { frac, mixHex, type Shape, type XY } from "../../scene";
import { between, blob, rng, smoothD } from "../core";
import { aster, bee, bell, blades, butterflyB, daisy, poppy, rose, seedGrass, thistle, type BloomColors } from "../brush";
import { merge, parts, type Parts } from "../paint";
import { weave, type Kit } from "../weave";
import type { GardenWorld, GPalette } from "../world";

const P0: GPalette = {
  id: "meadow",
  name: "Meadow",
  scene: true,
  dark: false,
  paper: "#F4EFE3",
  text: "#2A2620",
  stem: "#5E7A4A",
  leaf: "#7E9A5B",
  leaf2: "#A3B27A",
  vein: "#EEF0DC",
  withered: "#A08A62",
  b1: "#F9F7F0",
  b2: "#9A6BB0",
  b3: "#E9B53F",
  shade: "#E3DCCB",
  detail: "#FFFFFF",
  center: "#E6A92E",
  line: "#5A4E3E",
  accent: "#7EA2D6",
  sky: "#EDE6D2",
  sky2: "#DDE4E2",
  ground: "#D6D9AE",
  ground2: "#BCC48E",
  glow: "#FFF4C8",
};

const PALETTES: GPalette[] = [
  P0,
  {
    ...P0,
    id: "rose",
    name: "Ember & indigo",
    scene: false,
    paper: "#F1ECE3",
    text: "#111111",
    stem: "#22389B",
    leaf: "#22389B",
    leaf2: "#2C46B5",
    vein: "#F1ECE3",
    withered: "#8A8270",
    b1: "#E9502F",
    b2: "#E9502F",
    b3: "#F07A52",
    shade: "#D8452A",
    detail: "#F7D8C7",
    center: "#F7D8C7",
    line: "#22389B",
    accent: "#E9502F",
  },
  {
    ...P0,
    id: "noir",
    name: "Midnight ember",
    scene: false,
    dark: true,
    paper: "#0B0B0B",
    text: "#F4EFE6",
    stem: "#3C5BE0",
    leaf: "#3C5BE0",
    leaf2: "#4D6BEE",
    vein: "#0B0B0B",
    withered: "#5B5546",
    b1: "#EE4B2E",
    b2: "#EE4B2E",
    b3: "#F26D4A",
    shade: "#D33C22",
    detail: "#F8D3C2",
    center: "#F8D3C2",
    line: "#3C5BE0",
    accent: "#EE4B2E",
  },
  {
    ...P0,
    id: "pressed",
    name: "Pressed flowers",
    scene: false,
    paper: "#EFE6D6",
    text: "#3A2E24",
    stem: "#8C7A55",
    leaf: "#9E9160",
    leaf2: "#B5A877",
    vein: "#EFE6D6",
    withered: "#A38E6E",
    b1: "#CC8A86",
    b2: "#8E86B5",
    b3: "#D9B26A",
    shade: "#B97470",
    detail: "#F6EADF",
    center: "#D9B26A",
    line: "#6A5A44",
    accent: "#8E86B5",
  },
  { ...P0, id: "saffron", name: "Saffron & moss", scene: false, paper: "#F3ECDD", text: "#1E2416", stem: "#2F4A2A", leaf: "#2F4A2A", leaf2: "#3C5C35", vein: "#F3ECDD", withered: "#8E8366", b1: "#E39A1C", b2: "#E39A1C", b3: "#F0BC4E", shade: "#C47F12", detail: "#FBE7B8", center: "#FBE7B8", line: "#2F4A2A", accent: "#E39A1C" },
  { ...P0, id: "lavender", name: "Lavender field", scene: false, paper: "#EEEAF2", text: "#2A2340", stem: "#5F7350", leaf: "#7D8F68", leaf2: "#9AAA82", vein: "#EEEAF2", b1: "#9C86C9", b2: "#B9A6DE", b3: "#F2E6A8", shade: "#8571B3", detail: "#FFFFFF", center: "#E3C25A", line: "#463C5E", accent: "#C98FB8" },
];

const isRose = (P: GPalette) => P.id === "rose" || P.id === "noir" || P.id === "saffron";

function bloomColors(P: GPalette, v: number): BloomColors {
  const petal = [P.b1, P.b2, P.b3, P.accent][v % 4];
  return { petal, shade: mixHex(petal, P.line, 0.18), detail: P.detail, center: P.center, line: P.line };
}

function kit(P: GPalette): Kit {
  return {
    stem: P.stem,
    stemW: isRose(P) ? 0.05 : 0.032,
    leaf: { fill: P.leaf, vein: P.vein, shape: isRose(P) ? 0 : 0 },
    leafLen: isRose(P) ? 0.36 : 0.32,
    leafWid: isRose(P) ? 0.08 : 0.06,
    withered: P.withered,
    bloomSize: isRose(P) ? 0.38 : 0.3,
    tendrils: true,
    variants: 6,
    bloom: (x, y, R, ang, open, r, v) => {
      if (isRose(P)) return rose(x, y, R * (v % 3 === 2 ? 0.7 : 1), bloomColors(P, 0), r, open, ang * 0.2);
      switch (v) {
        case 0:
          return daisy(x, y, R, { ...bloomColors(P, 0), shade: P.shade }, r, open, 0.75, ang * 0.3);
        case 1:
          return thistle(x, y, R, bloomColors(P, 1), mixHex(P.leaf, "#000000", 0.1), r, open, ang * 0.35);
        case 2:
          return poppy(x, y, R * 0.9, { ...bloomColors(P, 0), petal: "#D9583B", shade: "#C2452D", center: "#2A2620" }, r, open, ang * 0.3);
        case 3:
          return aster(x, y, R * 0.8, bloomColors(P, 3), r, open, 0.8, ang * 0.3);
        case 4:
          return bell(x, y, R * 0.7, bloomColors(P, 1), r, open, ang + Math.PI * 0.9);
        default:
          return daisy(x, y, R * 0.6, { ...bloomColors(P, 2), shade: mixHex(P.b3, "#000000", 0.1), center: mixHex(P.b3, "#000000", 0.25) }, r, open, 0.85, ang * 0.3, 6);
      }
    },
  };
}

function backdrop(w: number, h: number, P: GPalette): Shape[] {
  const out: Shape[] = [{ d: `M0 0H${w}V${h}H0Z`, fill: P.paper }];
  const r = rng(12);
  if (!P.scene) return out;
  // sky, clouds
  out.push({ d: `M0 0H${w}V${h * 0.5}H0Z`, fill: P.sky2, opacity: 0.6 });
  for (let i = 0; i < 6; i++) out.push({ d: smoothD(blob(w * (0.1 + i * 0.17), h * (0.12 + r() * 0.12), w * between(r, 0.12, 0.2), h * 0.06, r, 16, 0.3), true), fill: "#FFFFFF", opacity: 0.6 });
  // far hills
  const hill = (y: number, amp: number, color: string, op: number, ph: number) => {
    const pts: XY[] = [[-40, h + 40]];
    for (let i = 0; i <= 12; i++) pts.push([(w * i) / 12, y - Math.sin(i * 0.6 + ph) * amp - Math.sin(i * 1.7 + ph) * amp * 0.3]);
    pts.push([w + 40, h + 40]);
    out.push({ d: smoothD(pts, true), fill: color, opacity: op });
  };
  hill(h * 0.42, h * 0.03, "#C9CFBE", 0.8, 0.3);
  hill(h * 0.5, h * 0.025, "#D7D3AE", 0.9, 2);
  // tree clumps on the horizon
  for (let i = 0; i < 9; i++) {
    const x = w * (0.62 + i * 0.045) + (r() - 0.5) * 30;
    const y = h * (0.43 - Math.sin(i * 0.7) * 0.03);
    const s = h * between(r, 0.05, 0.1);
    out.push({ d: smoothD(blob(x, y - s * 0.6, s * 0.8, s, r, 14, 0.25), true), fill: i % 2 ? "#8E9C72" : "#A4AE83", opacity: 0.85 });
    out.push({ d: `M${x} ${y}V${y - s * 0.3}`, stroke: "#6E6450", sw: 2, opacity: 0.6 });
  }
  hill(h * 0.58, h * 0.02, P.ground, 1, 1.2);
  hill(h * 0.72, h * 0.015, P.ground2, 0.9, 2.7);
  // speckled field flowers
  let d = "";
  for (let i = 0; i < (w * h) / 2600; i++) {
    const x = r() * w;
    const y = h * (0.56 + Math.pow(r(), 0.8) * 0.44);
    const rr = 0.8 + ((y - h * 0.56) / h) * 6 * r();
    d += `M${(x - rr).toFixed(1)} ${y.toFixed(1)}a${rr.toFixed(1)} ${rr.toFixed(1)} 0 1 0 ${(rr * 2).toFixed(1)} 0a${rr.toFixed(1)} ${rr.toFixed(1)} 0 1 0 ${(-rr * 2).toFixed(1)} 0Z`;
  }
  out.push({ d, fill: "#FBF8EF", opacity: 0.8 });
  let g = "";
  for (let i = 0; i < w / 4; i++) {
    const x = r() * w;
    const y = h * (0.7 + r() * 0.3);
    const L = 10 + r() * 40;
    g += `M${x.toFixed(1)} ${y.toFixed(1)}q${((r() - 0.5) * 10).toFixed(1)} ${(-L / 2).toFixed(1)} ${((r() - 0.5) * 16).toFixed(1)} ${(-L).toFixed(1)}`;
  }
  out.push({ d: g, stroke: "#8C9A6A", sw: 1.2, opacity: 0.55 });
  return out;
}

/** Flying visitors: deterministic loops so posters repeat exactly. */
function visitors(env: Parameters<NonNullable<GardenWorld["extras"]>>[0], n: number, seedBase: number): Parts {
  const out = parts();
  const { w, h, period, t, P } = env;
  for (let i = 0; i < n; i++) {
    const s = frac(seedBase + i * 0.381);
    const u = frac(t / period + s);
    const dir = s > 0.5 ? 1 : -1;
    const x = dir > 0 ? -80 + (w + 160) * u : w + 80 - (w + 160) * u;
    const y = h * (0.18 + s * 0.32) + Math.sin(u * Math.PI * 6 + s * 9) * h * 0.05;
    const flap = Math.cos(t * 16 + s * 20);
    if (i % 3 === 2) merge(out, bee(x, y, env.size * 0.09, dir * 0.3, flap, "#E9B53F", "#2A2620", "#FFFFFF"));
    else {
      const wing = i % 3 === 0 ? P.accent : "#E39A4E";
      merge(out, butterflyB(x, y, env.size * 0.26, dir * 0.45 + Math.sin(u * 20) * 0.15, flap, { wing, edge: mixHex(wing, "#2A2620", 0.55), spot: "#FFFFFF", body: "#2A2620" }, i % 2 ? 1 : 0));
    }
  }
  return out;
}

export const meadow: GardenWorld = {
  id: "meadow",
  name: "The Secret Meadow",
  fontId: "instrument",
  seedWord: "meadow",
  palettes: PALETTES,
  signature: { name: "Visitors", note: "Butterflies and bees drift by" },
  hints: ["type to grow wildflowers", "space sends a breeze", "backspace withers", "enter welcomes butterflies"],
  canvasHints: ["draw a stem and it flowers", "space sends a breeze", "backspace withers the last", "enter welcomes butterflies"],
  layout: { y: 0.66, maxH: 0.2, maxW: 0.72 },
  backdrop,
  kit,
  letter: (a, life, env, k) => {
    const res = weave(a, k, life);
    const r = rng(a.seed * 313 + 1);
    if (env.P.scene || env.P.id === "pressed") {
      merge(res.back, seedGrass(a.x1 + (a.x2 - a.x1) * r(), a.base + a.S * 0.05, a.S * between(r, 1.3, 2.1), env.P.stem, mixHex(env.P.leaf2, env.P.b3, 0.25), r, life.sway, life.g));
      merge(res.front, blades(a.ax + (r() - 0.5) * a.S * 0.6, a.base + a.S * 0.08, a.S * 0.55, env.P.leaf, r, life.sway, 6, life.g));
    }
    return res;
  },
  extras: (env) => {
    const out = { frontWash: [] as Shape[], frontInk: [] as Shape[] };
    const add = (p: Parts) => {
      out.frontWash.push(...p.wash);
      out.frontInk.push(...p.ink);
    };
    if (env.motion === "signature") add(visitors(env, 5, 0.13));
    if (!env.still) {
      const s = env.state;
      s.effects = s.effects.filter((e) => env.t - e.born < 9);
      const flock = s.effects.filter((e) => e.kind === "flock");
      if (flock.length) {
        const e = flock[0];
        const tau = env.t - e.born;
        add(visitors({ ...env, t: tau, period: 9 }, 6, e.seed));
      }
      for (const e of s.effects.filter((x) => x.kind === "petal")) {
        const tau = env.t - e.born;
        if (tau < 0 || tau > 4) continue;
        const r = rng(e.seed * 99);
        const x = -40 + (env.w + 80) * (tau / 4) + Math.sin(tau * 3 + e.seed * 6) * 30;
        const y = (e.y ?? env.h * 0.4) + Math.sin(tau * 2 + e.seed * 4) * 24 + tau * 20;
        out.frontWash.push({ d: smoothD(blob(x, y, env.size * 0.045, env.size * 0.022, r, 8, 0.2, tau * 3 + e.seed * 6), true), fill: [env.P.b1, env.P.b2, env.P.b3][Math.floor(e.seed * 3)], opacity: 0.95 });
      }
    }
    return out;
  },
  onSpace: (s, t, _a, _w, h) => {
    for (let i = 0; i < 9; i++) s.effects.push({ kind: "petal", born: t + i * 0.1, seed: Math.random(), y: h * (0.15 + Math.random() * 0.45) });
  },
  onEnter: (s, t) => {
    s.effects = s.effects.filter((e) => e.kind !== "flock");
    s.effects.push({ kind: "flock", born: t, seed: Math.random() });
  },
};
