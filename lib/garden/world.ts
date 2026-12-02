import type { Glyph, LoadedFont } from "../fonts";
import { clamp, cmdsToD, frac, type Shape, type XY } from "../scene";
import { emptyFrame, type Frame, type Parts } from "./paint";
import { alongPath, weave, type Anchor, type Kit, type Life } from "./weave";

export interface GPalette {
  id: string;
  name: string;
  /** painted backdrop or plain paper */
  scene: boolean;
  dark: boolean;
  paper: string;
  text: string;
  stem: string;
  leaf: string;
  leaf2: string;
  vein: string;
  withered: string;
  b1: string;
  b2: string;
  b3: string;
  shade: string;
  detail: string;
  center: string;
  line: string;
  accent: string;
  sky: string;
  sky2: string;
  ground: string;
  ground2: string;
  glow: string;
}

export type Motion = "breathe" | "grow" | "gust" | "bloom" | "signature";

export interface GLetter {
  ch: string;
  glyph: Glyph;
  x: number;
  tx: number;
  seed: number;
  born: number;
  dying?: number;
  /** drawn stroke (Canvas mode) */
  path?: XY[];
}

export interface GEffect {
  kind: string;
  born: number;
  seed: number;
  x?: number;
  y?: number;
}

export interface GState {
  letters: GLetter[];
  effects: GEffect[];
  breezeAt: number;
  season: number;
  style: number;
  page: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  extra: Record<string, any>;
}

export function freshState(): GState {
  return { letters: [], effects: [], breezeAt: -100, season: 0, style: 0, page: 1, extra: {} };
}

export interface Env {
  t: number;
  w: number;
  h: number;
  P: GPalette;
  state: GState;
  /** poster / export: deterministic, no key-press effects */
  still: boolean;
  motion: Motion;
  /** loop length in seconds; ambient motion repeats exactly within it */
  period: number;
  energy: number;
  osc: (k: number, ph?: number) => number;
  text: (s: string, x: number, y: number, size: number, color: string, opacity?: number, align?: "left" | "center" | "right") => Shape;
  size: number;
  baseline: number;
}

export interface GardenWorld {
  id: string;
  name: string;
  fontId: string;
  seedWord: string;
  palettes: GPalette[];
  signature: { name: string; note: string };
  hints: string[];
  canvasHints: string[];
  layout: { y: number; maxH: number; maxW: number };
  /** watercolour strength for this world */
  wet?: number;
  /** plants or creatures can be anywhere: skip the region optimisation */
  fullFrame?: boolean;
  growFor?: number;
  backdrop: (w: number, h: number, P: GPalette, s: GState) => Shape[];
  backdropKey?: (s: GState) => string;
  kit: (P: GPalette, s: GState) => Kit;
  /** custom growth around a letter; default weaves vines through it */
  letter?: (a: Anchor, life: Life, env: Env, kit: Kit, l: GLetter) => { back: Parts; front: Parts };
  /** creatures, light, falling things, persistent extras */
  extras?: (env: Env, anchors: Anchor[]) => Partial<Frame>;
  onSpace?: (s: GState, t: number, anchors: Anchor[], w: number, h: number) => void;
  onEnter?: (s: GState, t: number, anchors: Anchor[], w: number, h: number) => void;
  onBackspace?: (s: GState, t: number) => boolean;
  /** palette override per state (season, style) */
  paletteFor?: (P: GPalette, s: GState) => GPalette;
}

export const MOTIONS = (w: GardenWorld): { id: Motion; name: string; note: string }[] => [
  { id: "breathe", name: "Lullaby", note: "A slow, steady sway" },
  { id: "grow", name: "Rise & rest", note: "Grows in, then folds back to sleep" },
  { id: "gust", name: "Zephyr", note: "A soft west wind passes through" },
  { id: "bloom", name: "Daybreak", note: "Petals open with the light" },
  { id: "signature", name: w.signature.name, note: w.signature.note },
];

