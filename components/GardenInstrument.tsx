"use client";

import { useEffect, useRef, useState } from "react";
import { exportPNG, exportSVG, slug } from "@/lib/export";
import { fitLine, getGlyph, layoutLine, type Glyph, type LoadedFont } from "@/lib/fonts";
import { filterDefs, frameMarkup, skyMarkup, type Frame } from "@/lib/garden/paint";
import { paintFrame, rasterSky } from "@/lib/garden/canvas";
import { GARDENS } from "@/lib/garden/registry";
import type { Anchor } from "@/lib/garden/weave";
import { buildFrame, freshState, MOTIONS, type Env, type GardenWorld, type GLetter, type GPalette, type GState, type Motion, type Placed } from "@/lib/garden/world";
import { useFont, useFrame, usePersistent, useReducedMotion, useSize, useSide } from "@/lib/hooks";
import { cmdsToD, type Scene, type Shape, type XY } from "@/lib/scene";
import { resample } from "@/lib/stroke";
import { PosterStudio, type Format } from "./PosterStudio";
import { Dock, dockInset, Hints, placeCaret, themeVars, TopBar, useDrawing, useTyping, type Mode } from "./Shell";
import { Choices, FontMenu, PaletteCards, Section, Slider, Swatches, type SwatchItem } from "./ui";

const EMPTY: Glyph = { char: "", cmds: [], advance: 0, x1: 0, y1: 0, x2: 0, y2: 0, empty: true };
const AMBIENT = 6;

/** Where plants can reach, so texture passes skip empty paper. */
function regionFor(anchors: Anchor[], full: boolean, w: number, h: number) {
  if (full || !anchors.length) return null;
  let x1 = Infinity;
  let x2 = -Infinity;
  let y1 = Infinity;
  let y2 = -Infinity;
  for (const a of anchors) {
    x1 = Math.min(x1, a.x1 - a.S * 1.6);
    x2 = Math.max(x2, a.x2 + a.S * 1.6);
    y1 = Math.min(y1, a.top - a.S * 2.6);
    y2 = Math.max(y2, a.base + a.S * 1.4);
  }
  return { x: Math.max(0, x1), y: Math.max(0, y1), w: Math.min(w, x2) - Math.max(0, x1), h: Math.min(h, y2) - Math.max(0, y1) };
}

const swatchOf = (P: GPalette): SwatchItem => ({ id: P.id, name: P.name, bg: P.paper, ink: P.text, accent: P.b1, accent2: P.leaf });

function textShape(font: LoadedFont | null) {
  return (str: string, x: number, y: number, sz: number, color: string, opacity = 1, align: "left" | "center" | "right" = "left"): Shape => {
    if (!font) return { d: "" };
    const lay = layoutLine(font, str);
    const ox = align === "center" ? x - (lay.width * sz) / 2 : align === "right" ? x - lay.width * sz : x;
    let d = "";
    lay.glyphs.forEach((g, i) => {
      if (!g.empty) d += cmdsToD(g.cmds, (gx, gy) => [ox + (lay.xs[i] + gx) * sz, y + gy * sz]);
    });
    return { d, fill: color, opacity };
  };
}

function anchorFor(l: GLetter, i: number, origin: number, size: number, baseline: number, unit: number): Anchor {
  if (l.path) {
    const xs = l.path.map((p) => p[0]);
    const ys = l.path.map((p) => p[1]);
    return { ax: (Math.min(...xs) + Math.max(...xs)) / 2, top: Math.min(...ys), base: Math.max(...ys), x1: Math.min(...xs), x2: Math.max(...xs), S: unit, i, seed: l.seed, path: l.path };
  }
  const g = l.glyph;
  return {
    ax: origin + (l.x + (g.x1 + g.x2) / 2) * size,
    x1: origin + (l.x + g.x1) * size,
    x2: origin + (l.x + g.x2) * size,
    top: baseline + (g.empty ? -0.5 : g.y1) * size,
    base: baseline,
    S: size,
    i,
    seed: l.seed,
  };
}

