import type { XY } from "../scene";

export interface Species {
  name: string;
  base: string;
  edge: string;
  mark: string;
  pattern: "eyespot" | "bands" | "veins" | "spots" | "plain" | "moth";
  tails: boolean;
  /** wing shape: 0 rounded, 1 pointed, 2 broad moth */
  shape: 0 | 1 | 2;
}

export const SPECIES: Species[] = [
  { name: "Morpho", base: "#8FB4E8", edge: "#2F3B6B", mark: "#E9F0FB", pattern: "plain", tails: false, shape: 1 },
  { name: "Monarch", base: "#F0A15E", edge: "#3A2A22", mark: "#FBF2E6", pattern: "veins", tails: false, shape: 1 },
  { name: "Swallowtail", base: "#F3DC8C", edge: "#3A332A", mark: "#9CC0E0", pattern: "bands", tails: true, shape: 1 },
  { name: "Cabbage white", base: "#F6F1E6", edge: "#7D7A72", mark: "#4A4743", pattern: "spots", tails: false, shape: 0 },
  { name: "Peacock", base: "#C9706B", edge: "#4A2E33", mark: "#9FB8D9", pattern: "eyespot", tails: false, shape: 0 },
  { name: "Luna moth", base: "#C8E3B8", edge: "#8AA57A", mark: "#E9C88C", pattern: "eyespot", tails: true, shape: 2 },
  { name: "Atlas moth", base: "#D8A27F", edge: "#6B4A3A", mark: "#F4E3CF", pattern: "moth", tails: false, shape: 2 },
  { name: "Brimstone", base: "#EFE39A", edge: "#A9A060", mark: "#E59B5A", pattern: "spots", tails: false, shape: 1 },
  { name: "Glasswing", base: "#E8E3EE", edge: "#5E4A63", mark: "#F0B4A8", pattern: "plain", tails: false, shape: 1 },
  { name: "Blue morpho", base: "#9FC9E6", edge: "#24425E", mark: "#F5F0E4", pattern: "spots", tails: false, shape: 0 },
  { name: "Painted lady", base: "#F2B48A", edge: "#4B3326", mark: "#FFF6EA", pattern: "bands", tails: false, shape: 1 },
  { name: "Rosy maple", base: "#F3B6C8", edge: "#E9D56B", mark: "#F8E9A0", pattern: "moth", tails: false, shape: 2 },
];

export function wingShape(shape: number, fore: boolean, s: number): XY[] {
  // right-side wing, root at (0,0), drawn upward/rightward; mirrored for left
  if (fore) {
    if (shape === 1)
      return [
        [0, 0],
        [0.25 * s, -0.55 * s],
        [0.8 * s, -0.95 * s],
        [1.05 * s, -0.8 * s],
        [0.95 * s, -0.35 * s],
        [0.55 * s, -0.05 * s],
      ];
    if (shape === 2)
      return [
        [0, 0],
        [0.3 * s, -0.6 * s],
        [0.95 * s, -0.85 * s],
        [1.1 * s, -0.55 * s],
        [0.85 * s, -0.15 * s],
        [0.45 * s, 0.02 * s],
      ];
    return [
      [0, 0],
      [0.2 * s, -0.6 * s],
      [0.7 * s, -0.85 * s],
      [0.95 * s, -0.55 * s],
      [0.75 * s, -0.12 * s],
      [0.4 * s, 0.02 * s],
    ];
  }
  if (shape === 2)
    return [
      [0, 0.02 * s],
      [0.6 * s, 0.05 * s],
      [0.85 * s, 0.35 * s],
      [0.6 * s, 0.7 * s],
      [0.2 * s, 0.6 * s],
    ];
  return [
    [0, 0.02 * s],
    [0.5 * s, 0.05 * s],
    [0.72 * s, 0.35 * s],
    [0.5 * s, 0.68 * s],
    [0.15 * s, 0.5 * s],
  ];
}
