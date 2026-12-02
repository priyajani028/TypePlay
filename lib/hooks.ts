"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getFontList, getServerFontList, loadFont, subscribeFonts, type LoadedFont } from "./fonts";

/** useState that survives reloads via localStorage. No server involved. */
export function usePersistent<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const ready = useRef(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`typeplay:${key}`);
      if (raw !== null) setValue(JSON.parse(raw));
    } catch {}
    ready.current = true;
  }, [key]);
  useEffect(() => {
    if (!ready.current) return;
    try {
      localStorage.setItem(`typeplay:${key}`, JSON.stringify(value));
    } catch {}
  }, [key, value]);
  return [value, setValue] as const;
}

export function useFontList() {
  return useSyncExternalStore(subscribeFonts, getFontList, getServerFontList);
}

export function useFont(id: string) {
  const [font, setFont] = useState<LoadedFont | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    loadFont(id)
      .then((f) => alive && (setFont(f), setError(null)))
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [id]);
  return { font, error };
}

/** Calls fn every animation frame with (seconds since mount, dt). */
export function useFrame(fn: (t: number, dt: number) => void, active = true) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = performance.now();
    const start = last;
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      ref.current((now - start) / 1000, dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}

export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const r = e.contentRect;
      setSize({ w: Math.round(r.width), h: Math.round(r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/* ---------- Which side the controls sit on (shared by every instrument) ---------- */

export type Side = "left" | "right";
const sideListeners = new Set<() => void>();
let side: Side = "left";
let sideLoaded = false;

function readSide() {
  if (sideLoaded || typeof window === "undefined") return;
  sideLoaded = true;
  try {
    const raw = localStorage.getItem("typeplay:side");
    if (raw === '"right"') side = "right";
  } catch {}
  document.documentElement.dataset.side = side;
}

export function setSide(next: Side) {
  side = next;
  try {
    localStorage.setItem("typeplay:side", JSON.stringify(next));
  } catch {}
  document.documentElement.dataset.side = next;
  sideListeners.forEach((f) => f());
}

export function useSide(): Side {
  return useSyncExternalStore(
    (fn) => {
      readSide();
      sideListeners.add(fn);
      return () => {
        sideListeners.delete(fn);
      };
    },
    () => (readSide(), side),
    () => "left"
  );
}
