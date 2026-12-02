# Typeplay

Type toys for graphic and motion designers: two instruments and seven illustrated gardens. Everything runs in the browser: there's no database, no API and no tracking. Settings are saved to `localStorage`.

- **Cosmic Ease** (`/cosmic`): letters as small celestial bodies that move on your easing curve. Moons orbit them, comets run along their outlines, stardust breathes out and back, letters levitate over their reflection, or stars gather into the letterforms. Copy the curve as CSS, Framer Motion, GSAP or an After Effects expression.
- **Squishy Type** (`/squish`): soft-body letters made of jelly, rubber, taffy or clay. Grab and stretch them, flick across them, then make a looping poster.

Each instrument has three modes:

| Play | Draw | Studio |
| --- | --- | --- |
| Type, then play with the letters live | Draw anything; your strokes get the same treatment as letters | A fixed frame that loops exactly |
| Palette swatches, typeface menu, custom font upload | Brush size; Backspace removes the last stroke | Motion presets, palette, typeface, format (1:1, 4:5, 9:16, 16:9), loop length, fps |
| Export PNG (2×) and SVG | Export PNG (2×) and SVG | Export MP4 (H.264), PNG frames (.zip), PNG and SVG, plus a scrubber |

### Gardens (`/garden/<world>`)

Seven illustrated worlds that grow around your letters. They work like the instruments: **Play** (type), **Draw** (draw a line and it grows into that world's vine, with leaves and blooms along it) and **Studio** (a seamless loop with MP4, PNG-frame, PNG and SVG export). Each garden has painted and plain palettes, a typeface menu, Energy and Lushness sliders, and five motions: **Lullaby**, **Rise & rest**, **Zephyr**, **Daybreak** and the world's own signature motion.

The look is hand-made: vines weave over and under the letters, and every bloom and leaf carries drawn line work. Watercolour fills get pigment edges and granulation, backdrops are painted through an SVG watercolour filter, and there's paper grain on everything. Live view and PNG/MP4 export render on canvas for speed; SVG export keeps the full SVG filters.

| Garden | A letter grows… | Signature motion | Space | Backspace | Enter |
| --- | --- | --- | --- | --- | --- |
| The Secret Meadow (`meadow`) | wildflowers, daisies, thistles, poppies, roses (in Rose palettes) | Visitors | a breeze of petals | the latest withers | butterflies arrive |
| The Little Mushroom Forest (`mushrooms`) | toadstools, moss, ferns, ivy, berries | Spores & snail | spores rise | removes the latest growth | a new tree grows |
| The Floating Garden (`pond`) | lily pads, water lilies, rising blooms, a rippling reflection | Ripples & dragonfly | ripples | removes the latest | petals drift across |
| The Butterfly Conservatory (`butterflies`) | a butterfly or moth (12 species) on a flowering vine | Flutter | they flutter | the latest folds its wings | the flock is released |
| The Secret Garden at Night (`night`) | moonflowers, jasmine, white roses, fireflies | Fireflies | fireflies scatter | the latest light dims | the moon rises (again to set it) |
| The Botanical Sketchbook (`sketchbook`) | a pen-and-ink specimen with figure labels | Redraw | changes style (graphite, sepia, watercolour, cyanotype) | erases the latest | turns to a fresh page |
| The Orchard (`orchard`) | a fruit tree with blossom, leaves and fruit | Falling petals | shakes the trees | drops the latest fruit (summer and autumn) | changes the season |

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start   # production
```

Requires Node 18.18+. Deploys to Vercel as-is (all routes are static).

## Keys

| | Cosmic Ease | Squishy Type |
| --- | --- | --- |
| Any letter | ignites a new letter from stardust | drops a new letter |
| Space | sends a pulse through the word | everyone bounces |
| Backspace | last letter dissolves | last letter flattens |
| Enter | clears | clears |
| Mouse | your cursor bends the starlight | drag to stretch, flick to nudge |

On phones, tap the stage to bring up the keyboard.

## How it works

- Fonts are parsed with `opentype.js`, so every letter is a real vector outline. Exported SVGs contain outlined paths, so there are no font dependencies.
- Both tools produce a list of path shapes per frame (`lib/scene.ts`). The same shapes render to the live SVG, to the canvas for PNG/video, and to the SVG export, so what you see is what you export.
- Studio scenes are pure functions of time (`cosmicPosterShapes`, `squishPosterShapes`), which is why loops are seamless and exports are frame-exact.
- MP4 export uses WebCodecs + `mp4-muxer` (Chrome, Edge, Safari 16.4+). Browsers without it fall back to a real-time WebM recording.
- Custom fonts: `.ttf`, `.otf` and `.woff` (WOFF2 isn't supported by the parser).

## Project layout

```
app/                 routes: / (home), /cosmic, /squish, /garden/[world] (/pets redirects to /cosmic)
components/
  Home.tsx           chooser page with live previews
  CosmicApp.tsx      Cosmic Ease (play + poster)
  SquishApp.tsx      Squishy Type (play + poster)
  CurveEditor.tsx    draggable cubic-bezier editor + code snippets
  PosterStudio.tsx   Studio sidebar, frame, transport, exports
  GardenInstrument.tsx  Play / Draw / Studio for all seven gardens
  Shell.tsx          top bar, world menu, dock, hints, caret, keyboard + drawing capture
  ui.tsx             pills, swatches, palette cards, font menu, sliders
lib/
  fonts.ts           font loading, glyph cache, line layout
  cosmic.ts          outline stars, orbits, comets, starfield, poster loops
  squish.ts          soft-body sim + loopable poster presets
  bezier.ts          easing solver, presets, CSS/GSAP/Framer/AE snippets
  scene.ts           shapes → SVG / canvas
  export.ts          PNG, SVG, MP4/WebM, PNG-sequence zip
  palettes.ts        the 11 palettes
  stroke.ts          freehand strokes → shapes (Draw mode)
  catalog.ts         every page, for menus and the home page
  garden/core.ts     seeded randomness and geometry
  garden/brush.ts    the hand-drawn kit: vines, tendrils, leaves, roses, daisies, thistles, toadstools, lilies, butterflies…
  garden/weave.ts    vines that weave over and under letters, and vines along drawn paths
  garden/world.ts    palettes, motions, the frame builder shared by every garden
  garden/paint.ts    layers and the SVG watercolour / ink / paper filters
  garden/canvas.ts   fast canvas painter (pigment edges, granulation, baked backdrop)
  garden/worlds/*    one file per garden
public/fonts/        Fraunces, Bricolage Grotesque, Instrument Serif, Caveat, Syne, Young Serif, Unbounded, Pinyon Script (SIL OFL)
public/previews/     garden thumbnails for the home page
```

## Customising

- **Palettes:** edit `lib/palettes.ts`. `bg`, `ink` and `accent` drive both the artwork and the interface.
- **Curve presets:** `CURVE_PRESETS` in `lib/bezier.ts`.
- **Materials:** `MATERIALS` in `lib/squish.ts`. `k` is stiffness, `c` is damping and `plastic` is how much shape is kept. `gamma`/`omega` shape the poster loops.
- **Built-in fonts:** add a `.woff` to `public/fonts` and an entry to `BUILTIN_FONTS` in `lib/fonts.ts`.

- **Gardens:** each world in `lib/garden/worlds/` is one object with palettes, a `kit` (stem, leaf and bloom drawing), a painted `backdrop`, an optional `letter` (what grows around each letter), `extras` (creatures, moon, falling things) and `onSpace` / `onBackspace` / `onEnter`. Register new worlds in `lib/garden/registry.ts` and `lib/catalog.ts`.

### Controls on either side

The small panel icon in the top bar moves the controls (the dock in Play and Draw, the sidebar in Studio) between the left and right edge. The choice is remembered in the browser. Left is the default.

Hints along the bottom show small keycaps (␣ space, ⌫ backspace, ↵ enter) in front of each lowercase hint.
