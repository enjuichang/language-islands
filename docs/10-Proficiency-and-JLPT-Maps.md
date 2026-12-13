# 10 · Proficiency and JLPT difficulty

Select a word on land in **Proficiency**, then choose **JLPT difficulty** from the same menu. The notes stay open at the selected word, with the same camera, geography, waterline and study date. The two maps work on the flat chart and globe.

In the published Bunpro snapshot of June 22, 2026, open **Everyday life** on the Semantic continents map. Its notes sample the land near 牛乳. The proficiency mean is **2.1/4**. Beginner accounts for **43.1%** of the local weight and Master for **43.0%**. Switch to JLPT difficulty and the same location shows **78.6% N5 and 21.4% N4**. The marker for an individual word shows its own stage or JLPT tag, including when it sits offshore.

## What the learner sees

| | Proficiency | JLPT difficulty |
| --- | --- | --- |
| Land color | A continuous ramp from cold blue through gold to warm red. Nearby Beginner words cool the area, and nearby Master words warm it. One island can contain both. | Five discrete shades of purple, from light N5 (easiest) to dark N1 (hardest). Each patch shows the most common nearby level, weighted by distance. An exact tie is labeled Mixed and uses a distinct pattern. |
| Word marker | The word’s own Bunpro stage, using the existing Beginner, Adept, Seasoned, Expert, and Master colors. | The word’s own JLPT tag. Show the written level on inspection, including for offshore words. |
| Land inspection | Show the local mean on the 0–4 scale and a breakdown by stage so a mix of Beginner and Master is distinguishable from uniformly Seasoned words. | Show the local share for each level in N5 → N1 order. For example, equal contributions from N5 and N1 read as a 50/50 mix. |
| Missing data | Give land with no rated contributors a neutral fill labeled **No stage data**. | Give land with no ranked contributors a neutral fill labeled **Unranked**. |

## How the maps work

Each studied word contributes one Gaussian kernel to its stage grid and one to its JLPT grid when those tags are known. The bandwidth, distance metric and four-bandwidth cutoff match the terrain. Semantic continents use great-circle distance, including across the longitude seam. The other layouts use planar distance. [Density kernel](../site/terrain.js)

At a grid cell, each category’s share equals its weight divided by the total weight with known tags on that map. The proficiency mean is the sum of the five stage shares multiplied by ranks 0–4. The difficulty map displays the largest JLPT share. A tie for the largest share receives diagonal stripes. Percentages are rounded for display. [Distribution calculation](../site/proficiency.js)

The flat chart and globe clip these colors at the waterline. The atlas caches the grids for the active study date and geography and reuses them as you zoom, rotate, switch modes or change the waterline. The JLPT highlight in Settings emphasizes markers. Land colors continue to include every eligible nearby word. Historical proficiency uses the stages from the latest Bunpro import. [Controls and field notes](../site/app.js) · [Flat chart](../site/map.js) · [Globe](../site/relief.js)

## Verification

- Put two equally dense clusters on one connected island. Make the western words Beginner/N1 and the eastern words Master/N5. The west should look cold and difficult, and the east warm and easy. Promoting a western word changes only proficiency. Editing its JLPT tag changes only difficulty.
- At a cell equally influenced by one Beginner/N5 word and one Master/N1 word, expect a proficiency mean of 2.0 and a 50/50 JLPT mix. Add an unrated, unranked word at the same point and verify both results. Check the two missing-data states on land with no known tags.
- Select the same location on the flat map and on the rotated globe and compare its field notes. Check an offshore marker, the spherical longitude seam, and a collection with no Bunpro stages. Switch maps and toggle the JLPT highlight at a fixed date and verify identical word positions and coastlines.
- Turn History on over each thematic map. The color map stays selected, the theme legend gains a **New land** swatch, and turning History off restores the pre-replay date in the same color map. Run `npm test` and `npm run build`, then check both legends and field notes with keyboard navigation and at a narrow viewport.
