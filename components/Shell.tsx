"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CATALOG } from "@/lib/catalog";
import { setSide, useSide } from "@/lib/hooks";
import { Segmented } from "./ui";

export type Mode = "play" | "canvas" | "poster";

export function themeVars(p: { bg: string; ink: string; accent: string; accent2: string; dark: boolean }): CSSProperties {
  return {
    ["--bg" as string]: p.bg,
    ["--ink" as string]: p.ink,
    ["--accent" as string]: p.accent,
    ["--accent2" as string]: p.accent2,
    colorScheme: p.dark ? "dark" : "light",
  };
}

const MODE_LABEL: Record<Mode, string> = { play: "Play", canvas: "Draw", poster: "Studio" };

export function TopBar({
  current,
  mode,
  onMode,
  modes = ["play", "canvas", "poster"],
}: {
  current: string;
  mode?: Mode;
  onMode?: (m: Mode) => void;
  modes?: Mode[];
}) {
  return (
    <header className="topbar">
      <div className="topbar__left">
        <Link href="/" className="wordmark" aria-label="Typeplay home">
          Typeplay
        </Link>
        <WorldMenu current={current} />
      </div>
      <div className="topbar__right">
        <SideSwitch />
        {mode && onMode && modes.length > 1 && (
          <Segmented label="Mode" value={mode} onChange={onMode} options={modes.map((m) => ({ id: m, label: MODE_LABEL[m] }))} />
        )}
      </div>
    </header>
  );
}

function WorldMenu({ current }: { current: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const entry = CATALOG.find((c) => c.id === current) ?? CATALOG[0];
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);
  const group = (g: "instrument" | "garden", title: string) => (
    <div className="wmenu__group">
      <p className="wmenu__title">{title}</p>
      {CATALOG.filter((c) => c.group === g).map((c) => (
        <Link key={c.id} href={c.href} className="wmenu__item" aria-current={c.id === current ? "page" : undefined} onClick={() => setOpen(false)}>
          <span className="wmenu__name">{c.name}</span>
          <span className="wmenu__line">{c.line}</span>
        </Link>
      ))}
    </div>
  );
  return (
    <div className="wmenu" ref={box}>
      <button type="button" className="pill wmenu__btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {entry.name}
        <svg viewBox="0 0 12 12" aria-hidden className="wmenu__chev">
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
      {open && (
        <div className="wmenu__panel">
          {group("instrument", "Instruments")}
          {group("garden", "Gardens")}
        </div>
      )}
    </div>
  );
}

/** Moves and blinks the typing caret. Kept out of exports on purpose. */
export function placeCaret(el: SVGRectElement | null, x: number, top: number, bottom: number, t: number, width: number, visible = true) {
  if (!el) return;
  const on = visible && Math.floor(t * 1.8) % 2 === 0;
  el.setAttribute("x", (x - width / 2).toFixed(1));
  el.setAttribute("y", top.toFixed(1));
  el.setAttribute("width", width.toFixed(1));
  el.setAttribute("height", Math.max(0, bottom - top).toFixed(1));
  el.style.opacity = on ? "1" : "0";
}

/** Collects pointer strokes on a stage. */
export function useDrawing(onStroke: (pts: [number, number][]) => void, enabled: boolean) {
  const pts = useRef<[number, number][] | null>(null);
  const cb = useRef(onStroke);
  cb.current = onStroke;
  const pos = (e: React.PointerEvent): [number, number] => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const handlers = enabled
    ? {
        onPointerDown: (e: React.PointerEvent) => {
          if (e.button !== 0) return;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          pts.current = [pos(e)];
        },
        onPointerMove: (e: React.PointerEvent) => {
          if (!pts.current) return;
          const p = pos(e);
          const last = pts.current[pts.current.length - 1];
          if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 1.5) pts.current.push(p);
        },
        onPointerUp: () => {
          if (pts.current) cb.current(pts.current);
          pts.current = null;
        },
        onPointerCancel: () => {
          pts.current = null;
        },
      }
    : {};
  return { handlers, current: pts };
}

/** Moves the control panel between the left and right edge. Remembered across visits. */
function SideSwitch() {
  const side = useSide();
  const next = side === "left" ? "right" : "left";
  return (
    <button
      type="button"
      className="pill sideswitch"
      aria-label={`Move controls to the ${next}`}
      title={`Move controls to the ${next}`}
      onClick={() => setSide(next)}
    >
      <svg viewBox="0 0 20 14" aria-hidden>
        <rect x="0.75" y="0.75" width="18.5" height="12.5" rx="3" />
        <rect className="sideswitch__panel" x={side === "left" ? 2.5 : 12.5} y="2.5" width="5" height="9" rx="1.5" />
      </svg>
    </button>
  );
}

