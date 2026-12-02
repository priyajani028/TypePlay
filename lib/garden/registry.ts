import { butterflies } from "./worlds/butterflies";
import { meadow } from "./worlds/meadow";
import { mushrooms } from "./worlds/mushrooms";
import { night } from "./worlds/night";
import { orchard } from "./worlds/orchard";
import { pond } from "./worlds/pond";
import { sketchbook } from "./worlds/sketchbook";
import type { GardenWorld } from "./world";

export const GARDENS: Record<string, GardenWorld> = { meadow, mushrooms, pond, butterflies, night, sketchbook, orchard };
