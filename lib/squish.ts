import { fitLine, getGlyph, layoutLine, type Glyph, type LoadedFont } from "./fonts";
import type { Palette } from "./palettes";
import { circleD, clamp, cmdsToD, ellipseD, hash, mixHex, mod, type Shape, type XY } from "./scene";

export interface Material {
  id: string;
  name: string;
  note: string;
  k: number;
  c: number;
  plastic: number;
  gamma: number;
  omega: number;
}

export const MATERIALS: Material[] = [
  { id: "jelly", name: "Jelly", note: "Wobbles, then springs right back", k: 140, c: 5, plastic: 0, gamma: 3.2, omega: 15 },
  { id: "rubber", name: "Rubber", note: "Tight and snappy", k: 420, c: 16, plastic: 0, gamma: 7, omega: 26 },
  { id: "taffy", name: "Taffy", note: "Stretches long, returns slowly", k: 30, c: 7, plastic: 0.15, gamma: 1.8, omega: 5 },
  { id: "clay", name: "Clay", note: "Keeps the shape you leave it in", k: 220, c: 34, plastic: 0.9, gamma: 9, omega: 3 },
];

export const getMaterial = (id: string) => MATERIALS.find((m) => m.id === id) ?? MATERIALS[0];

interface Dent {
  ox: number;
  oy: number;
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  rx: number;
  ry: number;
  r: number;
  active: boolean;
  at: number;
}

interface SoftLetter {
  glyph: Glyph;
  char: string;
  x: number;
  tx: number;
  oy: number;
  vy: number;
  s: number;
  vs: number;
  dents: Dent[];
  heat: number;
  jumpAt?: number;
  dying?: number;
  lastPoke: number;
  /** drawn shapes sit at a fixed spot instead of on the text line */
  fixed?: { ax: number; base: number; size: number };
}

/** Point displacement from a set of dents (local px, anchor at glyph centre on the baseline). */
function deform(px: number, py: number, dents: { ox: number; oy: number; dx: number; dy: number; r: number }[]): XY {
  let x = px;
  let y = py;
  for (const d of dents) {
    const ex = px - d.ox;
    const ey = py - d.oy;
    const f = Math.exp(-(ex * ex + ey * ey) / (d.r * d.r));
    x += f * d.dx;
    y += f * d.dy;
  }
  return [x, y];
}

function letterPath(
  g: Glyph,
  size: number,
  ax: number,
  baseline: number,
  dents: { ox: number; oy: number; dx: number; dy: number; r: number }[],
  sx: number,
  sy: number,
  oy: number
) {
  const cxL = (g.x1 + g.x2) / 2;
  return cmdsToD(g.cmds, (gx, gy) => {
    const [x, y] = deform((gx - cxL) * size, gy * size, dents);
    return [ax + x * sx, baseline + oy + y * sy];
  });
}

/** Interactive soft-body simulation for Play mode. */
export class SquishSim {
  letters: SoftLetter[] = [];
  font: LoadedFont;
  material: Material = MATERIALS[0];
  size = 100;
  targetSize = 100;
  originX = 0;
  targetOrigin = 0;
  baseline = 0;
  w = 1;
  h = 1;
  insetLeft = 0;
  insetRight = 0;
  grab: { letter: SoftLetter; dent: Dent; start: XY; last: XY; lastT: number; vel: XY } | null = null;
  pointer: XY | null = null;
  pointerVel: XY = [0, 0];
  private lastPointerT = 0;

  constructor(font: LoadedFont) {
    this.font = font;
  }

  get text() {
    return this.typed().map((l) => l.char).join("");
  }

  private typed() {
    return this.letters.filter((l) => l.dying === undefined && !l.fixed);
  }

  private sz(l: SoftLetter) {
    return l.fixed ? l.fixed.size : this.size;
  }

  private base(l: SoftLetter) {
    return l.fixed ? l.fixed.base : this.baseline;
  }

  /** Where the typing caret goes. */
  caret() {
    const lv = this.typed();
    const tail = lv[lv.length - 1];
    const x = tail ? this.originX + (tail.x + tail.glyph.advance) * this.size + this.size * 0.05 : this.w / 2;
    return { x, top: this.baseline - this.font.capHeight * this.size * 1.12, bottom: this.baseline + this.size * 0.14, width: Math.max(2, this.size * 0.02) };
  }