/** Keys we draw as small keycaps in front of their lowercase hint. */
const KEYCAPS: [RegExp, string, string][] = [
  [/^backspace\s+/, "⌫", "Backspace"],
  [/^space\s+/, "␣", "Space"],
  [/^enter\s+/, "↵", "Enter"],
  [/^type\s+/, "Aa", "Type"],
  [/^draw\s+/, "✎", "Draw"],
  [/^drag\s+/, "⇲", "Drag"],
];

export function Hints({ items }: { items: string[] }) {
  return (
    <ul className="hints" aria-label="Keyboard">
      {items.map((h) => {
        const k = KEYCAPS.find(([re]) => re.test(h));
        return (
          <li key={h}>
            {k && (
              <kbd className="keycap" aria-label={k[2]} title={k[2]}>
                {k[1]}
              </kbd>
            )}
            <span>{k && k[1] !== "Aa" && k[1] !== "✎" && k[1] !== "⇲" ? h.replace(k[0], "") : h}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Horizontal room the open dock takes on wide screens, so the letters centre beside it. */
export function dockInset(w: number, open: boolean) {
  return open && w >= 1000 ? 332 : 0;
}

/** How far to shift the letters right: only when the dock sits on the left. */
export function dockShift(w: number, open: boolean, side: "left" | "right") {
  return side === "left" ? dockInset(w, open) : 0;
}

export function Dock({ title, children, open, onToggle }: { title: string; children: ReactNode; open: boolean; onToggle: () => void }) {
  return (
    <aside className={`dock ${open ? "is-open" : ""}`} aria-label={title}>
      <button type="button" className="dock__toggle" aria-expanded={open} onClick={onToggle}>
        <span>{title}</span>
        <span aria-hidden className="dock__chev">{open ? "–" : "+"}</span>
      </button>
      {open && <div className="dock__body">{children}</div>}
    </aside>
  );
}

/** Captures typing anywhere on the page, plus a hidden input for touch keyboards. */
export function useTyping(
  handlers: { onChar: (c: string) => void; onBackspace: () => void; onEnter: () => void },
  enabled: boolean
) {
  const h = useRef(handlers);
  h.current = handlers;
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const tag = t?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || t?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const onControl = tag === "BUTTON" || tag === "A" || t?.getAttribute("role") === "slider";
      if (e.key === "Backspace") {
        e.preventDefault();
        h.current.onBackspace();
      } else if (e.key === "Enter") {
        if (onControl) return;
        e.preventDefault();
        h.current.onEnter();
      } else if (e.key.length === 1) {
        if (e.key === " " && onControl) return;
        e.preventDefault();
        h.current.onChar(e.key);
      }
    };
    // After a mouse or touch click on a control, hand the keyboard back to the stage,
    // so Space and Enter keep playing instead of re-pressing the button.
    const onUp = (e: PointerEvent) => {
      if (e.pointerType === "") return;
      const el = (e.target as HTMLElement | null)?.closest("button, a, [role=radio], [role=option]") as HTMLElement | null;
      if (el && !el.closest(".poster__side")) setTimeout(() => el.blur(), 0);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerup", onUp);
    };
  }, [enabled]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el || !enabled) return;
    const onBefore = (e: InputEvent) => {
      if (e.inputType === "insertText" && e.data) {
        e.preventDefault();
        Array.from(e.data).forEach((c) => h.current.onChar(c));
      } else if (e.inputType === "deleteContentBackward") {
        e.preventDefault();
        h.current.onBackspace();
      } else if (e.inputType === "insertLineBreak" || e.inputType === "insertParagraph") {
        e.preventDefault();
        h.current.onEnter();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        h.current.onEnter();
      }
    };
    const onInput = () => {
      // Composition fallbacks (some Android keyboards) land here.
      if (el.value) {
        Array.from(el.value).forEach((c) => h.current.onChar(c));
        el.value = "";
      }
    };
    el.addEventListener("beforeinput", onBefore);
    el.addEventListener("keydown", onKeyDown);
    el.addEventListener("input", onInput);
    return () => {
      el.removeEventListener("beforeinput", onBefore);
      el.removeEventListener("keydown", onKeyDown);
      el.removeEventListener("input", onInput);
    };
  }, [enabled]);

  const focusForTouch = () => {
    if (window.matchMedia("(pointer: coarse)").matches) inputRef.current?.focus();
  };

  const input = (
    <input
      ref={inputRef}
      className="sr-input"
      aria-label="Type letters"
      autoCapitalize="off"
      autoCorrect="off"
      autoComplete="off"
      spellCheck={false}
      enterKeyHint="done"
      defaultValue=""
    />
  );

  return { input, focusForTouch };
}
