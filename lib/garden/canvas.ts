import { mixHex, sceneToSVG, type Shape } from "../scene";
import type { Frame } from "./paint";

/* Fast, frame-by-frame painting of garden frames on a canvas. The look of the SVG
   filters is approximated with cheap tricks: pigment edges are drawn as darker
   strokes, granulation and paper grain come from a pre-baked noise texture. */

let grainCanvas: HTMLCanvasElement | null = null;

function grain(): HTMLCanvasElement {
  if (grainCanvas) return grainCanvas;
  const N = 256;
  const c = document.createElement("canvas");
  c.width = N;
  c.height = N;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(N, N);
  // value noise: two octaves of smoothed random grids + fine speckle
  const grid = (n: number) => Array.from({ length: n * n }, () => Math.random());
  const g1 = grid(32);
  const g2 = grid(64);
  const sample = (g: number[], n: number, x: number, y: number) => {
    const fx = (x / N) * n;
    const fy = (y / N) * n;
    const x0 = Math.floor(fx) % n;
    const y0 = Math.floor(fy) % n;
    const x1 = (x0 + 1) % n;
    const y1 = (y0 + 1) % n;
    const tx = fx - Math.floor(fx);
    const ty = fy - Math.floor(fy);
    const a = g[y0 * n + x0] * (1 - tx) + g[y0 * n + x1] * tx;
    const b = g[y1 * n + x0] * (1 - tx) + g[y1 * n + x1] * tx;
    return a * (1 - ty) + b * ty;
  };
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const v = sample(g1, 32, x, y) * 0.15 + sample(g2, 64, x, y) * 0.2 + Math.random() * 0.65;
      const i = (y * N + x) * 4;
      img.data[i] = 90;
      img.data[i + 1] = 78;
      img.data[i + 2] = 62;
      img.data[i + 3] = Math.max(0, Math.min(255, (v - 0.42) * 1.4 * 255));
    }
  }
  ctx.putImageData(img, 0, 0);
  grainCanvas = c;
  return c;
}

const pathCache = new Map<string, Path2D>();
function path(d: string): Path2D {
  let p = pathCache.get(d);
  if (!p) {
    p = new Path2D(d);
    if (pathCache.size > 4000) pathCache.clear();
    pathCache.set(d, p);
  }
  return p;
}

function drawShapes(ctx: CanvasRenderingContext2D, shapes: Shape[], edges: boolean) {
  for (const s of shapes) {
    if (!s.d) continue;
    const op = s.opacity ?? 1;
    if (op <= 0.003) continue;
    const p = path(s.d);
    ctx.globalAlpha = op;
    if (s.fill) {
      ctx.fillStyle = s.fill;
      ctx.fill(p);
      if (edges && op > 0.4) {
        ctx.globalAlpha = op * 0.45;
        ctx.strokeStyle = mixHex(s.fill, "#1A1410", 0.32);
        ctx.lineWidth = 1.3;
        ctx.stroke(p);
      }
    }
    if (s.stroke) {
      ctx.strokeStyle = s.stroke;
      ctx.lineWidth = s.sw ?? 1;
      ctx.stroke(p);
    }
  }
  ctx.globalAlpha = 1;
}

let layer: HTMLCanvasElement | null = null;
function layerCanvas(w: number, h: number) {
  if (!layer) layer = document.createElement("canvas");
  if (layer.width !== w || layer.height !== h) {
    layer.width = w;
    layer.height = h;
  }
  return layer;
}

export interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Watercolour pass: paint the shapes on their own layer, granulate, then lay it down slightly transparent. */
function washLayer(ctx: CanvasRenderingContext2D, shapes: Shape[], scale: number, transparency: number, R: Region) {
  if (!shapes.length) return;
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const L = layerCanvas(W, H);
  const lc = L.getContext("2d")!;
  lc.setTransform(1, 0, 0, 1, 0, 0);
  lc.clearRect(R.x, R.y, R.w, R.h);
  lc.setTransform(scale, 0, 0, scale, 0, 0);
  lc.lineJoin = "round";
  lc.lineCap = "round";
  drawShapes(lc, shapes, true);
  // granulation: knock out a little pigment where the paper texture is high
  lc.setTransform(1, 0, 0, 1, 0, 0);
  lc.globalCompositeOperation = "destination-out";
  lc.globalAlpha = 0.22;
  lc.fillStyle = pattern(lc);
  lc.fillRect(R.x, R.y, R.w, R.h);
  lc.globalCompositeOperation = "source-over";
  lc.globalAlpha = 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = transparency;
  ctx.drawImage(L, R.x, R.y, R.w, R.h, R.x, R.y, R.w, R.h);
  ctx.globalAlpha = 1;
}