  /** Adds a drawn shape (glyph units = px / unit) that stays where it was drawn. */
  addShape(glyph: Glyph, unit: number, now: number) {
    const l: SoftLetter = {
      glyph,
      char: "",
      x: 0,
      tx: 0,
      oy: 0,
      vy: 0,
      s: 0,
      vs: -2.5,
      dents: [],
      heat: 0.6,
      lastPoke: now,
      fixed: { ax: ((glyph.x1 + glyph.x2) / 2) * unit, base: 0, size: unit },
    };
    this.letters.push(l);
    if (this.letters.length > 60) this.letters.shift();
  }

  removeLastShape(now: number) {
    const shapes = this.letters.filter((l) => l.fixed && l.dying === undefined);
    const last = shapes[shapes.length - 1];
    if (last) last.dying = now;
  }

  setFont(font: LoadedFont) {
    this.font = font;
    this.letters.forEach((l) => {
      l.glyph = getGlyph(font, l.char);
      l.dents = [];
    });
    this.relayout(true);
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.relayout(this.letters.length === 0);
  }

  relayout(snap = false) {
    const live = this.typed();
    const lay = layoutLine(this.font, live.map((l) => l.char).join("") || "a");
    const fit = fitLine(this.font, lay.width, this.w - this.insetLeft - this.insetRight, this.h, { maxH: 0.36, maxW: 0.84, lift: 0.42 });
    fit.originX += this.insetLeft;
    this.targetSize = fit.size;
    this.targetOrigin = fit.originX;
    this.baseline = fit.baseline;
    live.forEach((l, i) => {
      l.tx = lay.xs[i];
      if (snap) l.x = l.tx;
    });
    if (snap) {
      this.size = fit.size;
      this.originX = fit.originX;
    }
  }

  add(ch: string, now: number) {
    if (this.text.length >= 24) return;
    const g = getGlyph(this.font, ch);
    const lay = layoutLine(this.font, this.text + ch);
    const l: SoftLetter = {
      glyph: g,
      char: ch,
      x: lay.xs[lay.xs.length - 1],
      tx: 0,
      oy: -this.h * (0.55 + Math.random() * 0.15),
      vy: 0,
      s: 0,
      vs: 0,
      dents: [],
      heat: 0,
      lastPoke: 0,
    };
    // insert before any dying letters so order stays right
    this.letters.push(l);
    this.relayout(this.typed().length === 1);
    if (ch === " ") this.jump(now);
  }

  backspace(now: number) {
    const live = this.typed();
    const last = live[live.length - 1];
    if (!last) return;
    last.dying = now;
    if (this.grab?.letter === last) this.grab = null;
    this.relayout();
  }

  clear(now: number) {
    this.letters.forEach((l, i) => {
      if (l.dying === undefined) l.dying = now + i * 0.035;
    });
    this.grab = null;
  }

  jump(now: number) {
    this.letters.forEach((l, i) => {
      if (l.dying === undefined) l.jumpAt = now + i * 0.035;
    });
  }

  reshape() {
    this.letters.forEach((l) => l.dents.forEach((d) => ((d.rx = 0), (d.ry = 0))));
  }

  private world(l: SoftLetter) {
    const g = l.glyph;
    const cxL = (g.x1 + g.x2) / 2;
    if (l.fixed) return { ax: l.fixed.ax, cxL };
    return { ax: this.originX + (l.x + cxL) * this.size, cxL };
  }

  private hit(p: XY): SoftLetter | null {
    let best: SoftLetter | null = null;
    let bestD = Infinity;
    for (const l of this.letters) {
      if (l.dying !== undefined || l.glyph.empty) continue;
      const g = l.glyph;
      const S = this.sz(l);
      const pad = Math.max(8, this.size * 0.08);
      const { ax, cxL } = this.world(l);
      const x1 = ax + (g.x1 - cxL) * S - pad;
      const x2 = ax + (g.x2 - cxL) * S + pad;
      const y1 = this.base(l) + l.oy + g.y1 * S - pad;
      const y2 = this.base(l) + l.oy + g.y2 * S + pad;
      if (p[0] < x1 || p[0] > x2 || p[1] < y1 || p[1] > y2) continue;
      const d = Math.abs(p[0] - (x1 + x2) / 2);
      if (d < bestD) {
        bestD = d;
        best = l;
      }
    }
    return best;
  }

  private local(l: SoftLetter, p: XY): XY {
    const { ax } = this.world(l);
    return [p[0] - ax, p[1] - this.base(l) - l.oy];
  }