export function GardenInstrument({ worldId }: { worldId: string }) {
  const world = GARDENS[worldId];
  if (!world) return null;
  return <Garden world={world} />;
}

function Garden({ world }: { world: GardenWorld }) {
  const id = world.id;
  const [mode, setMode] = usePersistent<Mode>(`${id}.mode`, "play");
  const [paletteId, setPaletteId] = usePersistent(`${id}.palette`, world.palettes[0].id);
  const [fontId, setFontId] = usePersistent(`${id}.font`, world.fontId);
  const [motion, setMotion] = usePersistent<Motion>(`${id}.motion`, "breathe");
  const [energy, setEnergy] = usePersistent(`${id}.energy`, 1);
  const [lush, setLush] = usePersistent(`${id}.lush`, 1);
  const [posterText, setPosterText] = usePersistent(`${id}.posterText`, world.seedWord);
  const [loop, setLoop] = usePersistent(`${id}.loop`, 6);
  const [fps, setFps] = usePersistent(`${id}.fps`, 30);
  const [format, setFormat] = usePersistent<Format>(`${id}.format`, "4:5");
  const { font, error } = useFont(fontId);
  const [rev, setRev] = useState(0);
  const posterState = useRef<GState>(freshState());

  const base = world.palettes.find((p) => p.id === paletteId) ?? world.palettes[0];
  const motions = MOTIONS(world);
  const swatches = world.palettes.map(swatchOf);

  const feel = (
    <>
      <Slider label="Energy" value={energy} min={0} max={2} step={0.05} onChange={setEnergy} />
      <Slider label="Lushness" value={lush} min={1} max={3} step={1} onChange={setLush} format={(v) => ["", "light", "full", "overgrown"][v]} />
    </>
  );

  // poster cache for the painted backdrop
  const skyCache = useRef<{ key: string; markup: string; shapes: Shape[] }>({ key: "", markup: "", shapes: [] });

  const posterScene = (t: number, w: number, h: number): Scene => {
    const s = posterState.current;
    const P = world.paletteFor?.(base, s) ?? base;
    const defs = filterDefs(Math.min(w, h), { wet: world.wet ?? 1 });
    if (!font) return { w, h, bg: P.paper, shapes: [], defs, markup: "" };
    const key = `${world.id}|${w}x${h}|${P.id}|${world.backdropKey?.(s) ?? ""}`;
    if (skyCache.current.key !== key) {
      const shapes = world.backdrop(w, h, P, s);
      skyCache.current = { key, markup: skyMarkup({ sky: shapes }, w, h), shapes };
    }
    const sky = skyCache.current;
    const lay = layoutLine(font, posterText || " ");
    const fit = fitLine(font, lay.width, w, h, { maxH: world.layout.maxH * 0.9, maxW: world.layout.maxW * 0.95 });
    const baseline = h * world.layout.y;
    const letters: GLetter[] = lay.glyphs.map((g, i) => ({ ch: Array.from(posterText)[i] ?? "", glyph: g, x: lay.xs[i], tx: lay.xs[i], seed: ((i + 1) * 0.6180339887 + (posterText.codePointAt(i) ?? 0) * 0.013) % 1, born: -100 }));
    const placed: Placed[] = letters.map((l, i) => ({ l, a: anchorFor(l, i, fit.originX, fit.size, baseline, fit.size) }));
    const env: Env = {
      t,
      w,
      h,
      P,
      state: s,
      still: true,
      motion,
      period: loop,
      energy,
      osc: (k, ph = 0) => Math.sin((2 * Math.PI * k * t) / loop + ph),
      text: textShape(font),
      size: fit.size,
      baseline,
    };
    const f = buildFrame(world, env, placed, font, { origin: fit.originX, size: fit.size, baseline }, lush);
    return {
      w,
      h,
      bg: P.paper,
      shapes: [],
      defs,
      markup: sky.markup + frameMarkup(f, P.dark ? 0.12 : 0.2, w, h),
      paint: async (ctx, scale) => {
        const img = await rasterSky(sky.key, sky.markup, defs, w, h, P.paper).catch(() => null);
        paintFrame(ctx, f, { w, h, scale, paper: P.paper, sky: img, skyShapes: sky.shapes, dark: P.dark });
      },
    };
  };

  const P = world.paletteFor?.(base, posterState.current) ?? base;

  return (
    <div className={`app app--${mode === "poster" ? "poster" : "play"} app--garden`} style={themeVars({ bg: P.paper, ink: P.text, accent: P.b1, accent2: P.leaf, dark: P.dark })}>
      <TopBar current={id} mode={mode} onMode={setMode} />
      {error && <p className="toast" role="alert">{error}</p>}
      {mode !== "poster" ? (
        <GardenPlay
          key={mode}
          world={world}
          canvas={mode === "canvas"}
          base={base}
          font={font}
          motion={motion}
          energy={energy}
          lush={lush}
          onRev={() => setRev((r) => r + 1)}
          rev={rev}
          bottom={
            <>
              <Swatches items={swatches} value={paletteId} onChange={setPaletteId} />
              {mode === "play" && <FontMenu value={fontId} onChange={setFontId} />}
            </>
          }
        >
          <Choices label="Motion" value={motion} onChange={setMotion} options={motions} cols={2} />
          {feel}
        </GardenPlay>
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
          fileName={`${id}-${slug(posterText)}`}
          sceneAt={posterScene}
          canvasMode
        >
          <Section label="Words">
            <input className="field" value={posterText} maxLength={18} onChange={(e) => setPosterText(e.target.value)} aria-label="Words" />
          </Section>
          <Section label="Motion">
            <Choices label="Motion" value={motion} onChange={setMotion} options={motions} />
          </Section>
          <Section label="Feel">{feel}</Section>
          <Section label="Palette">
            <PaletteCards items={swatches} value={paletteId} onChange={setPaletteId} />
          </Section>
          <Section label="Typeface">
            <FontMenu value={fontId} onChange={setFontId} placement="inline" />
          </Section>
        </PosterStudio>
      )}
    </div>
  );
}

