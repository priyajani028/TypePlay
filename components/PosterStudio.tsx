"use client";

import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { exportFrames, exportPNG, exportSVG, exportVideo } from "@/lib/export";
import { useFrame, useSize } from "@/lib/hooks";
import { shapesMarkup, type Scene } from "@/lib/scene";
import { Section, Segmented } from "./ui";

export type Format = "1:1" | "4:5" | "9:16" | "16:9";
export const FORMATS: Record<Format, [number, number]> = {
  "1:1": [1080, 1080],
  "4:5": [1080, 1350],
  "9:16": [1080, 1920],
  "16:9": [1920, 1080],
};

type Job = "png" | "svg" | "video" | "frames";

export function PosterStudio({
  title,
  sceneAt,
  loop,
  setLoop,
  fps,
  setFps,
  format,
  setFormat,
  fileName,
  ready,
  timeRef,
  canvasMode = false,
  children,
}: {
  canvasMode?: boolean;
  timeRef?: MutableRefObject<number>;
  title: string;
  sceneAt: (t: number, w: number, h: number) => Scene;
  loop: number;
  setLoop: (v: number) => void;
  fps: number;
  setFps: (v: number) => void;
  format: Format;
  setFormat: (f: Format) => void;
  fileName: string;
  ready: boolean;
  children: ReactNode;
}) {
  const [W, H] = FORMATS[format];
  const [stageRef, stage] = useSize<HTMLDivElement>();
  const svgRef = useRef<SVGSVGElement>(null);
  const bgRef = useRef<SVGRectElement>(null);
  const groupRef = useRef<SVGGElement>(null);
  const defsRef = useRef<SVGDefsElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tRef = useRef(0);
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const [job, setJob] = useState<{ kind: Job; p: number } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const sceneRef = useRef(sceneAt);
  sceneRef.current = sceneAt;

  const painting = useRef(false);
  const render = (t: number) => {
    if (!ready || !groupRef.current) return;
    const sc = sceneRef.current(t, W, H);
    if (sc.paint && canvasRef.current) {
      const c = canvasRef.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const s = (c.clientWidth * dpr) / W || 1;
      if (c.width !== Math.round(W * s)) {
        c.width = Math.round(W * s);
        c.height = Math.round(H * s);
      }
      if (!painting.current) {
        painting.current = true;
        Promise.resolve(sc.paint(c.getContext("2d")!, s)).finally(() => (painting.current = false));
      }
      return;
    }
    groupRef.current.innerHTML = sc.markup ?? shapesMarkup(sc.shapes);
    if (defsRef.current && sc.defs !== undefined && defsRef.current.dataset.v !== sc.defs) {
      defsRef.current.innerHTML = sc.defs;
      defsRef.current.dataset.v = sc.defs;
    }
    bgRef.current?.setAttribute("fill", sc.bg);
  };

  const lastUi = useRef(0);
  useFrame((_, dt) => {
    if (playing) tRef.current = (tRef.current + dt) % loop;
    if (timeRef) timeRef.current = tRef.current;
    render(tRef.current);
    if (performance.now() - lastUi.current > 90) {
      lastUi.current = performance.now();
      setTime(tRef.current);
    }
  });

  useEffect(() => {
    if (tRef.current >= loop) tRef.current = 0;
  }, [loop]);

  const pad = 0;
  const scale = stage.w ? Math.min((stage.w - pad * 2) / W, (stage.h - pad * 2 - 56) / H) : 0;

  async function run(kind: Job) {
    if (job) return;
    setMsg(null);
    const at = (t: number) => sceneRef.current(t, W, H);
    try {
      setJob({ kind, p: 0 });
      if (kind === "png") await exportPNG(at(tRef.current), fileName);
      if (kind === "svg") exportSVG(at(tRef.current), fileName);
      if (kind === "video") {
        const ext = await exportVideo({ sceneAt: at, duration: loop, fps, name: fileName, onProgress: (p) => setJob({ kind, p }) });
        if (ext === "webm") setMsg("Saved as WebM. This browser can't encode MP4.");
      }
      if (kind === "frames") await exportFrames({ sceneAt: at, duration: loop, fps, name: fileName, onProgress: (p) => setJob({ kind, p }) });
    } catch (e) {
      setMsg((e as Error).message || "Export failed. Try a shorter loop or another browser.");
    } finally {
      setJob(null);
    }
  }

  const label = (kind: Job, text: string) => (job?.kind === kind ? `${Math.round(job.p * 100)}%` : text);
  const frames = Math.round(loop * fps);
  const frame = Math.min(frames, Math.floor(time * fps) + 1);

  return (
    <div className="poster">
      <aside className="poster__side">
        <div className="poster__head">
          <h1 className="poster__title">{title}</h1>
          <p className="poster__meta">
            {format}, {loop}s loop at {fps} fps
          </p>
        </div>
        <div className="poster__scroll">
          {children}
          <Section label="Format">
            <Segmented
              size="sm"
              label="Format"
              value={format}
              onChange={setFormat}
              options={(Object.keys(FORMATS) as Format[]).map((f) => ({ id: f, label: f }))}
            />
          </Section>
          <Section label="Loop">
            <div className="row">
              <Segmented
                size="sm"
                label="Loop length"
                value={String(loop)}
                onChange={(v) => setLoop(Number(v))}
                options={["3", "4", "6", "8"].map((v) => ({ id: v, label: `${v}s` }))}
              />
              <Segmented
                size="sm"
                label="Frame rate"
                value={String(fps)}
                onChange={(v) => setFps(Number(v))}
                options={["24", "30", "60"].map((v) => ({ id: v, label: `${v} fps` }))}
              />
            </div>
          </Section>
        </div>
        <div className="poster__export">
          <div className="poster__exportrow">
            <button type="button" className="pill pill--solid" disabled={!ready || !!job} onClick={() => run("video")}>
              {label("video", "Export MP4")}
            </button>
            <button type="button" className="pill" disabled={!ready || !!job} onClick={() => run("frames")}>
              {label("frames", "PNG frames")}
            </button>
          </div>
          <div className="poster__exportrow">
            <button type="button" className="pill" disabled={!ready || !!job} onClick={() => run("png")}>
              {label("png", "PNG")}
            </button>
            <button type="button" className="pill" disabled={!ready || !!job} onClick={() => run("svg")}>
              {label("svg", "SVG")}
            </button>
            <span className="poster__size">
              {W}×{H}
            </span>
          </div>
          {msg && (
            <p className="poster__msg" role="status">
              {msg}
            </p>
          )}
        </div>
      </aside>

      <div className="poster__stage" ref={stageRef}>
        {scale > 0 && (
          <div className="poster__frame-wrap" style={{ width: W * scale }}>
            <div className="poster__frame-box" style={{ width: W * scale, height: H * scale }}>
              <svg ref={svgRef} className="poster__frame" viewBox={`0 0 ${W} ${H}`} width={W * scale} height={H * scale} role="img" aria-label="Poster preview">
                <defs ref={defsRef} />
                <rect ref={bgRef} width={W} height={H} />
                <g ref={groupRef} />
              </svg>
              {canvasMode && <canvas ref={canvasRef} className="poster__canvas" style={{ width: W * scale, height: H * scale }} />}
            </div>
            <div className="transport">
              <button type="button" className="transport__play" aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying((p) => !p)}>
                {playing ? (
                  <svg viewBox="0 0 16 16" aria-hidden>
                    <rect x="3.5" y="2.5" width="3" height="11" rx="1" />
                    <rect x="9.5" y="2.5" width="3" height="11" rx="1" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 16 16" aria-hidden>
                    <path d="M4 2.5v11l9.5-5.5z" />
                  </svg>
                )}
              </button>
              <input
                type="range"
                className="transport__scrub"
                aria-label="Scrub"
                min={0}
                max={loop}
                step={1 / fps}
                value={time}
                onChange={(e) => {
                  setPlaying(false);
                  tRef.current = Number(e.target.value);
                  setTime(tRef.current);
                }}
              />
              <span className="transport__time">
                {time.toFixed(2)}s · {String(frame).padStart(String(frames).length, "0")}/{frames}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
