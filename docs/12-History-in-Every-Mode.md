# 12 · History in every map mode

[Start here](00-Start-Here.md)  /  Builds on [11 · History timeline](11-History-Timeline.md) and [10 · Proficiency and JLPT maps](10-Proficiency-and-JLPT-Maps.md)

**Goal.** History stops being a fourth map mode and becomes a layer you can turn on over **Terrain**, **Proficiency** or **JLPT difficulty**. Scrubbing the timeline in JLPT mode should show the purple difficulty map growing date by date. In Proficiency mode it shows the stage ramp, and in Terrain mode it shows today's behavior.

## How it works today

- One `<select id="color-mode">` in `site/index.html` holds four options: Terrain, Proficiency, JLPT difficulty and History.
- In `site/app.js`, `enterHistory()` sets `replay={scope,returnDate,timer}` and forces `themeMode=null`. The `color-mode` change handler treats History and the thematic modes as mutually exclusive. Choosing any non-History option clears `replay` and restores `returnDate`.
- `setCollection()` writes `color-mode` as `replay ? "history" : themeMode ?? "terrain"`, so the select cannot express both at once.
- `renderSurface()` hides `#terrain-key` when either a theme or a replay is active. It shows `#theme-key` only for a theme and `#history-key` only for a replay.
- **The renderers already compose the two.** `chartTerrain(field, land, water, topics, slope, theme, newLand, …)` in `site/map.js` paints the thematic tint and then fills `chart.history` (amber new land) on top. `drawGlobe(…, {theme, newLand}, …)` in `site/relief.js` substitutes `historyColor` for the theme tint on new-land cells. Nothing in the drawing code needs to change for a first version. The exclusivity lives only in app state and the control.
- `refreshField()` clears `themeCache` on every date change. `distributionMap()` in `site/proficiency.js` then runs one `density()` pass per category, so five passes for Proficiency and five for JLPT.

## Proposed behavior

### Controls

Split the one menu into two independent controls in `.map-tools`:

| Control | Values | Notes |
| --- | --- | --- |
| **Color** select (`#color-mode`) | Terrain, Proficiency, JLPT difficulty | Remove the History option. |
| **History** toggle button (`#history-toggle`, `aria-pressed`) | On / Off | Sits beside the Flat / Globe pair and uses the same pressed styling. |

- Turning History on keeps the current color mode. Turning it off restores `returnDate` exactly as leaving History does today.
- Changing the color mode while History is on keeps the replay open, at the same date, scope, cursor and play state. Pause playback only if the theme grid has to be rebuilt synchronously and would cause a visible stall (see Performance).
- **Replay this island** in field notes keeps the active color mode.
- In Settings, **Explore this date on the map** turns History on and leaves the color mode unchanged.

### URL

- `?mode=history` keeps working and opens History over Terrain, as it does today.
- Add `?color=proficiency|jlpt|terrain`. For example, `?mode=history&color=jlpt` opens the JLPT difficulty map on the latest study date with the timeline open.
- Unknown values fall back to Terrain without an error.

### Legend

- History over Terrain looks the same as today: the history key with **New land**.
- History over a theme shows `#theme-key` and adds a **New land** swatch to `#theme-special`. Hide the separate `#history-key` in that case so the legend stays one block.
- Proficiency with History shows the existing `#historical-stage` line ("Stages from latest import") on every non-latest date. Bunpro supplies only the current stage, so a past date colors words by the stage they have *now*. The history callout should repeat that caveat once per session the first time Proficiency and History are combined.

### New-land color over themes

Solid amber (`#efa853`) reads well on terrain green and JLPT purple, but it sits next to the warm end of the proficiency ramp. On the Proficiency map:

- Draw new land as an amber **outline plus a 45° hatch** over the stage color instead of a solid fill, so the underlying stage stays visible. On the flat chart this is a stroke and hatch clipped to `chart.history`. On the globe, blend `historyColor` at 55% over the theme color instead of replacing it.
- Keep the solid fill for Terrain and JLPT.
- Check contrast with a colour-blindness simulator (deuteranopia and protanopia) before settling the hatch spacing.

### Field notes and markers