const patterns = new WeakMap<CanvasRenderingContext2D, CanvasPattern>();
function pattern(ctx: CanvasRenderingContext2D) {
  let p = patterns.get(ctx);
  if (!p) {
    p = ctx.createPattern(grain(), "repeat")!;
    patterns.set(ctx, p);
  }
  return p;
}

/** Backdrop + paper grain baked together once. */
const baked = new WeakMap<object, { key: string; c: HTMLCanvasElement }>();
function bakedSky(src: CanvasImageSource | null, shapes: Shape[] | undefined, w: number, h: number, scale: number, paper: string, dark: boolean) {
  const owner = (src as object) ?? (shapes as object) ?? baked;
  const key = `${w}x${h}@${scale}|${paper}|${dark}`;
  const hit = baked.get(owner);
  if (hit && hit.key === key) return hit.c;
  const c = document.createElement("canvas");
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, c.width, c.height);
  if (src) ctx.drawImage(src, 0, 0, c.width, c.height);
  else if (shapes) {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawShapes(ctx, shapes, false);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  ctx.globalCompositeOperation = dark ? "soft-light" : "multiply";
  ctx.globalAlpha = dark ? 0.3 : 0.16;
  ctx.fillStyle = pattern(ctx);
  ctx.fillRect(0, 0, c.width, c.height);
  baked.set(owner, { key, c });
  return c;
}

export interface PaintOptions {
  w: number;
  h: number;
  scale: number;
  paper: string;
  sky?: CanvasImageSource | null;
  skyShapes?: Shape[];
  dark?: boolean;
  /** area (css px) where plants can be; texture passes are limited to it */
  region?: Region | null;
}

export function paintFrame(ctx: CanvasRenderingContext2D, f: Frame, o: PaintOptions) {
  const { scale } = o;
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const R: Region = o.region
    ? {
        x: Math.max(0, Math.floor(o.region.x * scale)),
        y: Math.max(0, Math.floor(o.region.y * scale)),
        w: Math.min(W, Math.ceil((o.region.x + o.region.w) * scale)) - Math.max(0, Math.floor(o.region.x * scale)),
        h: Math.min(H, Math.ceil((o.region.y + o.region.h) * scale)) - Math.max(0, Math.floor(o.region.y * scale)),
      }
    : { x: 0, y: 0, w: W, h: H };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.drawImage(bakedSky(o.sky ?? null, o.sky ? undefined : o.skyShapes, o.w, o.h, scale, o.paper, !!o.dark), 0, 0);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (R.w > 0 && R.h > 0) washLayer(ctx, f.backWash, scale, 0.93, R);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawShapes(ctx, f.backInk, false);
  drawShapes(ctx, f.text, false);
  if (R.w > 0 && R.h > 0) washLayer(ctx, f.frontWash, scale, 0.95, R);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawShapes(ctx, f.frontInk, false);
  if (f.glow.length) {
    ctx.globalCompositeOperation = o.dark ? "lighter" : "source-over";
    drawShapes(ctx, f.glow, false);
    ctx.globalCompositeOperation = "source-over";
  }
}

/* ---------- The painted backdrop: rendered once through the SVG watercolour filter ---------- */

const skyCache = new Map<string, Promise<HTMLImageElement>>();

export function rasterSky(key: string, markup: string, defs: string, w: number, h: number, paper: string): Promise<HTMLImageElement> {
  const hit = skyCache.get(key);
  if (hit) return hit;
  const svg = sceneToSVG({ w, h, bg: paper, shapes: [], markup, defs });
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  const p = new Promise<HTMLImageElement>((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = url;
  });
  if (skyCache.size > 24) skyCache.clear();
  skyCache.set(key, p);
  return p;
}
