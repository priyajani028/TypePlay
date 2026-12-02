"use client";

import { useRef } from "react";
import { CURVE_PRESETS, curveName, fmt, makeEase, snippets, type Curve } from "@/lib/bezier";
import { useFrame } from "@/lib/hooks";
import { CopyButton } from "./ui";

const X = (x: number) => 34 + x * 172;
const Y = (y: number) => 168 - y * 104;
const toX = (px: number) => (px - 34) / 172;
const toY = (py: number) => (168 - py) / 104;
const clampN = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function CurveEditor({
  curve,
  onChange,
  progress,
  compact = false,
}: {
  curve: Curve;
  onChange: (c: Curve) => void;
  /** returns 0..1 while the first letter is moving, -1 while idle */
  progress?: () => number;
  compact?: boolean;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dotRef = useRef<SVGCircleElement>(null);
  const tickRef = useRef<SVGLineElement>(null);
  const drag = useRef<0 | 1 | null>(null);
  const [x1, y1, x2, y2] = curve;
  const ease = makeEase(curve);
  const easeRef = useRef(ease);
  easeRef.current = ease;

  useFrame(() => {
    const dot = dotRef.current;
    const tick = tickRef.current;
    if (!dot || !tick || !progress) return;
    const p = progress();
    const on = p >= 0;
    dot.style.opacity = on ? "1" : "0";
    tick.style.opacity = on ? "1" : "0";
    if (!on) return;
    const cx = X(p);
    const cy = Y(easeRef.current(p));
    dot.setAttribute("cx", String(cx));
    dot.setAttribute("cy", String(cy));
    tick.setAttribute("x1", String(cx));
    tick.setAttribute("x2", String(cx));
    tick.setAttribute("y1", String(cy));
  });

  const point = (e: React.PointerEvent): [number, number] => {
    const svg = svgRef.current!;
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * 240;
    const py = ((e.clientY - r.top) / r.height) * 240;
    return [clampN(toX(px), 0, 1), clampN(toY(py), -0.7, 1.7)];
  };

  const set = (h: 0 | 1, x: number, y: number) => {
    const c: Curve = [...curve];
    c[h * 2] = Math.round(x * 100) / 100;
    c[h * 2 + 1] = Math.round(y * 100) / 100;
    onChange(c);
  };

  const onKey = (h: 0 | 1) => (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    let x = curve[h * 2];
    let y = curve[h * 2 + 1];
    if (e.key === "ArrowLeft") x -= step;
    else if (e.key === "ArrowRight") x += step;
    else if (e.key === "ArrowUp") y += step;
    else if (e.key === "ArrowDown") y -= step;
    else return;
    e.preventDefault();
    e.stopPropagation();
    set(h, clampN(x, 0, 1), clampN(y, -0.7, 1.7));
  };

  const snip = snippets(curve);
  const name = curveName(curve);

  return (
    <div className={`curve ${compact ? "curve--compact" : ""}`}>
      <svg
        ref={svgRef}
        viewBox="0 0 240 240"
        className="curve__svg"
        onPointerMove={(e) => {
          if (drag.current === null) return;
          const [x, y] = point(e);
          set(drag.current, x, y);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <rect x={X(0)} y={Y(1)} width={X(1) - X(0)} height={Y(0) - Y(1)} className="curve__plot" />
        <line x1={X(0)} x2={X(1)} y1={Y(0)} y2={Y(0)} className="curve__axis" />
        <line x1={X(0)} x2={X(1)} y1={Y(1)} y2={Y(1)} className="curve__guide" />
        <text x={X(0) - 8} y={Y(0) + 4} className="curve__lbl" textAnchor="end">0</text>
        <text x={X(0) - 8} y={Y(1) + 4} className="curve__lbl" textAnchor="end">1</text>
        <text x={X(1)} y={Y(0) + 20} className="curve__lbl" textAnchor="end">time</text>
        <line ref={tickRef} x1={0} x2={0} y1={0} y2={Y(0)} className="curve__tick" />
        <line x1={X(0)} y1={Y(0)} x2={X(x1)} y2={Y(y1)} className="curve__arm" />
        <line x1={X(1)} y1={Y(1)} x2={X(x2)} y2={Y(y2)} className="curve__arm" />
        <path d={`M${X(0)} ${Y(0)} C${X(x1)} ${Y(y1)} ${X(x2)} ${Y(y2)} ${X(1)} ${Y(1)}`} className="curve__path" />
        <circle cx={X(0)} cy={Y(0)} r={3.5} className="curve__end" />
        <circle cx={X(1)} cy={Y(1)} r={3.5} className="curve__end" />
        <circle ref={dotRef} r={6} cx={0} cy={0} className="curve__dot" />
        {([0, 1] as const).map((h) => (
          <circle
            key={h}
            cx={X(curve[h * 2])}
            cy={Y(curve[h * 2 + 1])}
            r={9}
            tabIndex={0}
            role="slider"
            aria-label={h === 0 ? "First handle" : "Second handle"}
            aria-valuetext={`x ${fmt(curve[h * 2])}, y ${fmt(curve[h * 2 + 1])}`}
            className="curve__handle"
            onKeyDown={onKey(h)}
            onPointerDown={(e) => {
              (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId);
              drag.current = h;
            }}
          />
        ))}
      </svg>

      <div className="curve__readout">
        <span className="curve__name">{name}</span>
        <code>{snip.css}</code>
      </div>

      <div className="curve__presets" role="radiogroup" aria-label="Curve presets">
        {CURVE_PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            role="radio"
            aria-checked={name === p.name}
            className="chip"
            onClick={() => onChange(p.curve)}
          >
            {p.name}
          </button>
        ))}
      </div>

      <div className="curve__copy">
        <span className="curve__copylbl">Copy as</span>
        <CopyButton text={snip.css} label="CSS" />
        <CopyButton text={snip.framer} label="Framer" />
        <CopyButton text={snip.gsap} label="GSAP" />
        <CopyButton text={snip.ae} label="After Effects" />
      </div>
    </div>
  );
}
