"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { PALETTES } from "@/lib/palettes";
import { addCustomFont, BUILTIN_FONTS, faceFamily, loadFont } from "@/lib/fonts";
import { useFontList } from "@/lib/hooks";
import { copyText } from "@/lib/export";

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  size = "md",
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md";
}) {
  return (
    <div className={`seg seg--${size}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          className="seg__btn"
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export interface SwatchItem {
  id: string;
  name: string;
  bg: string;
  ink: string;
  accent: string;
  accent2: string;
}

export function Swatches({ value, onChange, items = PALETTES }: { value: string; onChange: (id: string) => void; items?: SwatchItem[] }) {
  return (
    <div className="swatches" role="radiogroup" aria-label="Palette">
      {items.map((p) => (
        <button
          key={p.id}
          type="button"
          role="radio"
          aria-checked={value === p.id}
          aria-label={p.name}
          title={p.name}
          className="swatch"
          style={{ background: p.bg }}
          onClick={() => onChange(p.id)}
        >
          <span className="swatch__dot" style={{ background: p.accent }} />
        </button>
      ))}
    </div>
  );
}

export function PaletteCards({ value, onChange, items = PALETTES }: { value: string; onChange: (id: string) => void; items?: SwatchItem[] }) {
  return (
    <div className="pcards" role="radiogroup" aria-label="Palette">
      {items.map((p: SwatchItem) => (
        <button
          key={p.id}
          type="button"
          role="radio"
          aria-checked={value === p.id}
          className="pcard"
          onClick={() => onChange(p.id)}
        >
          <span className="pcard__chip" style={{ background: p.bg, color: p.ink }}>
            <span className="pcard__dots">
              <i style={{ background: p.accent }} />
              <i style={{ background: p.accent2 }} />
            </span>
            <span className="pcard__aa">Aa</span>
          </span>
          <span className="pcard__name">{p.name}</span>
        </button>
      ))}
    </div>
  );
}

export function FontMenu({ value, onChange, placement = "up" }: { value: string; onChange: (id: string) => void; placement?: "up" | "down" | "inline" }) {
  const fonts = useFontList();
  const [open, setOpen] = useState(placement === "inline");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const current = fonts.find((f) => f.id === value) ?? fonts[0];

  useEffect(() => {
    BUILTIN_FONTS.forEach((f) => loadFont(f.id).catch(() => {}));
  }, []);

  useEffect(() => {
    if (!open || placement === "inline") return;
    const close = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open, placement]);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const f = await addCustomFont(file);
      onChange(f.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const list = (
    <div className={`fontlist ${placement === "inline" ? "fontlist--inline" : `fontlist--${placement}`}`} role="listbox" aria-label="Typeface">
      {fonts.map((f) => (
        <button
          key={f.id}
          type="button"
          role="option"
          aria-selected={f.id === value}
          className="fontlist__item"
          onClick={() => {
            onChange(f.id);
            if (placement !== "inline") setOpen(false);
          }}
        >
          <span className="fontlist__sample" style={{ fontFamily: faceFamily(f.id) }}>
            Ag
          </span>
          <span className="fontlist__name">{f.name}</span>
        </button>
      ))}
      <button type="button" className="fontlist__upload" onClick={() => fileRef.current?.click()} disabled={busy}>
        {busy ? "Reading font…" : "Upload a font (.ttf, .otf, .woff)"}
      </button>
      {error && <p className="fontlist__error" role="alert">{error}</p>}
      <input
        ref={fileRef}
        type="file"
        accept=".ttf,.otf,.woff,font/ttf,font/otf,font/woff"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload(f);
          e.target.value = "";
        }}
      />
    </div>
  );

  if (placement === "inline") return list;

  return (
    <div className="fontmenu" ref={boxRef}>
      <button type="button" className="pill" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span style={{ fontFamily: faceFamily(current.id) }} className="fontmenu__aa">
          Aa
        </span>
        {current.name}
      </button>
      {open && list}
    </div>
  );
}

export function CopyButton({ text, label, className = "pill pill--sm" }: { text: string; label: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        if (await copyText(text)) {
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        }
      }}
      aria-live="polite"
    >
      {done ? "Copied" : label}
    </button>
  );
}

export function Section({ label, children, aside }: { label: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="psec">
      <div className="psec__head">
        <h3 className="psec__label">{label}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format = (v) => v.toFixed(2),
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  return (
    <label className="slider">
      <span className="slider__top">
        <span>{label}</span>
        <output>{format(value)}</output>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export function Choices<T extends string>({
  value,
  options,
  onChange,
  label,
  cols = 2,
}: {
  value: T;
  options: { id: T; name: string; note: string }[];
  onChange: (v: T) => void;
  label: string;
  cols?: number;
}) {
  return (
    <div className="choices" role="radiogroup" aria-label={label} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} className="choice" onClick={() => onChange(o.id)}>
          <span className="choice__name">{o.name}</span>
          <span className="choice__note">{o.note}</span>
        </button>
      ))}
    </div>
  );
}
