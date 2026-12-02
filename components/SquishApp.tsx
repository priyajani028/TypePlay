"use client";

import { useEffect, useRef, useState } from "react";
import { exportPNG, exportSVG, slug } from "@/lib/export";
import type { LoadedFont } from "@/lib/fonts";
import { useFont, useFrame, usePersistent, useSize, useSide } from "@/lib/hooks";
import { getPalette, type Palette } from "@/lib/palettes";
import { shapesMarkup, type Scene, type XY } from "@/lib/scene";
import { getMaterial, MATERIALS, SQUISH_PRESETS, squishPosterShapes, SquishSim, type SquishPreset } from "@/lib/squish";
import { PosterStudio, type Format } from "./PosterStudio";
import { Dock, dockInset, Hints, placeCaret, themeVars, TopBar, useTyping, type Mode } from "./Shell";
import { outlineToGlyph, previewD, resample, strokeOutline } from "@/lib/stroke";
import { Choices, FontMenu, PaletteCards, Section, Slider, Swatches } from "./ui";

export function SquishApp() {
  const [mode, setMode] = usePersistent<Mode>("squish.mode", "play");
  const [paletteId, setPaletteId] = usePersistent("squish.palette", "inkwell");
  const [fontId, setFontId] = usePersistent("squish.font", "bricolage");
  const [materialId, setMaterialId] = usePersistent("squish.material", "jelly");
  const [preset, setPreset] = usePersistent<SquishPreset>("squish.preset", "bounce");
  const [intensity, setIntensity] = usePersistent("squish.intensity", 1);
  const [brush, setBrush] = usePersistent("squish.brush", 38);
  const [posterText, setPosterText] = usePersistent("squish.posterText", "squish");
  const [loop, setLoop] = usePersistent("squish.loop", 4);
  const [fps, setFps] = usePersistent("squish.fps", 30);
  const [format, setFormat] = usePersistent<Format>("squish.format", "1:1");

  const palette = getPalette(paletteId);
  const material = getMaterial(materialId);
  const { font, error } = useFont(fontId);

  const materialPicker = (
    <Choices label="Material" value={materialId} onChange={setMaterialId} options={MATERIALS} cols={2} />
  );

  return (
    <div className={`app app--${mode === "poster" ? "poster" : "play"}`} style={themeVars(palette)}>
      <TopBar current="squish" mode={mode} onMode={setMode} />
      {error && <p className="toast" role="alert">{error}</p>}

      {mode !== "poster" ? (
        <SquishPlay
          key={mode}
          canvas={mode === "canvas"}
          brush={brush}
          palette={palette}
          font={font}
          materialId={materialId}
          paletteId={paletteId}
          setPaletteId={setPaletteId}
          fontId={fontId}
          setFontId={setFontId}
        >
          {materialPicker}
          {mode === "canvas" && <Slider label="Brush" value={brush} min={10} max={90} step={1} onChange={setBrush} format={(v) => `${v}px`} />}
        </SquishPlay>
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
          fileName={`squishy-type-${slug(posterText)}`}
          sceneAt={(t, w, h): Scene => ({
            w,
            h,
            bg: palette.bg,
            shapes: font
              ? squishPosterShapes({ text: posterText, w, h, palette, font, material, preset, loop, intensity }, t)
              : [],
          })}
        >
          <Section label="Words">
            <input className="field" value={posterText} maxLength={24} onChange={(e) => setPosterText(e.target.value)} aria-label="Words" />
          </Section>
          <Section label="Motion">
            <Choices label="Motion" value={preset} onChange={setPreset} options={SQUISH_PRESETS} />
          </Section>
          <Section label="Material">
            {materialPicker}
            <Slider label="Intensity" value={intensity} min={0.3} max={1.8} step={0.05} onChange={setIntensity} />
          </Section>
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

function SquishPlay({
  canvas,
  brush,
  palette,
  font,
  materialId,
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
  materialId: string;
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
  const draw = useRef<XY[] | null>(null);
  const unit = useRef(0);
  const [drawn, setDrawn] = useState(false);
  const sim = useRef<SquishSim | null>(null);
  const clock = useRef(0);
  const last = useRef<Scene | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const side = useSide();
  useEffect(() => {
    if (window.innerWidth < 860) setDockOpen(false);
  }, []);
  const [grabbing, setGrabbing] = useState(false);

  useEffect(() => {
    if (!font) return;
    if (!sim.current) {
      sim.current = new SquishSim(font);
      if (side === "left") sim.current.insetLeft = dockInset(size.w, true);
      else sim.current.insetRight = dockInset(size.w, true);
      if (size.w) sim.current.resize(size.w, size.h);
      if (!canvas) Array.from("squish").forEach((c, i) => setTimeout(() => sim.current?.add(c, clock.current), 120 + i * 90));
    } else {
      sim.current.setFont(font);
    }
  }, [font]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const sm = sim.current;
    if (!sm || !size.w) return;
    sm.insetLeft = side === "left" ? dockInset(size.w, dockOpen) : 0;
    sm.insetRight = side === "right" ? dockInset(size.w, dockOpen) : 0;
    sm.resize(size.w, size.h);
  }, [size.w, size.h, dockOpen, side]);

  useEffect(() => {
    if (sim.current) sim.current.material = getMaterial(materialId);
  });

  const s = () => sim.current;
  const { input, focusForTouch } = useTyping(
    {
      onChar: (c) => (canvas ? c === " " && s()?.jump(clock.current) : s()?.add(c, clock.current)),
      onBackspace: () => (canvas ? s()?.removeLastShape(clock.current) : s()?.backspace(clock.current)),
      onEnter: () => s()?.clear(clock.current),
    },
    true
  );

  useFrame((_, dt) => {
    clock.current += dt;
    const sm = sim.current;
    if (!sm || !gRef.current || !size.w) return;
    sm.step(dt, clock.current);
    const shapes = sm.shapes(palette, clock.current);
    gRef.current.innerHTML = shapesMarkup(shapes);
    last.current = { w: size.w, h: size.h, bg: palette.bg, shapes: shapes.slice(0, sm.grab ? -1 : undefined) };
    if (!canvas) {
      const c = sm.caret();
      placeCaret(caretRef.current, c.x, c.top, c.bottom, clock.current, c.width);
    } else if (liveRef.current) {
      liveRef.current.setAttribute("d", draw.current ? previewD(draw.current, brush) : "");
    }
  });

  const finishStroke = () => {
    const pts = draw.current;
    draw.current = null;
    if (!pts || !sim.current) return;
    if (!unit.current) unit.current = Math.min(size.w, size.h) * 0.2;
    const outline = strokeOutline(resample(pts, Math.max(3, brush * 0.3)), brush);
    sim.current.addShape(outlineToGlyph(outline, unit.current), unit.current, clock.current);
    setDrawn(true);
  };

  const local = (e: React.PointerEvent): XY => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const name = () => `squishy-type-${canvas ? "drawing" : slug(sim.current?.text ?? "")}`;

  return (
    <>
      <div
        className={`stage stage--squish ${grabbing ? "is-grabbing" : ""}`}
        ref={stageRef}
        onPointerDown={(e) => {
          if (s()?.pointerDown(local(e), clock.current)) {
            e.currentTarget.setPointerCapture(e.pointerId);
            setGrabbing(true);
          } else if (canvas && e.button === 0) {
            e.currentTarget.setPointerCapture(e.pointerId);
            draw.current = [local(e)];
          }
        }}
        onPointerMove={(e) => {
          const p = local(e);
          if (draw.current) {
            const lp = draw.current[draw.current.length - 1];
            if (Math.hypot(p[0] - lp[0], p[1] - lp[1]) > 1.5) draw.current.push(p);
            return;
          }
          s()?.pointerMove(p, clock.current);
        }}
        onPointerUp={() => {
          if (draw.current) return finishStroke();
          const wasGrab = !!s()?.grab;
          s()?.pointerUp();
          setGrabbing(false);
          if (!wasGrab && !canvas) focusForTouch();
        }}
        onPointerCancel={() => {
          draw.current = null;
          s()?.pointerUp();
          setGrabbing(false);
        }}
        onPointerLeave={() => s()?.pointerLeave()}
      >
        <svg className="stage__svg" width={size.w} height={size.h} viewBox={`0 0 ${size.w || 1} ${size.h || 1}`} role="img" aria-label="Squishy letters">
          <g ref={gRef} />
          {canvas ? <path ref={liveRef} className="live-stroke" /> : <rect ref={caretRef} className="caret" />}
        </svg>
        {canvas && !drawn && <p className="stage__empty">Draw a shape, then grab it and pull.</p>}
        {input}
      </div>

      <Dock title="Material" open={dockOpen} onToggle={() => setDockOpen((o) => !o)}>
        {children}
        <div className="dock__actions">
          <button type="button" className="pill pill--sm" onClick={() => s()?.reshape()}>
            Reshape letters
          </button>
          <button type="button" className="pill pill--sm" onClick={() => s()?.jump(clock.current)}>
            Bounce all
          </button>
        </div>
        <p className="dock__note">
          {canvas
            ? "Draw on empty space. Grab any shape you drew to stretch it. Clay keeps whatever shape you leave it in."
            : "Grab a letter and pull. Flick across one to nudge it. Clay keeps whatever shape you leave it in."}
        </p>
      </Dock>

      <footer className="bottombar">
        <Hints
          items={
            canvas
              ? ["draw a shape", "drag a shape to stretch", "space bounces", "backspace removes the last shape", "enter clears"]
              : ["type to drop", "drag to stretch", "space bounces", "backspace flattens", "enter clears"]
          }
        />
        <div className="bottombar__tools">
          <Swatches value={paletteId} onChange={setPaletteId} />
          {!canvas && <FontMenu value={fontId} onChange={setFontId} />}
          {canvas && (
            <button type="button" className="pill" onClick={() => s()?.clear(clock.current)}>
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
