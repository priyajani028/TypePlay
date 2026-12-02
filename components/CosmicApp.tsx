"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { makeEase, type Curve } from "@/lib/bezier";
import { BEHAVIORS, cosmicPosterShapes, cosmicProgress, cosmicShapes, starfield, type Behavior, type CosmicLetter } from "@/lib/cosmic";
import { exportPNG, exportSVG, slug } from "@/lib/export";
import { fitLine, getGlyph, layoutLine, type LoadedFont } from "@/lib/fonts";
import { useFont, useFrame, usePersistent, useReducedMotion, useSize, useSide } from "@/lib/hooks";
import { getPalette, type Palette } from "@/lib/palettes";
import { hash, shapesMarkup, type Scene, type XY } from "@/lib/scene";
import { outlineToGlyph, previewD, resample, strokeOutline } from "@/lib/stroke";
import { CurveEditor } from "./CurveEditor";
import { PosterStudio, type Format } from "./PosterStudio";
import { Dock, dockInset, Hints, placeCaret, themeVars, TopBar, useDrawing, useTyping, type Mode } from "./Shell";
import { Choices, FontMenu, PaletteCards, Section, Segmented, Slider, Swatches } from "./ui";

const PLAY_CYCLE = 2.2;

interface PlayLetter extends CosmicLetter {
  char: string;
  tx: number;
}

const SKY_OPTIONS = [
  { id: "on", label: "Starfield on" },
  { id: "off", label: "Plain" },
];

export function CosmicApp() {
  const [mode, setMode] = usePersistent<Mode>("cosmic.mode", "play");
  const [paletteId, setPaletteId] = usePersistent("cosmic.palette", "nebula");
  const [fontId, setFontId] = usePersistent("cosmic.font", "instrument");
  const [curve, setCurve] = usePersistent<Curve>("cosmic.curve", [0.65, 0, 0.35, 1]);
  const [behavior, setBehavior] = usePersistent<Behavior>("cosmic.behavior", "orbit");
  const [amp, setAmp] = usePersistent("cosmic.amp", 1);
  const [stagger, setStagger] = usePersistent("cosmic.stagger", 0.06);
  const [sky, setSky] = usePersistent("cosmic.sky", true);
  const [brush, setBrush] = usePersistent("cosmic.brush", 14);
  const [posterText, setPosterText] = usePersistent("cosmic.posterText", "stellar");
  const [loop, setLoop] = usePersistent("cosmic.loop", 6);
  const [fps, setFps] = usePersistent("cosmic.fps", 30);
  const [format, setFormat] = usePersistent<Format>("cosmic.format", "1:1");

  const palette = getPalette(paletteId);
  const { font, error } = useFont(fontId);
  const ease = useMemo(() => makeEase(curve), [curve]);
  const posterTime = useRef(0);
  const validBehavior = BEHAVIORS.some((b) => b.id === behavior) ? behavior : "orbit";

  const skyToggle = <Segmented size="sm" label="Sky" value={sky ? "on" : "off"} onChange={(v) => setSky(v === "on")} options={SKY_OPTIONS} />;
  const motion = (
    <>
      <Choices label="Motion" value={validBehavior} onChange={setBehavior} options={BEHAVIORS} cols={2} />
      <Slider label="Energy" value={amp} min={0.2} max={1.6} step={0.05} onChange={setAmp} />
      <Slider label="Ripple" value={stagger} min={0} max={0.25} step={0.01} onChange={setStagger} />
    </>
  );

  return (
    <div className={`app app--${mode === "poster" ? "poster" : "play"}`} style={themeVars(palette)}>
      <TopBar current="cosmic" mode={mode} onMode={setMode} />
      {error && <p className="toast" role="alert">{error}</p>}

      {mode !== "poster" ? (
        <CosmicPlay
          key={mode}
          canvas={mode === "canvas"}
          brush={brush}
          palette={palette}
          font={font}
          ease={ease}
          behavior={validBehavior}
          amp={amp}
          stagger={stagger}
          sky={sky}
          curve={curve}
          setCurve={setCurve}
          paletteId={paletteId}
          setPaletteId={setPaletteId}
          fontId={fontId}
          setFontId={setFontId}
        >
          {motion}
          {mode === "canvas" && <Slider label="Brush" value={brush} min={4} max={48} step={1} onChange={setBrush} format={(v) => `${v}px`} />}
          {skyToggle}
        </CosmicPlay>
      ) : (
        <PosterStudio
          title="Studio"
          ready={!!font}
          loop={loop}
          setLoop={setLoop}
          fps={fps}
          setFps={setFps}
          format={format}
          setFormat={setFormat}
          fileName={`cosmic-ease-${slug(posterText)}`}
          timeRef={posterTime}
          sceneAt={(t, w, h): Scene => ({
            w,
            h,
            bg: palette.bg,
            shapes: font
              ? cosmicPosterShapes({ text: posterText, w, h, palette, font, behavior: validBehavior, ease, amp, stagger, loop, sky }, t)
              : [],
          })}
        >
          <Section label="Words">
            <input className="field" value={posterText} maxLength={24} onChange={(e) => setPosterText(e.target.value)} aria-label="Words" />
          </Section>
          <Section label="Motion">
            <Choices label="Motion" value={validBehavior} onChange={setBehavior} options={BEHAVIORS} />
          </Section>
          <Section label="Easing curve">
            <CurveEditor
              curve={curve}
              onChange={setCurve}
              progress={() => cosmicProgress(posterTime.current, loop / Math.max(1, Math.round(loop / 2)), validBehavior)}
              compact
            />
          </Section>
          <Section label="Feel">
            <Slider label="Energy" value={amp} min={0.2} max={1.6} step={0.05} onChange={setAmp} />
            <Slider label="Ripple" value={stagger} min={0} max={0.25} step={0.01} onChange={setStagger} />
          </Section>
          <Section label="Sky">{skyToggle}</Section>
          <Section label="Palette">
            <PaletteCards value={paletteId} onChange={setPaletteId} />
          </Section>
          <Section label="Typeface">
            <FontMenu value={fontId} onChange={setFontId} placement="inline" />
          </Section>
        </PosterStudio>
      )}
    </div>
  );
}

