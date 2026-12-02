import type { Cmd, Glyph } from "./fonts";
import type { XY } from "./scene";

/** Evenly re-spaces a freehand path and lightly smooths it. */
export function resample(points: XY[], spacing: number): XY[] {
  if (points.length < 2) return points.slice();
  const out: XY[] = [points[0]];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    let [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    let seg = Math.hypot(bx - ax, by - ay);
    while (carry + seg >= spacing) {
      const need = spacing - carry;
      const f = need / seg;
      ax += (bx - ax) * f;
      ay += (by - ay) * f;
      out.push([ax, ay]);
      seg = Math.hypot(bx - ax, by - ay);
      carry = 0;
    }
    carry += seg;
  }
  const last = points[points.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(last[0] - tail[0], last[1] - tail[1]) > spacing * 0.3) out.push(last);
  // two passes of neighbour averaging
  let pts = out;
  for (let pass = 0; pass < 2; pass++) {
    pts = pts.map((p, i) => {
      if (i === 0 || i === pts.length - 1) return p;
      const a = pts[i - 1];
      const b = pts[i + 1];
      return [(a[0] + p[0] * 2 + b[0]) / 4, (a[1] + p[1] * 2 + b[1]) / 4] as XY;
    });
  }
  return pts;
}

/** Outline of a brush stroke: full width in the middle, tapering at both ends. */
export function strokeOutline(points: XY[], width: number): XY[] {
  const n = points.length;
  if (n === 1) {
    const [x, y] = points[0];
    const r = width / 2;
    return Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2;
      return [x + Math.cos(a) * r, y + Math.sin(a) * r] as XY;
    });
  }
  const left: XY[] = [];
  const right: XY[] = [];
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0];
    let ty = b[1] - a[1];
    const m = Math.hypot(tx, ty) || 1;
    tx /= m;
    ty /= m;
    const u = n === 1 ? 0.5 : i / (n - 1);
    const taper = Math.min(1, u * 6, (1 - u) * 6);
    const hw = (width / 2) * (0.25 + 0.75 * Math.sqrt(Math.max(0, taper)));
    left.push([points[i][0] - ty * hw, points[i][1] + tx * hw]);
    right.push([points[i][0] + ty * hw, points[i][1] - tx * hw]);
  }
  return [...left, ...right.reverse()];
}

/** Wrap a drawn outline (in px) as a glyph whose units are px / unit. */
export function outlineToGlyph(outline: XY[], unit: number): Glyph {
  const cmds: Cmd[] = outline.map(([x, y], i) => ({ type: i ? "L" : "M", x: x / unit, y: y / unit }));
  cmds.push({ type: "Z" });
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const [x, y] of outline) {
    x1 = Math.min(x1, x);
    y1 = Math.min(y1, y);
    x2 = Math.max(x2, x);
    y2 = Math.max(y2, y);
  }
  return { char: "✎", cmds, advance: (x2 - x1) / unit, x1: x1 / unit, y1: y1 / unit, x2: x2 / unit, y2: y2 / unit, empty: false };
}

export function previewD(points: XY[], width: number) {
  if (!points.length) return "";
  const o = strokeOutline(resample(points, Math.max(2, width * 0.35)), width);
  return o.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("") + "Z";
}
