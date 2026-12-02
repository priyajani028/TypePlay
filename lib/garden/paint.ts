import { shapesMarkup, type Shape } from "../scene";

/**
 * A garden frame is painted in layers so each can carry its own hand-made texture:
 *  sky   – the painted backdrop (watercolour filter, heavier)
 *  wash  – watercolour fills of plants (wet edges, pigment pooling, grain)
 *  ink   – pen and brush lines (slightly wobbly)
 *  text  – the letters
 *  glow  – light (night garden), unfiltered
 */
export interface Frame {
  sky: Shape[];
  backWash: Shape[];
  backInk: Shape[];
  text: Shape[];
  frontWash: Shape[];
  frontInk: Shape[];
  glow: Shape[];
}

export function emptyFrame(): Frame {
  return { sky: [], backWash: [], backInk: [], text: [], frontWash: [], frontInk: [], glow: [] };
}

export interface Parts {
  wash: Shape[];
  ink: Shape[];
}

export const parts = (): Parts => ({ wash: [], ink: [] });

export function merge(into: Parts, ...more: Parts[]) {
  for (const m of more) {
    into.wash.push(...m.wash);
    into.ink.push(...m.ink);
  }
  return into;
}

/** Texture strength scales with the frame so 1080px posters and full-screen play look alike. */
export function filterDefs(unit: number, opts: { wet?: number; wobble?: number; seed?: number } = {}) {
  const { wet = 1, wobble = 1, seed = 4 } = opts;
  const k = Math.max(0.6, unit / 900);
  const d = (v: number) => (v * k).toFixed(2);
  return `
<filter id="gk-wash" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="${(0.028 / k).toFixed(4)}" numOctaves="3" seed="${seed}" result="n"/>
  <feDisplacementMap in="SourceGraphic" in2="n" scale="${d(9 * wet)}" xChannelSelector="R" yChannelSelector="G" result="d"/>
  <feGaussianBlur in="d" stdDeviation="${d(0.7 * wet)}" result="soft"/>
  <feMorphology in="d" operator="erode" radius="${d(1.4)}" result="core"/>
  <feComposite in="soft" in2="core" operator="out" result="rim"/>
  <feColorMatrix in="rim" type="matrix" values="0.72 0 0 0 0  0 0.72 0 0 0  0 0 0.72 0 0  0 0 0 0.75 0" result="rimDark"/>
  <feTurbulence type="fractalNoise" baseFrequency="${(0.65 / k).toFixed(4)}" numOctaves="2" seed="${seed + 7}" result="g"/>
  <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.9 1.18" result="gA"/>
  <feComposite in="soft" in2="gA" operator="in" result="grainy"/>
  <feMerge><feMergeNode in="grainy"/><feMergeNode in="rimDark"/></feMerge>
</filter>
<filter id="gk-sky" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="${(0.012 / k).toFixed(4)}" numOctaves="4" seed="${seed + 3}" result="n"/>
  <feDisplacementMap in="SourceGraphic" in2="n" scale="${d(26 * wet)}" xChannelSelector="R" yChannelSelector="G" result="d"/>
  <feGaussianBlur in="d" stdDeviation="${d(2.2)}" result="soft"/>
  <feMorphology in="d" operator="erode" radius="${d(2)}" result="core"/>
  <feComposite in="soft" in2="core" operator="out" result="rim"/>
  <feColorMatrix in="rim" type="matrix" values="0.8 0 0 0 0  0 0.8 0 0 0  0 0 0.8 0 0  0 0 0 0.5 0" result="rimDark"/>
  <feMerge><feMergeNode in="soft"/><feMergeNode in="rimDark"/></feMerge>
</filter>
<filter id="gk-ink" x="-5%" y="-5%" width="110%" height="110%">
  <feTurbulence type="fractalNoise" baseFrequency="${(0.05 / k).toFixed(4)}" numOctaves="2" seed="${seed + 11}" result="n"/>
  <feDisplacementMap in="SourceGraphic" in2="n" scale="${d(2.6 * wobble)}" xChannelSelector="R" yChannelSelector="G"/>
</filter>
<filter id="gk-paper" x="0" y="0" width="100%" height="100%">
  <feTurbulence type="fractalNoise" baseFrequency="${(0.75 / k).toFixed(4)}" numOctaves="3" seed="${seed + 19}" result="n"/>
  <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.3  0 0 0 0 0.25  0 0 0 -1.4 0.95"/>
</filter>`;
}

const g = (filter: string | null, shapes: Shape[], extra = "") =>
  shapes.length ? `<g${filter ? ` filter="url(#${filter})"` : ""}${extra}>${shapesMarkup(shapes)}</g>` : "";

/** Everything above the backdrop (the live, animated part). */
export function frameMarkup(f: Frame, grain = 0.22, w = 0, h = 0) {
  return (
    g("gk-wash", f.backWash) +
    g("gk-ink", f.backInk) +
    g(null, f.text) +
    g("gk-wash", f.frontWash) +
    g("gk-ink", f.frontInk) +
    g(null, f.glow) +
    (grain > 0 && w ? `<rect width="${w}" height="${h}" filter="url(#gk-paper)" opacity="${grain}" style="mix-blend-mode:multiply"/>` : "")
  );
}

/** The backdrop, minus its base paper rect, painted a little oversize so filter edges fall outside the frame. */
export function skyMarkup(f: Pick<Frame, "sky">, w = 0, h = 0) {
  const shapes = f.sky.slice(1);
  if (!w) return g("gk-sky", shapes);
  const k = 1.06;
  return `<g transform="translate(${(w / 2).toFixed(1)} ${(h / 2).toFixed(1)}) scale(${k}) translate(${(-w / 2).toFixed(1)} ${(-h / 2).toFixed(1)})">${g("gk-sky", shapes)}</g>`;
}