function CosmicPlay({
  canvas,
  brush,
  palette,
  font,
  ease,
  behavior,
  amp,
  stagger,
  sky,
  curve,
  setCurve,
  paletteId,
  setPaletteId,
  fontId,
  setFontId,
  children,
}: {
  canvas: boolean;
  brush: number;
  palette: Palette;
  font: LoadedFont | null;
  ease: (x: number) => number;
  behavior: Behavior;
  amp: number;
  stagger: number;
  sky: boolean;
  curve: Curve;
  setCurve: (c: Curve) => void;
  paletteId: string;
  setPaletteId: (id: string) => void;
  fontId: string;
  setFontId: (id: string) => void;
  children: React.ReactNode;
}) {
  const [stageRef, size] = useSize<HTMLDivElement>();
  const gRef = useRef<SVGGElement>(null);
  const caretRef = useRef<SVGRectElement>(null);
  const liveRef = useRef<SVGPathElement>(null);
  const letters = useRef<PlayLetter[]>([]);
  const strokes = useRef<PlayLetter[]>([]);
  const unit = useRef(0);
  const view = useRef({ size: 0, origin: 0, baseline: 0, targetSize: 0, targetOrigin: 0 });
  const clock = useRef(0);
  const pointer = useRef<XY | null>(null);
  const last = useRef<Scene | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const side = useSide();
  const [drawn, setDrawn] = useState(false);
  const reduced = useReducedMotion();
  const seeded = useRef(false);

  useEffect(() => {
    if (window.innerWidth < 860) setDockOpen(false);
  }, []);

  const live = () => letters.current.filter((p) => p.dying === undefined);
  const liveStrokes = () => strokes.current.filter((p) => p.dying === undefined);

  const relayout = (snap = false) => {
    if (!font || !size.w) return;
    const lv = live();
    const lay = layoutLine(font, lv.map((p) => p.char).join("") || "stars");
    const inset = dockInset(size.w, dockOpen);
    const fit = fitLine(font, lay.width, size.w - inset, size.h, { maxH: 0.3, maxW: 0.78, lift: 0.4 });
    fit.originX += side === "left" ? inset : 0;
    lv.forEach((p, i) => {
      p.tx = lay.xs[i];
      if (snap) p.x = p.tx;
    });
    const v = view.current;
    v.targetSize = fit.size;
    v.targetOrigin = fit.originX;
    v.baseline = fit.baseline;
    if (snap || !v.size) {
      v.size = fit.size;
      v.origin = fit.originX;
    }
  };

  const pulse = () => (canvas ? liveStrokes() : live()).forEach((p) => (p.pulseAt = clock.current));
  const add = (ch: string) => {
    if (canvas) {
      if (ch === " ") pulse();
      return;
    }
    if (!font || live().length >= 24) return;
    const lay = layoutLine(font, live().map((p) => p.char).join("") + ch);
    letters.current.push({ char: ch, glyph: getGlyph(font, ch), x: lay.xs[lay.xs.length - 1], tx: 0, seed: Math.random(), born: clock.current });
    relayout();
    if (ch === " ") pulse();
  };
  const backspace = () => {
    const lv = canvas ? liveStrokes() : live();
    const lastL = lv[lv.length - 1];
    if (!lastL) return;
    lastL.dying = clock.current;
    if (!canvas) relayout();
  };
  const clear = () => (canvas ? liveStrokes() : live()).forEach((p, i) => (p.dying = clock.current + i * 0.04));

  const { input, focusForTouch } = useTyping({ onChar: add, onBackspace: backspace, onEnter: clear }, true);

  const drawing = useDrawing((pts) => {
    if (!unit.current) return;
    const outline = strokeOutline(resample(pts as XY[], Math.max(2, brush * 0.35)), brush);
    if (strokes.current.length > 60) strokes.current.shift();
    strokes.current.push({ char: "✎", glyph: outlineToGlyph(outline, unit.current), x: 0, tx: 0, seed: Math.random(), born: clock.current });
    setDrawn(true);
  }, canvas);

  useEffect(() => {
    if (!font || !size.w) return;
    if (!unit.current) unit.current = Math.min(size.w, size.h) * 0.16;
    if (!seeded.current) {
      seeded.current = true;
      if (!canvas)
        Array.from("stellar").forEach((ch, i) =>
          letters.current.push({ char: ch, glyph: getGlyph(font, ch), x: 0, tx: 0, seed: hash(i + 1), born: 0.1 + i * 0.09 })
        );
    } else {
      letters.current.forEach((p) => (p.glyph = getGlyph(font, p.char)));
    }
    relayout(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [font, size.w, size.h]);

  useEffect(() => {
    relayout();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dockOpen, side]);

  useFrame((_, dt) => {
    clock.current += dt;
    const t = clock.current;
    const cycle = reduced ? 1e6 : PLAY_CYCLE;
    if (!font || !gRef.current || !size.w) return;
    const v = view.current;
    const k = 1 - Math.exp(-dt * 8);
    v.size += (v.targetSize - v.size) * k;
    v.origin += (v.targetOrigin - v.origin) * k;
    letters.current.forEach((p) => (p.x += (p.tx - p.x) * k));
    letters.current = letters.current.filter((p) => p.dying === undefined || t - p.dying < 0.85);
    strokes.current = strokes.current.filter((p) => p.dying === undefined || t - p.dying < 0.85);

    const common = { palette, font, t, cycle, stagger, amp, behavior, ease, pointer: pointer.current };
    const body = canvas
      ? cosmicShapes(strokes.current, { ...common, size: unit.current, originX: 0, baseline: 0 })
      : cosmicShapes(letters.current, { ...common, size: v.size, originX: v.origin, baseline: v.baseline });
    const shapes = [...(sky ? starfield(size.w, size.h, palette, reduced ? 0 : t) : []), ...body];
    gRef.current.innerHTML = shapesMarkup(shapes);
    last.current = { w: size.w, h: size.h, bg: palette.bg, shapes };

    // caret
    if (!canvas) {
      const lv = live();
      const tail = lv[lv.length - 1];
      const gap = v.size * 0.06;
      const x = tail ? v.origin + (tail.x + tail.glyph.advance) * v.size + gap : size.w / 2;
      placeCaret(caretRef.current, x, v.baseline - font.capHeight * v.size * 1.12, v.baseline + v.size * 0.14, t, Math.max(2, v.size * 0.018));
    }
    // live stroke preview
    if (canvas && liveRef.current) {
      const pts = drawing.current.current;
      liveRef.current.setAttribute("d", pts ? previewD(pts as XY[], brush) : "");
    }
  });

  const name = () => `cosmic-ease-${canvas ? "drawing" : slug(live().map((p) => p.char).join(""))}`;

  return (
    <>
      <div
        className={`stage ${canvas ? "stage--draw" : ""}`}
        ref={stageRef}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          pointer.current = [e.clientX - r.left, e.clientY - r.top];
          drawing.handlers.onPointerMove?.(e);
        }}
        onPointerDown={drawing.handlers.onPointerDown}
        onPointerLeave={() => (pointer.current = null)}
        onPointerUp={(e) => {
          drawing.handlers.onPointerUp?.();
          if (!canvas) focusForTouch();
          void e;
        }}
        onPointerCancel={drawing.handlers.onPointerCancel}
      >
        <svg className="stage__svg" width={size.w} height={size.h} viewBox={`0 0 ${size.w || 1} ${size.h || 1}`} aria-label="Your letters" role="img">
          <g ref={gRef} />
          {canvas ? <path ref={liveRef} className="live-stroke" /> : <rect ref={caretRef} className="caret" />}
        </svg>
        {canvas && !drawn && <p className="stage__empty">Draw anything. It turns to starlight.</p>}
        {input}
      </div>

      <Dock title="Easing curve" open={dockOpen} onToggle={() => setDockOpen((o) => !o)}>
        <CurveEditor curve={curve} onChange={setCurve} progress={() => (reduced ? -1 : cosmicProgress(clock.current, PLAY_CYCLE, behavior))} />
        <div className="dock__more">{children}</div>
      </Dock>

      <footer className="bottombar">
        <Hints
          items={
            canvas
              ? ["draw anything", "space sends a pulse", "backspace removes the last stroke", "enter clears"]
              : ["type to ignite", "space sends a pulse", "backspace dissolves", "enter clears", "your cursor bends the light"]
          }
        />
        <div className="bottombar__tools">
          <Swatches value={paletteId} onChange={setPaletteId} />
          {!canvas && <FontMenu value={fontId} onChange={setFontId} />}
          {canvas && (
            <button type="button" className="pill" onClick={clear}>
              Clear
            </button>
          )}
          <button type="button" className="pill" onClick={() => last.current && exportPNG(last.current, name(), 2)}>
            PNG
          </button>
          <button type="button" className="pill" onClick={() => last.current && exportSVG(last.current, name())}>
            SVG
          </button>
        </div>
      </footer>
    </>
  );
}
