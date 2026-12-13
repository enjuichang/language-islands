# 13 · Flat map: horizontal scroll only, a visible border, and the "Flat" label

[Start here](00-Start-Here.md)  /  Builds on [08 · Sharper atlas zoom](08-Zoom-Resolution.md)

This plan covers two requests about the 2D chart:

1. **Scroll left and right only.** Horizontal panning keeps wrapping around the world. Vertical panning stops at the top and bottom edges of the map, where you see the map's border instead of more water.
2. **Rename "2D" to "Flat".** The projection switch reads **Flat · Globe**.

The globe is unchanged.

## How it works today

- `camera()` in `site/map.js` keeps `centerX` and `centerY` in world units (the world is 14 × 9). `center()` wraps `centerX` with `wrapWorldX()` and clamps `centerY` only to `[0, 9]`. At any zoom above 1 you can therefore drag until the top or bottom edge of the map reaches the middle of the screen. Half the view is then empty.
- The map's on-screen height is `h = min(ocean.clientHeight, 0.96 × width)`. On a landscape window the map exactly fills the height at zoom 1. On a portrait phone it is shorter than the window, and the leftover space above and below is plain `.ocean` background.
- `paintTile()` clips each tile to the map rectangle. The `.ocean` background (`#c6ded4`) is the same color as `palette[0]` (the deep-water fill), so nothing shows where the map ends. Off-map space looks like more sea.
- Horizontal wrap is already seamless. `paint()` draws as many tile copies as needed, and `nearestWorldX()` puts each marker on the copy nearest the viewport center.
- Pan inputs that reach `panBy(dx, dy)` are pointer drags, `Shift` + wheel and horizontal-dominant trackpad scrolls in the `wheel` handler, and the arrow keys (±80 px) in `app.js`. `scaleBy()` re-centers toward the cursor, and `center()` is called by word, island and subtopic selection and by `changeProjection()`.

## 1 · Vertical bounds

### Behavior

- **Clamp, don't wrap.** Vertical position is limited so that the map's top edge never moves below the top of the viewport and the bottom edge never moves above the bottom. In world units, with `visible = 9 × viewportHeight / (h × zoom)`:
  - if `visible < 9`: `centerY ∈ [visible/2, 9 − visible/2]`
  - otherwise (the map is shorter than the window, as at zoom 1 on a phone): `centerY = 4.5`. The map is centered and vertical drag does nothing.
- **Horizontal stays infinite.** `centerX` keeps wrapping.
- **Zoom respects the clamp.** `scaleBy()` computes the cursor-anchored center as it does now and then clamps it. Zooming near the top edge therefore keeps the edge pinned rather than revealing space beyond it. `center()` applies the same clamp, so selecting a word near a pole leaves it off-center instead of scrolling past the border. That is expected.
- **Drag feel.** A drag that is mostly vertical while already at the clamp should still pan horizontally by its `dx`. Optional polish is a short rubber-band of up to 24 px past the edge that springs back on release. Ship without it first and add it only if the hard stop feels abrupt.

### The border

Draw a **neatline**, the double rule at the edge of a printed chart, along the top and bottom map edges in `paintTile()` after the terrain:

- A 1.5 px outer rule and a 0.75 px inner rule 4 px apart, in the coast stroke color (`palette[5]`) at about 70% opacity. The widths stay constant in screen pixels at every zoom.
- On **Semantic continents** the top and bottom edges are the poles of an equirectangular world. Optional small latitude ticks every 30° along the inner rule make that legible. Leave them out on Original and Orthographic islands, where the edges are just the chart limits.
- **Beyond the border** (portrait screens at low zoom), paint the margin in the paper color (`--paper`), not water. Set `.ocean` to the paper color in flat mode and keep the dark radial gradient in `.relief-map` for the globe. The border is then obvious even where the map does not fill the screen.
- No border on the left and right. Those edges wrap.

### Code changes

| File | Change |
| --- | --- |
| `site/map.js` · `camera()` | Add `clampY(y, zoom)` using `ocean.clientHeight`, `h` and `zoom`. Call it in `center()` (replacing `Math.max(0, Math.min(9, y))`) and re-apply it in `apply()` so window resizes and zoom changes also respect it. |
| `site/map.js` · `paintTile()` | Draw the neatline after `drawInk()` in screen space, with a reset transform, using the tile's `frame.top` and `frame.top + h × zoom`. |
| `site/styles.css` | Paper background for `.ocean` in flat full-window mode. The globe keeps `.relief-map`. |
| `site/app.js` | No logic change. The keyboard pan and selection paths go through `panBy()` and `center()`. Update the `#ocean` `aria-label` (below). |

### Checks

- Desktop landscape, zoom 1: vertical drag does nothing. Horizontal drag wraps forever. Both neatlines sit exactly at the top and bottom of the window.
- Zoom to 4× (Bunpro) and drag up past the top: the view stops with the top neatline at the window edge. The same happens at the bottom. Arrow-up and arrow-down stop in the same place.
- Zoom with the wheel while the cursor is near the top edge: no off-map space appears.
- Portrait phone (e.g. 390 × 844), zoom 1: the map is centered with paper above and below, the border is visible, and vertical drag does nothing. Pinch to a zoom where the map overflows: vertical drag works up to the border.
- Select a word near the top of Semantic continents from the Vocabulary index: the camera zooms in and the word is shown below center, not above the border.
- Switch Globe → Flat with a selection near a pole: the anchor is clamped, with no jump past the border.
- Add a unit test for `clampY` in `tests/map-views.test.mjs` covering the overflow case, the centered case and resizing after zoom.

## 2 · Rename "2D" to "Flat"

**Reading.** I read "remain 2D to flat" as **rename "2D" to "Flat"**, so the switch says **Flat · Globe**. If you meant one of the other readings below, say so and I'll update this section.

| Reading | What would change |
| --- | --- |
| **Rename the 2D button to Flat** (this plan) | Text only, listed below. |
| Keep the 2D view strictly flat (no tilt or perspective) | Nothing to do. The 2D chart has no tilt today, and the plan above keeps it a flat, flat-shaded chart. |
| Remember the chosen projection, so a reload stays on Flat or Globe | Store `tilted` in `localStorage` next to the per-collection geography preference in `setCollection()`, and restore it in `start()`. |

### Text changes

- `site/index.html`: `#flat-view` label `2D` → `Flat`, and add `title="Flat map"` to mirror the Globe button's `title="3D globe"`. Update `#ocean`'s `aria-label`: "…pan the 2D chart…" → "…pan the flat map…".
- The in-app guide paragraph in `app.js` ("The 2D chart wraps around the world…") → "The flat map wraps…"; also mention that it stops at the top and bottom border.
- `README.md` and docs 00, 03, 04, 05, 06, 08, 10 and 11: replace "2D map", "2D chart" and "2D" (when it names the view) with "flat map". Leave "2D" where it describes geometry, such as a 2D grid.
- Translations (doc 14): Flat = 平面 (zh-Hant) / 平面 (ja), Globe = 地球儀 (both).
- Tests: rename the "the 2D camera wraps drags…" test in `tests/map-views.test.mjs` and extend it with the vertical clamp. That test currently *asserts the old behavior*: on a 400 × 700 portrait ocean at zoom 1 it expects a drag to move `top` by 40 px and `panBy(10000, -10000)` to put the viewport midpoint at `y = 9`. Under this plan both become "`top` unchanged" and "midpoint `y = 4.5`".
