import type { XY } from "../scene";
import { between, stem, type RNG } from "./core";

/* ---------- Trees ---------- */

export interface Branch {
  pts: XY[];
  width: number;
  depth: number;
}

/** Recursive branching skeleton. Returns branches and the tips (for leaves, blossom, fruit). */
export function branchTree(x: number, y: number, height: number, r: RNG, opts: { spread?: number; depth?: number; trunk?: number } = {}) {
  const { spread = 0.55, depth = 3, trunk = 0.45 } = opts;
  const branches: Branch[] = [];
  const tips: { p: XY; depth: number; angle: number }[] = [];
  const grow = (sx: number, sy: number, len: number, ang: number, w: number, d: number) => {
    const pts = stem(sx, sy, len, ang, between(r, -0.35, 0.35), 7);
    branches.push({ pts, width: w, depth: d });
    const [ex, ey] = pts[pts.length - 1];
    const endAng = ang;
    if (d >= depth) {
      tips.push({ p: [ex, ey], depth: d, angle: endAng });
      return;
    }
    const kids = d === 0 ? 2 + (r() > 0.5 ? 1 : 0) : 2 + (r() > 0.6 ? 1 : 0);
    for (let i = 0; i < kids; i++) {
      const a = ang + (i - (kids - 1) / 2) * spread * between(r, 0.7, 1.2) + between(r, -0.15, 0.15);
      grow(ex, ey, len * between(r, 0.6, 0.78), a, w * 0.62, d + 1);
    }
    // a little mid-branch twig
    if (d > 0 && r() > 0.5) {
      const mid = pts[Math.floor(pts.length / 2)];
      tips.push({ p: mid, depth: d + 1, angle: ang + (r() > 0.5 ? 0.8 : -0.8) });
    }
  };
  grow(x, y, height * trunk, between(r, -0.08, 0.08), height * 0.06, 0);
  return { branches, tips };
}

