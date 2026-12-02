"use client";

import Link from "next/link";
import { useMemo, useRef } from "react";
import { makeEase } from "@/lib/bezier";
import { useFont, useFrame, useReducedMotion, useSize } from "@/lib/hooks";
import { getPalette } from "@/lib/palettes";
import { cosmicPosterShapes } from "@/lib/cosmic";
import { shapesMarkup } from "@/lib/scene";
import { getMaterial, squishPosterShapes } from "@/lib/squish";
import { CATALOG } from "@/lib/catalog";

function Preview({ kind }: { kind: "cosmic" | "squish" }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const g = useRef<SVGGElement>(null);
  const reduced = useReducedMotion();
  const { font } = useFont(kind === "cosmic" ? "instrument" : "bricolage");
  const ease = useMemo(() => makeEase([0.65, 0, 0.35, 1]), []);
  const palette = getPalette(kind === "cosmic" ? "nebula" : "inkwell");

  useFrame((t) => {
    if (!font || !g.current || !size.w) return;
    const time = reduced ? 0.4 : t;
    const shapes =
      kind === "cosmic"
        ? cosmicPosterShapes(
            { text: "stellar", w: size.w, h: size.h, palette, font, behavior: "orbit", ease, amp: 1, stagger: 0.06, loop: 6, sky: true },
            time % 6
          )
        : squishPosterShapes(
            { text: "squish", w: size.w, h: size.h, palette, font, material: getMaterial("jelly"), preset: "bounce", loop: 4, intensity: 1.1 },
            time % 4
          );
    g.current.innerHTML = shapesMarkup(shapes);
  });

  return (
    <div className="tile__stage" ref={ref} style={{ background: palette.bg }} aria-hidden>
      <svg width={size.w} height={size.h} viewBox={`0 0 ${size.w || 1} ${size.h || 1}`}>
        <g ref={g} />
      </svg>
    </div>
  );
}

export function Home() {
  return (
    <main className="home">
      <header className="home__head">
        <span className="wordmark">Typeplay</span>
        <p className="home__lede">Type toys for graphic and motion designers. Play with the letters, then take the loop with you.</p>
      </header>

      <div className="home__tiles">
        <Link href="/cosmic" className="tile tile--cosmic">
          <Preview kind="cosmic" />
          <div className="tile__body">
            <h2 className="tile__title">Cosmic Ease</h2>
            <p className="tile__desc">
              Letters as celestial bodies on your easing curve. Copy the curve as CSS, Framer Motion, GSAP or After Effects.
            </p>
            <span className="pill pill--solid tile__cta">Open Cosmic Ease</span>
          </div>
        </Link>

        <Link href="/squish" className="tile tile--squish">
          <Preview kind="squish" />
          <div className="tile__body">
            <h2 className="tile__title">Squishy Type</h2>
            <p className="tile__desc">
              Letters made of jelly, rubber, taffy or clay. Grab one and stretch it, then loop the squish as an MP4, a PNG sequence or an SVG.
            </p>
            <span className="pill pill--solid tile__cta">Open Squishy Type</span>
          </div>
        </Link>
      </div>

      <section className="gardens" aria-labelledby="gardens-title">
        <div className="gardens__head">
          <h2 id="gardens-title" className="gardens__title">Gardens</h2>
          <p className="gardens__lede">Illustrated worlds that grow as you type. Every letter plants something; Space, Backspace and Enter each do something different.</p>
        </div>
        <div className="gardens__grid">
          {CATALOG.filter((c) => c.group === "garden").map((c) => (
            <Link key={c.id} href={c.href} className="gcard">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/previews/${c.id}.webp`} alt="" width={800} height={600} loading="lazy" className="gcard__img" />
              <span className="gcard__name">{c.name}</span>
              <span className="gcard__line">{c.line}</span>
            </Link>
          ))}
        </div>
      </section>

      <footer className="home__foot">
        <span>Runs entirely in your browser. Nothing you type leaves the page.</span>
      </footer>
    </main>
  );
}