/** How alive a letter's plants are at this moment, given the motion. */
export function lifeOf(l: GLetter, a: Anchor, env: Env, growFor = 2): Life {
  const { t, still, motion, period } = env;
  let g = 1;
  let w = 0;
  if (still) {
    if (motion === "grow") {
      // staggered loop: grow, hold, wither
      const p = frac(t / period - a.i * 0.035);
      g = clamp(p / 0.38, 0, 1);
      w = clamp((p - 0.72) / 0.24, 0, 1);
      g = g * g * (3 - 2 * g);
    }
  } else {
    g = clamp((t - l.born) / growFor, 0, 1);
    if (l.dying !== undefined) w = clamp((t - l.dying) / 1.1, 0, 1);
    if (motion === "grow" && l.dying === undefined) {
      const p = frac((t - l.born) / (period * 1.6));
      if (t - l.born > growFor) w = clamp((p - 0.7) / 0.2, 0, 1) * clamp(1 - (p - 0.92) / 0.08, 0, 1);
    }
  }
  const xr = env.w ? a.ax / env.w : 0.5;
  let sway = env.osc(1, a.seed * 6.28) * a.S * 0.05 + env.osc(2, a.seed * 3.1) * a.S * 0.02;
  if (motion === "gust") {
    const ph = frac(t / period) * 1.8 - 0.4;
    sway += Math.exp(-((ph - xr) ** 2) / 0.012) * a.S * 0.45;
  }
  if (!still) {
    const b = Math.max(0, 1 - (t - env.state.breezeAt) / 3);
    sway += b * b * Math.sin(t * 5 + a.seed * 8) * a.S * 0.35;
  }
  sway *= env.energy;
  let open = 1;
  if (motion === "bloom") open = 0.25 + 0.75 * (0.5 + 0.5 * env.osc(1, -xr * 4));
  return { g, w, sway, open };
}

export interface Placed {
  l: GLetter;
  a: Anchor;
}

/** Builds one complete frame for a world. */
export function buildFrame(world: GardenWorld, env: Env, placed: Placed[], font: LoadedFont | null, layout: { origin: number; size: number; baseline: number }, lush: number): Frame {
  const f = emptyFrame();
  const kit = world.kit(env.P, env.state);
  for (const { l, a } of placed) {
    const life = lifeOf(l, a, env, world.growFor ?? 2);
    if (l.path) {
      const p = alongPath(l.path, a.S, kit, life, a.seed);
      f.frontWash.push(...p.wash);
      f.frontInk.push(...p.ink);
      continue;
    }
    if (l.ch === " ") continue;
    for (let k = 0; k < lush; k++) {
      const a2 = k === 0 ? a : { ...a, seed: frac(a.seed + k * 0.618) };
      const life2 = k === 0 ? life : { ...life, g: clamp(life.g * 1.15 - 0.15 * k, 0, 1) };
      const res = world.letter ? world.letter(a2, life2, env, kit, l) : weave(a2, kit, life2);
      f.backWash.push(...res.back.wash);
      f.backInk.push(...res.back.ink);
      f.frontWash.push(...res.front.wash);
      f.frontInk.push(...res.front.ink);
    }
    // the letter itself
    if (font && !l.glyph.empty) {
      const op = env.still ? 1 : clamp((env.t - l.born) / 0.3, 0, 1) * (1 - (l.dying !== undefined ? clamp((env.t - l.dying) / 1, 0, 1) : 0));
      f.text.push({ d: cmdsToD(l.glyph.cmds, (x, y) => [layout.origin + (l.x + x) * layout.size, layout.baseline + y * layout.size]), fill: env.P.text, opacity: op });
    }
  }
  const ex = world.extras?.(env, placed.map((p) => p.a));
  if (ex) {
    (Object.keys(ex) as (keyof Frame)[]).forEach((k) => f[k].push(...(ex[k] ?? [])));
  }
  return f;
}