  pointerDown(p: XY, now: number) {
    const l = this.hit(p);
    if (!l) return false;
    const [ox, oy] = this.local(l, p);
    const dent: Dent = { ox, oy, dx: 0, dy: 0, vx: 0, vy: 0, rx: 0, ry: 0, r: (l.fixed ? Math.max(30, Math.min(this.size, (l.glyph.x2 - l.glyph.x1) * l.fixed.size * 0.5)) : this.size) * 0.42, active: true, at: now };
    l.dents.push(dent);
    if (l.dents.length > 14) l.dents.splice(0, l.dents.length - 14);
    this.grab = { letter: l, dent, start: p, last: p, lastT: now, vel: [0, 0] };
    return true;
  }

  pointerMove(p: XY, now: number) {
    const prev = this.pointer;
    const dt = Math.max(0.001, now - this.lastPointerT);
    if (prev) this.pointerVel = [(p[0] - prev[0]) / dt, (p[1] - prev[1]) / dt];
    this.pointer = p;
    this.lastPointerT = now;

    if (this.grab) {
      const g = this.grab;
      const gdt = Math.max(0.001, now - g.lastT);
      g.vel = [(p[0] - g.last[0]) / gdt, (p[1] - g.last[1]) / gdt];
      g.last = p;
      g.lastT = now;
      g.dent.dx = p[0] - g.start[0];
      g.dent.dy = p[1] - g.start[1];
      g.letter.heat = 1;
      return;
    }

    // Brushing through a letter gives it a nudge.
    const speed = Math.hypot(this.pointerVel[0], this.pointerVel[1]);
    if (speed < 250) return;
    const l = this.hit(p);
    if (!l || now - l.lastPoke < 0.05) return;
    l.lastPoke = now;
    const [ox, oy] = this.local(l, p);
    const cap = this.size * 9;
    const vx = clamp(this.pointerVel[0] * 0.35, -cap, cap);
    const vy = clamp(this.pointerVel[1] * 0.35, -cap, cap);
    const near = l.dents.find((d) => !d.active && Math.hypot(d.ox - ox, d.oy - oy) < d.r * 0.6);
    if (near) {
      near.vx += vx;
      near.vy += vy;
    } else {
      l.dents.push({ ox, oy, dx: 0, dy: 0, vx, vy, rx: 0, ry: 0, r: this.size * 0.36, active: false, at: now });
      if (l.dents.length > 14) l.dents.shift();
    }
    l.heat = Math.max(l.heat, 0.45);
  }

  pointerUp() {
    if (!this.grab) return;
    const { dent, vel } = this.grab;
    dent.active = false;
    dent.vx = clamp(vel[0] * 0.2, -4000, 4000);
    dent.vy = clamp(vel[1] * 0.2, -4000, 4000);
    dent.rx = dent.dx * this.material.plastic;
    dent.ry = dent.dy * this.material.plastic;
    this.grab = null;
  }

  pointerLeave() {
    this.pointer = null;
  }

  step(dt: number, now: number) {
    dt = Math.min(dt, 1 / 20);
    const m = this.material;
    const ease = 1 - Math.exp(-dt * 10);
    const S0 = this.size;
    this.size += (this.targetSize - this.size) * ease;
    this.originX += (this.targetOrigin - this.originX) * ease;
    const grav = this.size * 30;
    const gravFixed = 110 * 30;
    const steps = Math.ceil(dt / (1 / 240));
    const h = dt / steps;

    for (const l of this.letters) {
      l.x += (l.tx - l.x) * ease;
      if (l.jumpAt !== undefined && now >= l.jumpAt) {
        l.vy = -(l.fixed ? 110 : S0) * 7.5;
        l.vs += 2.2;
        l.jumpAt = undefined;
      }
      for (let i = 0; i < steps; i++) {
        // body fall + bounce
        if (l.oy < 0 || l.vy < 0) {
          l.vy += (l.fixed ? gravFixed : grav) * h;
          l.oy += l.vy * h;
          if (l.oy >= 0 && l.vy > 0) {
            l.vs -= l.vy * 0.0016;
            l.vy = l.vy > (l.fixed ? 110 : S0) * 4 ? -l.vy * 0.28 : 0;
            l.oy = 0;
          }
        }
        // squash spring
        const ks = m.k * 2.4 + 120;
        const cs = Math.max(8, m.c * 1.1);
        l.vs += (-ks * l.s - cs * l.vs) * h;
        l.s += l.vs * h;
        // dents
        for (const d of l.dents) {
          if (d.active) continue;
          d.vx += (-m.k * (d.dx - d.rx) - m.c * d.vx) * h;
          d.vy += (-m.k * (d.dy - d.ry) - m.c * d.vy) * h;
          d.dx += d.vx * h;
          d.dy += d.vy * h;
        }
      }
      l.s = clamp(l.s, -0.6, 0.8);
      l.dents = l.dents.filter(
        (d) =>
          d.active ||
          Math.abs(d.rx) + Math.abs(d.ry) > 0.5 ||
          Math.abs(d.dx) + Math.abs(d.dy) > 0.4 ||
          Math.abs(d.vx) + Math.abs(d.vy) > 4
      );
      if (this.grab?.letter !== l) l.heat = Math.max(0, l.heat - dt * 1.6);
    }
    this.letters = this.letters.filter((l) => l.dying === undefined || now - l.dying < 0.32);
  }

