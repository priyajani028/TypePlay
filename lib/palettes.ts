export interface Palette {
  id: string;
  name: string;
  bg: string;
  ink: string;
  accent: string;
  accent2: string;
  dark: boolean;
}

export const PALETTES: Palette[] = [
  { id: "nebula", name: "Nebula", bg: "#0A0720", ink: "#EFE9FF", accent: "#FF8AD8", accent2: "#7FE3FF", dark: true },
  { id: "eclipse", name: "Eclipse", bg: "#000000", ink: "#F3E6CC", accent: "#FFB347", accent2: "#FF5A3C", dark: true },
  { id: "aurora", name: "Aurora", bg: "#04201C", ink: "#E6FFF5", accent: "#7CFFB8", accent2: "#B9A6FF", dark: true },
  { id: "inkwell", name: "Inkwell", bg: "#000000", ink: "#F6F2E9", accent: "#FF4D2E", accent2: "#4B5BFF", dark: true },
  { id: "newsprint", name: "Newsprint", bg: "#EEE7DA", ink: "#121212", accent: "#F0532D", accent2: "#1F2A8F", dark: false },
  { id: "cobalt", name: "Cobalt", bg: "#1A2BB8", ink: "#F7F1E6", accent: "#FFB3C7", accent2: "#FFD84D", dark: true },
  { id: "pistachio", name: "Pistachio", bg: "#CFE3B4", ink: "#14301F", accent: "#FF5B3A", accent2: "#14301F", dark: false },
  { id: "bubblegum", name: "Bubblegum", bg: "#FFC7D9", ink: "#3A0820", accent: "#E6202F", accent2: "#5B2BE0", dark: false },
  { id: "aubergine", name: "Aubergine", bg: "#2B0F2E", ink: "#FBE9D7", accent: "#FF8A3D", accent2: "#B794FF", dark: true },
  { id: "butter", name: "Butter", bg: "#F6DE7A", ink: "#1C1A14", accent: "#E3361F", accent2: "#1E46C7", dark: false },
  { id: "concrete", name: "Concrete", bg: "#D9D9D6", ink: "#0A0A0A", accent: "#0A0A0A", accent2: "#7A7A76", dark: false },
];

export function getPalette(id: string): Palette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0];
}
