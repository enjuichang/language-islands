# 08 · Sharper atlas zoom

The flat map and Globe now draw the visible area at the current zoom, up to **3.5×** for sample and personal collections and **12×** for Bunpro. Select a dot for its word or a stretch of shore for its island. **Fit world** returns to the overview.

## Rendering

The flat chart traces interpolated density contours once per terrain revision. Zooming draws those paths, chart ink, and dots into viewport-sized canvases. Grain and hatching stay attached to the terrain as you pan. Each globe pixel uses interpolated elevation and lighting, with depth and cell identity from the same rendered frame. Dots, labels and clicks share a camera transform in CSS pixels. [Contour tracing and coast picking](../site/contours.js) · [Camera transforms and buffer budgets](../site/viewport.js) · [Globe rendering](../site/relief.js)

The settled budget is 2.4 million pixels per layer. Globe motion starts with a budget of 850,000 pixels and reduces it on slower frames. After 130 ms without camera input, the latest view gets a full-detail pass. The flat chart draws at settled resolution during motion. History fades capture the displayed viewport and end when the camera moves.

## Verification

Matched local captures cover both projections on 1× and 2× density displays, using the sample at 1× and 3.5× zoom and a seeded Bunpro-format fixture at 12×. At maximum zoom, the browser checks resized the viewport, panned or rotated, selected a known vocabulary dot, and opened the correct island eight CSS pixels from the viewport edge in both projections. The local Bunpro atlas was also inspected at 12× on a narrow display.

At waterline 1.80 the sample went from 16 words and four islands to 19 words and three islands. The join appeared when 駅そば entered the timeline. The new coast was amber on that date. A globe replay captured a viewport-sized fade, zoom input cancelled it, and moving from DPR 1 to DPR 2 at a fixed zoom resized the backing store. Numeric regressions cover all four dates and the split at 2.30. Additional tests cover camera coordinate round trips, all 16 contour cases, diagonal land, both sides of a subcell globe shoreline, and buffer reuse. [Map-view tests](../tests/map-views.test.mjs) · [Sample geography tests](../tests/terrain.test.mjs)

### Performance on the reference laptop

MacBook Pro with Apple M1 Pro and 16 GB of memory, Chrome 158, a 900 × 587 CSS-pixel map viewport and device pixel ratio 2. Each measurement used 10,000 seeded synthetic words and 2.5 seconds of continuous pointer input. Frame intervals measure completed map updates. The final column includes the globe’s refinement delay.

| Camera movement | Mean frame | 95th percentile | Mean fps | Final input to sharp frame |
| --- | ---: | ---: | ---: | ---: |
| Flat pan at 12× | 17.6 ms | 31.0 ms | 56.9 | 2 ms |
| Globe rotation at 12× | 33.2 ms | 34.4 ms | 30.1 | 192 ms |
| Globe rotation at 1× | 33.2 ms | 34.3 ms | 30.1 | 184 ms |

At both globe zooms the settled backing store measured 1800 × 1174 pixels. The largest live raster-buffer total in this run was **52,980,160 bytes** (50.5 MiB), calculated from the four canvas backing sizes, the globe image, depth and hit arrays, and projection scratch arrays. A full-size History fade at this viewport brings that total to 58.4 MiB. Browser compositing, the density model, vector paths and the DOM have additional memory costs.

Run `npm test` and `npm run build` for the standard checks. With Chrome and the optional Playwright package available, run `node scripts/benchmark-zoom.mjs` to repeat the timing test in a temporary browser profile. The benchmark constructs its fixture locally. [Benchmark script](../scripts/benchmark-zoom.mjs)

## Previous renderer

The previous camera applied a CSS scale to the entire map plane. The 2D terrain started as a 449 × 289 image, with one painted pixel per density sample. Chart ink and Bunpro dots used 1400 × 900 canvases. Zoom redrew the dots into the same buffer. Japanese word labels already used a screen-space HTML overlay. [Camera and paint](../site/map.js) · [Atlas layers](../site/index.html) · [Vocabulary drawing](../site/bunpro-map.js)

Globe sized its canvas from the unzoomed plane, with a device pixel ratio (DPR) cap of 1.6 and a budget of 850,000 pixels before rounding. Zoom alone did not trigger a new projection. Even when redrawn, each mesh triangle took its color from one vertex, which exposed facets in close-up. [Projection and camera updates](../site/app.js) · [Globe rasterizer](../site/relief.js)

## Original implementation plan

1. **Draw into the visible viewport.** Put the raster canvases in an unscaled layer inside the ocean viewport. Keep the camera frame as the common coordinate system. For example, a flat world point lands at `left + x × w × zoom / 14` CSS pixels horizontally. Apply DPR only when converting that position to backing pixels. Size buffers to the viewport times the effective DPR on each axis. A 12× zoom then draws a smaller world region into the same pixel budget. Use the inverse transform for picking and handle resize and DPR changes even when zoom stays fixed. [Camera](../site/map.js) · [Layer styles](../site/styles.css)
2. **Redraw the flat map from its data.** Trace the waterline and terrace boundaries from the density grid, interpolating crossings between neighboring samples. Resolve diagonal land contacts using the existing four-connected island rule. Cache the paths for the current field, waterline, and slope scale, then clip and draw them with the viewport transform. Redraw chart strokes and visible vocabulary dots at the same scale. Anchor grain and hatching to world coordinates so they stay still during a pan. Keep proficiency colors and history highlights tied to their canonical cells. Island IDs, areas, and study history continue to come from the existing grid. [Terrain model](../site/terrain.js) · [Chart painter](../site/map.js)
3. **Render a zoomed globe into the viewport.** Compute the projected center and radius from the camera frame, then clip triangle rasterization to the visible buffer. Interpolate elevation and lighting across each visible triangle and evaluate the waterline per pixel to sharpen the coast. Use the same projection for dots, labels, depth tests, and the cell-picking buffer. Publish the finished image and its picking data together so a click during rotation resolves against the frame on screen. [Globe rasterizer](../site/relief.js)
4. **Keep interaction responsive.** Coalesce wheel, drag, and resize events into one render per animation frame. Start globe motion at the existing pixel budget, then refine the latest view after input settles. Reuse color, depth, and hit buffers and discard superseded work. Capture History fades at the displayed viewport size and cancel a fade if the camera moves. Tune the settled pixel budget using the measurements below. [Atlas updates and History capture](../site/app.js)

## Acceptance checks

| Check | Pass condition |
| --- | --- |
| Sharpness | Capture the same coast before and after at 1× and 3.5× on DPR 1 and 2. Repeat at 12× with a Bunpro fixture. In both projections, the settled coast follows the interpolated waterline without enlarged square steps. Dots and chart strokes have clean edges, and Japanese labels stay legible. |
| Picking | At maximum zoom, pan the flat map, rotate Globe, resize, and select a known dot and an island near the viewport edge. Each opens the expected notes. Far-side globe labels stay hidden. Fit world restores the overview. |
| Geography and replay | At waterline 1.80, follow the sample Rail–Meals crossing through the addition of 駅そば. Compare island IDs, area, and newly exposed cells before and after zooming. They must match at each date, and the amber overlay must follow the visible land during replay. |
| Render cost | On a documented laptop with a 10,000-word fixture, target at least 30 fps during a sustained pan or rotation. Record frame times, time from final input to the sharp frame, and peak buffer bytes. At a fixed viewport and DPR, allocated pixels must stay bounded across the zoom range. [Engineering targets](06-Engineering.md) |