- Markers already take `--pin-color` from `markerColor(word, themeMode)`. With History on they should keep the theme color. There is no per-word "added today" emphasis today, and this change does not add one.
- Land inspection in a thematic mode shows the local distribution **as of the shown date**, because `active` is already the snapshot for that date.

## State changes in `site/app.js`

1. Treat `themeMode` and `replay` as independent. Remove `themeMode=null` from `enterHistory()`.
2. Replace the `color-mode` change handler. It sets `themeMode` only and calls `renderSurface(); renderDetail(); renderMarks();` without touching `replay`.
3. Add a `#history-toggle` handler: on → `enterHistory(null, date)`; off → today's exit path (restore `returnDate`, `pauseReplay()`, `replay=null`, `refreshField()`).
4. In `setCollection()`, set `color-mode` from `themeMode ?? "terrain"` and the toggle's `aria-pressed` from `Boolean(replay)`.
5. In `renderSurface()`, compute key visibility from both flags as described under Legend.
6. Parse `?color=` in `start()` before the existing `?mode=history` check.

## Performance

During playback a date step at 4× arrives every ~310 ms (`1250 / speed` in `scheduleDate()`). With a theme active, each step re-runs `density()` once for the terrain plus five times for the theme. Before shipping:

1. Measure a step on the Bunpro atlas (1,614 words, Semantic continents) on a mid-range laptop and on a phone with the existing benchmark approach in `scripts/benchmark-zoom.mjs`.
2. If a themed step exceeds ~150 ms, keep per-category fields across steps. Moving forward one study date only adds that date's words, so add their kernels to the cached category grids instead of rebuilding from scratch. Moving backward or seeking rebuilds. The same incremental idea applies to the terrain field.
3. If that is still slow, build theme grids in a worker (there is already a history worker pattern in `site/history-worker.js`) and show the terrain-only frame until the themed frame arrives.

## Out of scope

- Historical SRS stages. Bunpro's API does not return stage history, so Proficiency over time is "current stage, past vocabulary".
- A history layer for the Settings JLPT highlight. The marker highlight already works with History and needs no change.

## Checks

- Sample atlas, waterline 1.80, JLPT mode, History on. December 5 shows four islands. On December 10, 駅そば joins Rail and Meals and the bridge appears as amber new land over the purple map.
- Bunpro atlas, Proficiency mode, History on. Scrub to December 21, 2024 (120 additions). The ramp colors use current stages, the "Stages from latest import" line is visible, and new land is hatched rather than solid.
- Switch Terrain → JLPT → Proficiency while playing. Date, scope and cursor stay the same. Turning History off returns to the pre-replay date in the current color mode.
- Open `?mode=history&color=jlpt` and `?mode=history` directly.
- Repeat on the globe, including island replay and the longitude seam on Semantic continents.
- Keyboard: Tab reaches the toggle, Space flips it, and the ruler shortcuts in doc 11 still work.
- Update the "Enter History from each thematic map" check in doc 10, which assumes the old exclusive behavior. Extend `tests/map-views.test.mjs` with a state test showing that `themeMode` survives entering and leaving History.

## Implementation notes

- The state rules live in `site/map-mode.js` (`openHistory`, `closeHistory`, `chooseColor`, `readMapMode`, `legendState`) and are covered in `tests/map-views.test.mjs`.
- With a theme active, `distributionMap(…, withField)` builds the terrain field from the same per-category kernels instead of running a separate `density()` pass. The result matches `density()` to within 1e-12.
- The JLPT chart no longer calls `closePath()` on each shore triangle. On the few long single-color paths of the five-level map, it was the largest cost of a step.
- Measured in headless Chromium on the Bunpro atlas (1,614 words, Semantic continents), stepping 15 dates from the start. Median and maximum per step: Terrain 136 / 159 ms, JLPT 114 / 151 ms, Proficiency 122 / 176 ms. Before these changes, JLPT took 236 / 443 ms. A themed step now costs about the same as a terrain step, so changing the color map does not pause playback and the incremental or worker approaches are not needed yet. The phone measurement is still to do.
- A deuteranopia and protanopia simulation (Machado matrices) of the hatch at 3 grid cells with a 0.9-cell line keeps the stripes visible over the Expert and Master colors.