  shapes(p: Palette, now: number): Shape[] {
    const out: Shape[] = [];
    for (const l of this.letters) {
      if (l.glyph.empty) continue;
      const { ax } = this.world(l);
      let sy = 1 + l.s;
      let sx = 1 - l.s * 0.5;
      if (l.dying !== undefined) {
        const k = clamp((now - l.dying) / 0.3, 0, 1);
        sy *= 1 - k * k * 0.97;
        sx *= 1 + 0.7 * k;
      }
      const fill = l.heat > 0.01 ? mixHex(p.ink, p.accent, l.heat * 0.9) : p.ink;
      out.push({ d: letterPath(l.glyph, this.sz(l), ax, this.base(l), l.dents, sx, sy, l.oy), fill });
    }
    if (this.grab) {
      const [x, y] = this.grab.last;
      out.push({ d: circleD(x, y, this.size * 0.045), fill: p.accent2 === p.ink ? p.accent : p.accent2 });
    }
    return out;
  }
}

/* ------------------------------------------------------------------ */
/* Poster loops: deterministic, so they export and loop seamlessly.     */

export type SquishPreset = "bounce" | "pull" | "poke" | "drop" | "breathe";

export const SQUISH_PRESETS: { id: SquishPreset; name: string; note: string }[] = [
  { id: "bounce", name: "Bounce", note: "A ball hops letter to letter" },
  { id: "pull", name: "Pull", note: "Each letter gets stretched up" },
  { id: "poke", name: "Poke", note: "Prodded from the sides" },
  { id: "drop", name: "Drop", note: "Fall in, then flatten out" },
  { id: "breathe", name: "Hush", note: "A slow, soft inhale" },
];

export interface SquishPosterSpec {
  text: string;
  w: number;
  h: number;
  palette: Palette;
  font: LoadedFont;
  material: Material;
  preset: SquishPreset;
  loop: number;
  intensity: number;
}

const impulse = (tau: number, m: Material) => (tau < 0 ? 0 : Math.exp(-m.gamma * tau) * Math.sin(m.omega * tau));
const release = (tau: number, m: Material) => (tau < 0 ? 1 : Math.exp(-m.gamma * tau) * Math.cos(m.omega * tau));
const inOut = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

