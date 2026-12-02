/** Every page in Typeplay, for menus and the home page. No heavy imports here. */
export interface CatalogEntry {
  id: string;
  href: string;
  name: string;
  line: string;
  group: "instrument" | "garden";
}

export const CATALOG: CatalogEntry[] = [
  { id: "cosmic", href: "/cosmic", name: "Cosmic Ease", line: "Letters as celestial bodies on your easing curve", group: "instrument" },
  { id: "squish", href: "/squish", name: "Squishy Type", line: "Letters made of jelly, rubber, taffy or clay", group: "instrument" },
  { id: "meadow", href: "/garden/meadow", name: "The Secret Meadow", line: "Wildflowers in pencil and watercolour", group: "garden" },
  { id: "mushrooms", href: "/garden/mushrooms", name: "The Little Mushroom Forest", line: "Mushrooms, moss and storybook trees", group: "garden" },
  { id: "pond", href: "/garden/pond", name: "The Floating Garden", line: "Lily pads and blossoms on a quiet pond", group: "garden" },
  { id: "butterflies", href: "/garden/butterflies", name: "The Butterfly Conservatory", line: "A butterfly or moth for every key", group: "garden" },
  { id: "night", href: "/garden/night", name: "The Secret Garden at Night", line: "Night blooms, fireflies and a rising moon", group: "garden" },
  { id: "sketchbook", href: "/garden/sketchbook", name: "The Botanical Sketchbook", line: "Specimen plates drawn as you type", group: "garden" },
  { id: "orchard", href: "/garden/orchard", name: "The Orchard", line: "Fruit trees through four seasons", group: "garden" },
];

export const GARDEN_IDS = CATALOG.filter((c) => c.group === "garden").map((c) => c.id);
