import type { Metadata } from "next";
import { CosmicApp } from "@/components/CosmicApp";

export const metadata: Metadata = {
  title: "Cosmic Ease",
  description: "Letters as celestial bodies that move on your easing curve. Copy the curve as CSS, Framer Motion, GSAP or an After Effects expression.",
};

export default function Page() {
  return <CosmicApp />;
}