function GardenPlay({
  world,
  canvas,
  base,
  font,
  motion,
  energy,
  lush,
  onRev,
  rev,
  bottom,
  children,
}: {
  world: GardenWorld;
  canvas: boolean;
  base: GPalette;
  font: LoadedFont | null;
  motion: Motion;
  energy: number;
  lush: number;
  onRev: () => void;
  rev: number;
  bottom: React.ReactNode;
  children: React.ReactNode;
}) {
  const [stageRef, size] = useSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sky = useRef<{ key: string; markup: string; shapes: Shape[]; img: HTMLImageElement | null }>({ key: "", markup: "", shapes: [], img: null });
  const caretRef = useRef<SVGRectElement>(null);
  const liveRef = useRef<SVGPathElement>(null);
  const state = useRef<GState>(freshState());
  const clock = useRef(0);
  const view = useRef({ size: 0, origin: 0, baseline: 0, targetSize: 0, targetOrigin: 0 });
  const unit = useRef(0);
  const skyKey = useRef("");
  const last = useRef<Scene | null>(null);
  const seeded = useRef(false);
  const [dockOpen, setDockOpen] = useState(true);
  const side = useSide();
  const [drawn, setDrawn] = useState(false);
  const reduced = useReducedMotion();
  void rev;

  useEffect(() => {
    if (window.innerWidth < 860) setDockOpen(false);
  }, []);

  const P = world.paletteFor?.(base, state.current) ?? base;
  const typed = () => state.current.letters.filter((l) => l.dying === undefined && !l.path);
  const strokes = () => state.current.letters.filter((l) => l.dying === undefined && l.path);

  const relayout = (snap = false) => {
    if (!font || !size.w) return;
    const lv = typed();
    const lay = layoutLine(font, lv.map((l) => l.ch).join("") || world.seedWord);
    const inset = dockInset(size.w, dockOpen);
    const fit = fitLine(font, lay.width, size.w - inset, size.h, { maxH: world.layout.maxH, maxW: world.layout.maxW });
    fit.originX += side === "left" ? inset : 0;
    lv.forEach((l, i) => {
      l.tx = lay.xs[i];
      if (snap) l.x = l.tx;
    });
    const v = view.current;
    v.targetSize = fit.size;
    v.targetOrigin = fit.originX;
    v.baseline = size.h * world.layout.y;
    if (snap || !v.size) {
      v.size = fit.size;
      v.origin = fit.originX;
    }
  };

  const placedNow = (): Placed[] => {
    const v = view.current;
    return state.current.letters.map((l, i) => ({ l, a: anchorFor(l, i, v.origin, v.size, v.baseline, unit.current || v.size) }));
  };

  const add = (ch: string) => {
    const s = state.current;
    if (ch === " ") {
      s.breezeAt = clock.current;
      world.onSpace?.(s, clock.current, placedNow().map((p) => p.a), size.w, size.h);
      onRev();
    }
    if (canvas || !font || typed().length >= 18) return;
    const lay = layoutLine(font, typed().map((l) => l.ch).join("") + ch);
    s.letters.push({ ch, glyph: getGlyph(font, ch), x: lay.xs[lay.xs.length - 1], tx: 0, seed: Math.random(), born: clock.current });
    relayout();
  };
  const backspace = () => {
    const s = state.current;
    if (!canvas && world.onBackspace?.(s, clock.current)) return;
    const list = canvas ? strokes() : typed();
    const l = list[list.length - 1];
    if (!l) return;
    l.dying = clock.current;
    relayout();
  };
  const enter = () => {
    world.onEnter?.(state.current, clock.current, placedNow().map((p) => p.a), size.w, size.h);
    relayout();
    onRev();
  };
  const clear = () => {
    const list = canvas ? strokes() : typed();
    list.forEach((l, i) => (l.dying = clock.current + i * 0.03));
    relayout();
  };

  const { input, focusForTouch } = useTyping({ onChar: add, onBackspace: backspace, onEnter: enter }, true);

  const drawing = useDrawing((pts) => {
    if (!unit.current) return;
    const path = resample(pts as XY[], Math.max(4, unit.current * 0.06));
    if (path.length < 2) return;
    const s = state.current;
    s.letters.push({ ch: "", glyph: EMPTY, x: 0, tx: 0, seed: Math.random(), born: clock.current, path });
    if (strokes().length > 40) s.letters.splice(s.letters.findIndex((l) => l.path), 1);
    setDrawn(true);
  }, canvas);

  useEffect(() => {
    if (!font || !size.w) return;
    if (!unit.current) unit.current = Math.min(size.w, size.h) * 0.16;
    if (!seeded.current) {
      seeded.current = true;
      if (!canvas)
        Array.from(world.seedWord).forEach((ch, i) =>
          state.current.letters.push({ ch, glyph: getGlyph(font, ch), x: 0, tx: 0, seed: ((i + 1) * 0.6180339887) % 1, born: 0.2 + i * 0.18 })
        );
    } else state.current.letters.forEach((l) => !l.path && (l.glyph = getGlyph(font, l.ch)));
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
    if (!font || !canvasRef.current || !size.w) return;
    const s = state.current;
    const v = view.current;
    const k = 1 - Math.exp(-dt * 8);
    v.size += (v.targetSize - v.size) * k;
    v.origin += (v.targetOrigin - v.origin) * k;
    s.letters.forEach((l) => (l.x += (l.tx - l.x) * k));
    s.letters = s.letters.filter((l) => l.dying === undefined || t - l.dying < 1.3);
    const Pn = world.paletteFor?.(base, s) ?? base;

    const defs = filterDefs(Math.min(size.w, size.h), { wet: world.wet ?? 1 });
    const key = `${world.id}|${size.w}x${size.h}|${Pn.id}|${world.backdropKey?.(s) ?? ""}|${Pn.paper}`;
    if (sky.current.key !== key) {
      const shapes = world.backdrop(size.w, size.h, Pn, s);
      const markup = skyMarkup({ sky: shapes }, size.w, size.h);
      sky.current = { key, markup, shapes, img: null };
      rasterSky(key, markup, defs, size.w, size.h, Pn.paper)
        .then((img) => sky.current.key === key && (sky.current.img = img))
        .catch(() => {});
    }

    const env: Env = {
      t,
      w: size.w,
      h: size.h,
      P: Pn,
      state: s,
      still: false,
      motion,
      period: AMBIENT,
      energy: reduced ? 0 : energy,
      osc: (kk, ph = 0) => Math.sin((2 * Math.PI * kk * t) / AMBIENT + ph),
      text: textShape(font),
      size: v.size,
      baseline: v.baseline,
    };
    const f: Frame = buildFrame(world, env, placedNow(), font, { origin: v.origin, size: v.size, baseline: v.baseline }, lush);
    const c = canvasRef.current;
    const region = regionFor(placedNow().map((p) => p.a), s.effects.length > 0 || motion === "signature" || world.fullFrame === true, size.w, size.h);
    if (c) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== Math.round(size.w * dpr)) {
        c.width = Math.round(size.w * dpr);
        c.height = Math.round(size.h * dpr);
      }
      paintFrame(c.getContext("2d")!, f, { w: size.w, h: size.h, scale: dpr, paper: Pn.paper, sky: sky.current.img, skyShapes: sky.current.shapes, dark: Pn.dark, region });
    }
    const skyNow = sky.current;
    last.current = {
      w: size.w,
      h: size.h,
      bg: Pn.paper,
      shapes: [],
      defs,
      markup: skyNow.markup + frameMarkup(f, Pn.dark ? 0.12 : 0.2, size.w, size.h),
      paint: async (ctx, scale) => {
        const img = await rasterSky(skyNow.key, skyNow.markup, defs, size.w, size.h, Pn.paper).catch(() => null);
        paintFrame(ctx, f, { w: size.w, h: size.h, scale, paper: Pn.paper, sky: img, skyShapes: skyNow.shapes, dark: Pn.dark });
      },
    };

    if (!canvas) {
      const lv = typed();
      const tail = lv[lv.length - 1];
      const x = tail ? v.origin + (tail.x + tail.glyph.advance) * v.size + v.size * 0.05 : size.w / 2;
      placeCaret(caretRef.current, x, v.baseline - font.capHeight * v.size * 1.1, v.baseline + v.size * 0.14, t, Math.max(2, v.size * 0.022));
    } else if (liveRef.current) {
      const pts = drawing.current.current;
      liveRef.current.setAttribute("d", pts && pts.length > 1 ? `M${pts.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join("L")}` : "");
    }
  });

  const name = () => `${world.id}-${canvas ? "drawing" : slug(typed().map((l) => l.ch).join(""))}`;

  return (
    <>
      <div
        className={`stage ${canvas ? "stage--draw" : ""}`}
        ref={stageRef}
        style={{ background: P.paper }}
        onPointerDown={drawing.handlers.onPointerDown}
        onPointerMove={drawing.handlers.onPointerMove}
        onPointerUp={() => {
          drawing.handlers.onPointerUp?.();
          if (!canvas) focusForTouch();
        }}
        onPointerCancel={drawing.handlers.onPointerCancel}
      >
        <canvas ref={canvasRef} className="stage__canvas" style={{ width: size.w, height: size.h }} role="img" aria-label={world.name} />
        <svg className="stage__svg stage__overlay" width={size.w} height={size.h} viewBox={`0 0 ${size.w || 1} ${size.h || 1}`} aria-hidden>
          {canvas ? (
            <path ref={liveRef} className="live-line" style={{ stroke: P.stem }} />
          ) : (
            <rect ref={caretRef} className="caret" />
          )}
        </svg>
        {canvas && !drawn && <p className="stage__empty">Draw a line. It will grow into a vine.</p>}
        {input}
      </div>

      <Dock title="Motion" open={dockOpen} onToggle={() => setDockOpen((o) => !o)}>
        {children}
      </Dock>

      <footer className="bottombar">
        <Hints items={canvas ? world.canvasHints : world.hints} />
        <div className="bottombar__tools">
          {bottom}
          <button type="button" className="pill" onClick={clear}>
            Clear
          </button>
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

