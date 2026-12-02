import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import { zipSync } from "fflate";
import { drawScene, paintScene, sceneToSVG, type Scene } from "./scene";

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function slug(text: string) {
  const s = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return s || "typeplay";
}

export function exportSVG(scene: Scene, name: string) {
  downloadBlob(new Blob([sceneToSVG(scene)], { type: "image/svg+xml" }), `${name}.svg`);
}

function canvasFor(scene: Scene, scale: number) {
  const c = document.createElement("canvas");
  c.width = Math.round(scene.w * scale);
  c.height = Math.round(scene.h * scale);
  return c;
}

function toBlob(c: HTMLCanvasElement, type = "image/png"): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't encode the image."))), type));
}

export async function exportPNG(scene: Scene, name: string, scale = 1) {
  const c = canvasFor(scene, scale);
  await paintScene(c.getContext("2d")!, scene, scale);
  downloadBlob(await toBlob(c), `${name}.png`);
}

export interface LoopSpec {
  sceneAt: (t: number) => Scene;
  duration: number;
  fps: number;
  name: string;
  onProgress?: (p: number) => void;
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
const tick = () => new Promise((r) => setTimeout(r, 0));

/** Renders the loop frame by frame. MP4 (H.264) where WebCodecs exists, WebM otherwise. */
export async function exportVideo({ sceneAt, duration, fps, name, onProgress }: LoopSpec): Promise<"mp4" | "webm"> {
  const first = sceneAt(0);
  const width = even(first.w);
  const height = even(first.h);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const sx = width / first.w;
  const frames = Math.round(duration * fps);

  const config: VideoEncoderConfig = {
    codec: "avc1.640033",
    width,
    height,
    bitrate: 12_000_000,
    framerate: fps,
  };
  const canMp4 =
    typeof window !== "undefined" &&
    "VideoEncoder" in window &&
    (await VideoEncoder.isConfigSupported(config).then((r) => !!r.supported).catch(() => false));

  if (canMp4) {
    const muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: { codec: "avc", width, height, frameRate: fps },
      fastStart: "in-memory",
    });
    let failure: unknown = null;
    const encoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (e) => {
        failure = e;
      },
    });
    encoder.configure(config);
    for (let i = 0; i < frames; i++) {
      if (failure) throw failure;
      await paintScene(ctx, sceneAt(i / fps), sx);
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: i % fps === 0 });
      frame.close();
      onProgress?.((i + 1) / frames);
      while (encoder.encodeQueueSize > 8) await tick();
      if (i % 4 === 0) await tick();
    }
    await encoder.flush();
    encoder.close();
    muxer.finalize();
    downloadBlob(new Blob([muxer.target.buffer], { type: "video/mp4" }), `${name}.mp4`);
    return "mp4";
  }

  // Fallback: record in real time.
  const stream = canvas.captureStream(fps);
  const mime = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m));
  if (!mime) throw new Error("This browser can't record video. Try Chrome, Edge or Safari 17+.");
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 12_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));
  rec.start();
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const loop = () => {
      const t = (performance.now() - start) / 1000;
      if (t >= duration) return resolve();
      const sc = sceneAt(t);
      if (sc.markup || sc.defs || sc.paint) paintScene(ctx, sc, sx).finally(() => requestAnimationFrame(loop));
      else {
        drawScene(ctx, sc, sx);
        requestAnimationFrame(loop);
      }
      onProgress?.(t / duration);
    };
    loop();
  });
  rec.stop();
  await done;
  downloadBlob(new Blob(chunks, { type: "video/webm" }), `${name}.webm`);
  return "webm";
}

/** Zip of numbered PNG frames, for After Effects image-sequence import. */
export async function exportFrames({ sceneAt, duration, fps, name, onProgress }: LoopSpec) {
  const first = sceneAt(0);
  const c = canvasFor(first, 1);
  const ctx = c.getContext("2d")!;
  const frames = Math.round(duration * fps);
  const files: Record<string, Uint8Array> = {};
  const pad = String(frames).length;
  for (let i = 0; i < frames; i++) {
    await paintScene(ctx, sceneAt(i / fps), 1);
    const blob = await toBlob(c);
    files[`${name}_${String(i).padStart(Math.max(4, pad), "0")}.png`] = new Uint8Array(await blob.arrayBuffer());
    onProgress?.((i + 1) / frames);
  }
  const zipped = zipSync(files, { level: 0 });
  downloadBlob(new Blob([zipped as BlobPart], { type: "application/zip" }), `${name}-frames.zip`);
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}