export function squishPosterShapes(s: SquishPosterSpec, t: number): Shape[] {
  const { font, material: m, palette: p, loop: L, intensity: amp } = s;
  const lay = layoutLine(font, s.text || " ");
  const fit = fitLine(font, lay.width, s.w, s.h, { maxH: 0.34, maxW: 0.8, lift: 0.42 });
  const { size, originX, baseline } = fit;
  const idx = lay.glyphs.map((g, i) => i).filter((i) => !lay.glyphs[i].empty);
  const n = Math.max(1, idx.length);
  const R = size * 0.42;
  const out: Shape[] = [];
  const tops: XY[] = [];

  const info = idx.map((i) => {
    const g = lay.glyphs[i];
    const cxL = (g.x1 + g.x2) / 2;
    return { g, ax: originX + (lay.xs[i] + cxL) * size, top: g.y1 * size, mid: ((g.y1 + g.y2) / 2) * size, half: ((g.x2 - g.x1) / 2) * size };
  });
  info.forEach((li) => tops.push([li.ax, baseline + li.top]));

  info.forEach((li, j) => {
    const dents: { ox: number; oy: number; dx: number; dy: number; r: number }[] = [];
    let sx = 1;
    let sy = 1;
    let oy = 0;
    let s0 = 0;
    let hidden = false;
    const seed = hash(j + 11);

    switch (s.preset) {
      case "bounce": {
        const T = (j / n) * L;
        const tau = mod(t - T, L);
        const imp = impulse(tau, m);
        dents.push({ ox: 0, oy: li.top, dx: 0, dy: size * 0.42 * amp * imp, r: R });
        s0 = -0.16 * amp * imp;
        break;
      }
      case "pull": {
        const tp = Math.min(0.5, (L / n) * 0.9);
        const S = (j / n) * L * 0.85;
        const tau = mod(t - S, L);
        const A = size * 0.62 * amp;
        const dy = tau < tp ? -A * inOut(tau / tp) : -A * release(tau - tp, m);
        dents.push({ ox: 0, oy: li.top, dx: 0, dy, r: R * 1.05 });
        if (tau < tp) {
          const [ddx, ddy] = deform(0, li.top, dents);
          out.push({ d: "", fill: "" });
          tops[j] = [li.ax + ddx, baseline + ddy];
        }
        s0 = tau < tp ? 0.06 * inOut(tau / tp) * amp : 0.06 * amp * release(tau - tp, m);
        break;
      }
      case "poke": {
        for (let k = 0; k < 2; k++) {
          const T = ((seed + k * 0.5) % 1) * L;
          const tau = mod(t - T, L);
          const side = (k + (seed > 0.5 ? 1 : 0)) % 2 === 0 ? -1 : 1;
          const height = li.top * (0.3 + 0.4 * hash(j * 7 + k));
          dents.push({ ox: side * li.half, oy: height, dx: -side * size * 0.34 * amp * impulse(tau, m), dy: 0, r: R * 0.9 });
        }
        break;
      }
      case "drop": {
        const F = (j / n) * L * 0.32;
        const tf = Math.min(0.38, L * 0.12);
        const tau = t - F;
        if (tau < 0) hidden = true;
        else if (tau < tf) oy = -s.h * 0.75 * (1 - (tau / tf) ** 2);
        else s0 = -0.32 * amp * impulse(tau - tf, m);
        const D = L * 0.8 + j * L * 0.012;
        const k = clamp((t - D) / (L * 0.1), 0, 1);
        if (k >= 1) hidden = true;
        sy *= 1 - k * k * 0.97;
        sx *= 1 + 0.6 * k;
        break;
      }
      case "breathe": {
        const ph = (2 * Math.PI * 2 * t) / L - j * 0.55;
        const v = Math.sin(ph);
        dents.push({ ox: -li.half, oy: li.mid, dx: -size * 0.05 * amp * v, dy: 0, r: R });
        dents.push({ ox: li.half, oy: li.mid, dx: size * 0.05 * amp * v, dy: 0, r: R });
        dents.push({ ox: 0, oy: li.top, dx: 0, dy: -size * 0.04 * amp * v, r: R });
        s0 = 0.025 * amp * Math.sin(ph - 0.6);
        break;
      }
    }
    if (hidden) return;
    sy *= 1 + s0;
    sx *= 1 - s0 * 0.5;
    out.push({ d: letterPath(li.g, size, li.ax, baseline, dents, sx, sy, oy), fill: p.ink });
  });

  const dot = p.accent;
  if (s.preset === "bounce" && info.length) {
    const hop = L / n;
    const j = Math.floor(mod(t, L) / hop) % n;
    const u = (mod(t, L) - j * hop) / hop;
    const from = tops[(j - 1 + n) % n];
    const to = tops[j];
    const wrap = j === 0 && n > 1;
    const rb = size * 0.08;
    const peak = size * (wrap ? 1.35 : 0.75);
    const x = from[0] + (to[0] - from[0]) * u;
    const y = from[1] + (to[1] - from[1]) * u - peak * 4 * u * (1 - u) - rb;
    const near = Math.min(u, 1 - u);
    const sq = near < 0.08 ? (0.08 - near) / 0.08 : 0;
    out.push({ d: ellipseD(x, y + rb * sq * 0.3, rb * (1 + 0.35 * sq), rb * (1 - 0.3 * sq)), fill: dot });
  }
  if (s.preset === "pull") {
    // pinch marker while a letter is being pulled
    const tp = Math.min(0.5, (L / n) * 0.9);
    info.forEach((_, j) => {
      const tau = mod(t - (j / n) * L * 0.85, L);
      if (tau < tp) out.push({ d: circleD(tops[j][0], tops[j][1] - size * 0.02, size * 0.045), fill: dot });
    });
  }
  return out.filter((o) => o.d);
}
