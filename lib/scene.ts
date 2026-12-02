import type { Cmd } from "./fonts";

export type XY = [number, number];

export interface Shape {
  d: string;
  fill?: string;
  stroke?: string;
  /** stroke width in px */
  sw?: number;
  opacity?: number;
}

export interface Scene {
  w: number;
  h: number;
  bg: string;
  shapes: Shape[];
  /** raw SVG markup used instead of `shapes` (gardens: filtered layers) */
  markup?: string;
  /** <filter> etc. definitions the markup refers to */
  defs?: string;
  /** custom canvas painter (used for PNG / video instead of the SVG) */
  paint?: (ctx: CanvasRenderingContext2D, scale: number) => Promise<void> | void;
}

const r = (v: number) => Math.round(v * 10) / 10;

/** Turn glyph commands into SVG path data, passing every point through `map`. */
export function cmdsToD(cmds: Cmd[], map: (x: number, y: number) => XY): string {
  let s = "";
  for (const c of cmds) {
    switch (c.type) {
      case "M":
      case "L": {
        const p = map(c.x!, c.y!);
        s += `${c.type}${r(p[0])} ${r(p[1])}`;
        break;
      }
      case "Q": {
        const a = map(c.x1!, c.y1!);
        const p = map(c.x!, c.y!);
        s += `Q${r(a[0])} ${r(a[1])} ${r(p[0])} ${r(p[1])}`;
        break;
      }
      case "C": {
        const a = map(c.x1!, c.y1!);
        const b = map(c.x2!, c.y2!);
        const p = map(c.x!, c.y!);
        s += `C${r(a[0])} ${r(a[1])} ${r(b[0])} ${r(b[1])} ${r(p[0])} ${r(p[1])}`;
        break;
      }
      case "Z":
        s += "Z";
        break;
    }
  }
  return s;
}

export function ellipseD(cx: number, cy: number, rx: number, ry: number, rotDeg = 0): string {
  if (rx < 0.05 || ry < 0.05) return "";
  const t = (rotDeg * Math.PI) / 180;
  const ux = Math.cos(t) * rx;
  const uy = Math.sin(t) * rx;
  return (
    `M${r(cx - ux)} ${r(cy - uy)}` +
    `A${r(rx)} ${r(ry)} ${r(rotDeg)} 1 0 ${r(cx + ux)} ${r(cy + uy)}` +
    `A${r(rx)} ${r(ry)} ${r(rotDeg)} 1 0 ${r(cx - ux)} ${r(cy - uy)}Z`
  );
}

export function circleD(cx: number, cy: number, rad: number) {
  return ellipseD(cx, cy, rad, rad);
}

function esc(s: string) {
  return s.replace(/[<>&"]/g, "");
}

export function shapesMarkup(shapes: Shape[]): string {
  let out = "";
  for (const s of shapes) {
    if (!s.d) continue;
    if (s.opacity !== undefined && s.opacity <= 0.002) continue;
    const op = s.opacity !== undefined && s.opacity < 1 ? ` opacity="${s.opacity.toFixed(3)}"` : "";
    const fill = s.fill ? `fill="${esc(s.fill)}"` : `fill="none"`;
    const stroke = s.stroke ? ` stroke="${esc(s.stroke)}" stroke-width="${(s.sw ?? 1).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"` : "";
    out += `<path d="${s.d}" ${fill}${stroke}${op}/>`;
  }
  return out;
}

export function sceneToSVG(scene: Scene): string {
  const { w, h, bg } = scene;
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w)}" height="${Math.round(h)}" viewBox="0 0 ${Math.round(w)} ${Math.round(h)}">` +
    (scene.defs ? `<defs>${scene.defs}</defs>` : "") +
    `<rect width="100%" height="100%" fill="${esc(bg)}"/>` +
    (scene.markup ?? shapesMarkup(scene.shapes)) +
    `</svg>`
  );
}

export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene, scale = 1) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = scene.bg;
  ctx.fillRect(0, 0, scene.w, scene.h);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const s of scene.shapes) {
    if (!s.d) continue;
    if (s.opacity !== undefined && s.opacity <= 0.002) continue;
    ctx.globalAlpha = s.opacity ?? 1;
    const path = new Path2D(s.d);
    if (s.fill) {
      ctx.fillStyle = s.fill;
      ctx.fill(path);
    }
    if (s.stroke) {
      ctx.strokeStyle = s.stroke;
      ctx.lineWidth = s.sw ?? 1;
      ctx.stroke(path);
    }
  }
  ctx.globalAlpha = 1;
}

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const frac = (v: number) => v - Math.floor(v);
export const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Deterministic 0..1 hash for an integer seed. */
export function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function mixHex(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (p: number, sh: number) => (p >> sh) & 255;
  const m = (sh: number) => Math.round(ch(pa, sh) + (ch(pb, sh) - ch(pa, sh)) * t);
  return `#${((1 << 24) | (m(16) << 16) | (m(8) << 8) | m(0)).toString(16).slice(1)}`;
}

/** Collects many small circles into a few combined paths (by colour and brightness band). */
export class Dust {
  private bands = new Map<string, string[]>();
  add(x: number, y: number, r: number, fill: string, op: number) {
    if (r < 0.15 || op < 0.03) return;
    const band = Math.min(4, Math.round(op * 4));
    const key = `${fill}|${band}`;
    let arr = this.bands.get(key);
    if (!arr) this.bands.set(key, (arr = []));
    arr.push(ellipseD(x, y, r, r));
  }
  shapes(): Shape[] {
    const out: Shape[] = [];
    this.bands.forEach((ds, key) => {
      const [fill, band] = key.split("|");
      out.push({ d: ds.join(""), fill, opacity: Math.max(0.12, Number(band) / 4) });
    });
    return out;
  }
}


/** Paints a scene onto a canvas. Scenes with raw markup/filters are rasterised through the browser's SVG renderer. */
export async function paintScene(ctx: CanvasRenderingContext2D, scene: Scene, scale = 1) {
  if (scene.paint) {
    await scene.paint(ctx, scale);
    return;
  }
  if (!scene.markup && !scene.defs) {
    drawScene(ctx, scene, scale);
    return;
  }
  const svg = sceneToSVG(scene);
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.decoding = "sync";
    img.src = url;
    await img.decode();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = scene.bg;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(img, 0, 0, scene.w * scale, scene.h * scale);
  } finally {
    URL.revokeObjectURL(url);
  }
}
