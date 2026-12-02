import type { Metadata, Viewport } from "next";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource/dm-mono/400.css";
import "@fontsource/dm-mono/500.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Typeplay", template: "%s · Typeplay" },
  description: "Two type toys for graphic and motion designers: Cosmic Ease and Squishy Type. Play, then export PNG, SVG, MP4 or PNG frames.",
  openGraph: {
    title: "Typeplay",
    description: "Letters that orbit on your easing curve, and letters made of jelly.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#000000",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
