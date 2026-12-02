export type Curve = [number, number, number, number];

/** Returns an easing function for a CSS-style cubic-bezier. */
export function makeEase([x1, y1, x2, y2]: Curve) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const dsx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const e = sx(t) - x;
      if (Math.abs(e) < 1e-6) return sy(t);
      const d = dsx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 40; i++) {
      const v = sx(t);
      if (Math.abs(v - x) < 1e-6) break;
      if (v < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return sy(t);
  };
}

export const CURVE_PRESETS: { name: string; curve: Curve }[] = [
  { name: "Drift", curve: [0, 0, 1, 1] },
  { name: "Tide", curve: [0.25, 0.1, 0.25, 1] },
  { name: "Eclipse", curve: [0.65, 0, 0.35, 1] },
  { name: "Flare", curve: [0.34, 1.56, 0.64, 1] },
  { name: "Supernova", curve: [0.68, -0.6, 0.32, 1.6] },
  { name: "Lightspeed", curve: [0.16, 1, 0.3, 1] },
  { name: "Gravity", curve: [0.7, 0, 0.84, 0] },
];

export const fmt = (n: number) => String(Number(n.toFixed(2)));

export function curveName(c: Curve) {
  const hit = CURVE_PRESETS.find((p) => p.curve.every((v, i) => Math.abs(v - c[i]) < 0.005));
  return hit?.name ?? "Custom";
}

export function snippets(c: Curve) {
  const [a, b, d, e] = c.map(fmt);
  return {
    css: `cubic-bezier(${a}, ${b}, ${d}, ${e})`,
    framer: `ease: [${a}, ${b}, ${d}, ${e}]`,
    gsap: `CustomEase.create("cosmic", "M0,0 C${a},${b} ${d},${e} 1,1")`,
    ae: `// Cosmic Ease: cubic-bezier(${a}, ${b}, ${d}, ${e})
// Paste on any property with 2+ keyframes.
var x1=${a}, y1=${b}, x2=${d}, y2=${e};
function bz(t,p1,p2){var u=1-t;return 3*p1*t*u*u+3*p2*t*t*u+t*t*t;}
function solve(x){var t=x;for(var i=0;i<12;i++){var e=bz(t,x1,x2)-x;var dv=(bz(t+1e-4,x1,x2)-bz(t,x1,x2))/1e-4;if(Math.abs(e)<1e-6||Math.abs(dv)<1e-6)break;t-=e/dv;}return Math.min(Math.max(t,0),1);}
var out=value;
if(numKeys>1&&time>key(1).time&&time<key(numKeys).time){
  var k=nearestKey(time).index; if(key(k).time>time) k--;
  var t0=key(k).time, t1=key(k+1).time;
  var p=(time-t0)/(t1-t0);
  var v0=key(k).value, v1=key(k+1).value;
  out=add(v0, mul(sub(v1,v0), bz(solve(p),y1,y2)));
}
out;`,
  };
}
