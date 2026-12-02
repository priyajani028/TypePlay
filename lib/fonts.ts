import { parse as parseFont } from "opentype.js";

/** A path command from opentype.js, in em units (size 1), y pointing down, baseline at 0. */
export type Cmd = {
  type: string;
  x?: number;
  y?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
};

export interface Glyph {
  char: string;
  cmds: Cmd[];
  advance: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  empty: boolean;
}

export interface LoadedFont {
  id: string;
  name: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  font: any;
  upm: number;
  xHeight: number;
  capHeight: number;
  cache: Map<string, Glyph>;
}

export interface FontEntry {
  id: string;
  name: string;
  url?: string;
}

export const BUILTIN_FONTS: FontEntry[] = [
  { id: "fraunces", name: "Fraunces Black", url: "/fonts/fraunces-900.woff" },
  { id: "bricolage", name: "Bricolage", url: "/fonts/bricolage-800.woff" },
  { id: "instrument", name: "Instrument Serif", url: "/fonts/instrument-serif-400.woff" },
  { id: "caveat", name: "Caveat", url: "/fonts/caveat-600.woff" },
  { id: "syne", name: "Syne ExtraBold", url: "/fonts/syne-800.woff" },
  { id: "young", name: "Young Serif", url: "/fonts/young-serif-400.woff" },
  { id: "unbounded", name: "Unbounded", url: "/fonts/unbounded-700.woff" },
  { id: "pinyon", name: "Pinyon Script", url: "/fonts/pinyon-script-400.woff" },
];

const loaded = new Map<string, Promise<LoadedFont>>();
let customFonts: FontEntry[] = [];
const listeners = new Set<() => void>();

export function subscribeFonts(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

let snapshot: FontEntry[] = BUILTIN_FONTS;
export function getFontList(): FontEntry[] {
  return snapshot;
}
export function getServerFontList(): FontEntry[] {
  return BUILTIN_FONTS;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function wrap(id: string, name: string, font: any): LoadedFont {
  const upm = font.unitsPerEm || 1000;
  const os2 = font.tables?.os2 ?? {};
  return {
    id,
    name,
    font,
    upm,
    xHeight: (os2.sxHeight || upm * 0.5) / upm,
    capHeight: (os2.sCapHeight || upm * 0.7) / upm,
    cache: new Map(),
  };
}

/** Registers the font with the browser too, so menus can preview it. */
function registerFace(id: string, src: string | ArrayBuffer) {
  if (typeof FontFace === "undefined") return;
  try {
    const face = new FontFace(`tp-${id}`, typeof src === "string" ? `url(${src})` : src);
    face.load().then((f) => document.fonts.add(f)).catch(() => {});
  } catch {}
}

export const faceFamily = (id: string) => `"tp-${id}", "Instrument Serif", serif`;

export function loadFont(id: string): Promise<LoadedFont> {
  const existing = loaded.get(id);
  if (existing) return existing;
  const entry = BUILTIN_FONTS.find((f) => f.id === id) ?? BUILTIN_FONTS[0];
  const p = fetch(entry.url!)
    .then((r) => {
      if (!r.ok) throw new Error(`Couldn't load ${entry.name}`);
      return r.arrayBuffer();
    })
    .then((buf) => wrap(entry.id, entry.name, parseFont(buf)));
  loaded.set(entry.id, p);
  if (entry.id !== id) loaded.set(id, p);
  registerFace(entry.id, entry.url!);
  return p;
}

/** Parse a user-supplied .ttf / .otf / .woff file. Throws with a readable message. */
export async function addCustomFont(file: File): Promise<LoadedFont> {
  const buf = await file.arrayBuffer();
  const sig = new Uint8Array(buf.slice(0, 4));
  const tag = String.fromCharCode(...sig);
  if (tag === "wOF2") throw new Error("WOFF2 isn't supported yet. Upload a .ttf, .otf or .woff file.");
  let font;
  try {
    font = parseFont(buf);
  } catch {
    throw new Error("That file isn't a font we can read. Try a .ttf, .otf or .woff file.");
  }
  const name = (font.names?.fullName?.en as string) || file.name.replace(/\.[^.]+$/, "");
  const id = `custom-${Date.now()}`;
  const lf = wrap(id, name, font);
  registerFace(id, buf.slice(0));
  loaded.set(id, Promise.resolve(lf));
  customFonts = [...customFonts, { id, name }];
  snapshot = [...BUILTIN_FONTS, ...customFonts];
  listeners.forEach((l) => l());
  return lf;
}

export function getGlyph(f: LoadedFont, ch: string): Glyph {
  const hit = f.cache.get(ch);
  if (hit) return hit;
  const g = f.font.charToGlyph(ch);
  const path = g.getPath(0, 0, 1);
  const cmds: Cmd[] = path.commands;
  const advance = (g.advanceWidth ?? f.upm * 0.5) / f.upm;
  const empty = cmds.length === 0 || ch === " ";
  let bb = { x1: 0, y1: -f.xHeight, x2: advance, y2: 0 };
  if (!empty) {
    const b = path.getBoundingBox();
    bb = { x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2 };
  }
  const glyph: Glyph = { char: ch, cmds: empty ? [] : cmds, advance, ...bb, empty };
  f.cache.set(ch, glyph);
  return glyph;
}

function kern(f: LoadedFont, a: string, b: string): number {
  try {
    return f.font.getKerningValue(f.font.charToGlyph(a), f.font.charToGlyph(b)) / f.upm;
  } catch {
    return 0;
  }
}

export interface LineLayout {
  glyphs: Glyph[];
  xs: number[];
  width: number;
}

/** Lay out one line of text at size 1. xs are glyph origins from the left edge. */
export function layoutLine(f: LoadedFont, text: string): LineLayout {
  const chars = Array.from(text);
  const glyphs: Glyph[] = [];
  const xs: number[] = [];
  let x = 0;
  chars.forEach((ch, i) => {
    const g = getGlyph(f, ch);
    if (i > 0) x += kern(f, chars[i - 1], ch);
    glyphs.push(g);
    xs.push(x);
    x += g.advance;
  });
  // Trim visual width to ink so centering looks right.
  let width = x;
  if (glyphs.length) {
    const last = glyphs[glyphs.length - 1];
    if (!last.empty) width = xs[xs.length - 1] + Math.max(last.x2, last.advance * 0.9);
  }
  return { glyphs, xs, width: Math.max(width, 0.01) };
}

/** Fit a line in a w×h frame. Returns font size, left origin and baseline in px. */
export function fitLine(
  f: LoadedFont,
  width: number,
  w: number,
  h: number,
  opts: { maxH?: number; maxW?: number; lift?: number } = {}
) {
  const { maxH = 0.36, maxW = 0.8, lift = 0.35 } = opts;
  const size = Math.max(8, Math.min(h * maxH, (w * maxW) / width));
  const originX = (w - width * size) / 2;
  const baseline = h / 2 + size * f.capHeight * lift;
  return { size, originX, baseline };
}
