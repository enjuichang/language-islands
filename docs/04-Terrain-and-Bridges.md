# 04  ·  Let the waterline draw the islands

[Start here](00-Start-Here.md)  /  [Try the density study](Density-Study.html)  /  Next  [Map design](05-Map-Design.md)

**One rule creates the landscape.** Each studied word adds a smooth hill at its semantic position. Where hills overlap, the terrain gets higher. Everything at or above the waterline is land. A bridge is the narrow stretch of land that joins two formerly separate islands.

![Sample density map with a continuous strip of land connecting Rail and Meals](Density-Map.png)

## Two controls with different jobs

| Parameter | First setting | Effect |
| --- | --- | --- |
| Bandwidth `h` | In the sample, 1 map unit. On the real reference map, try 0.45 times the median eighth-neighbor distance first. | Controls how far one word raises the surrounding area. Larger values smooth and join distant patches. |
| Waterline `T` | Start at 1.80. Let the learner preview lower and higher values. | Sets the minimum accumulated height for dry land. Lowering it exposes more terrain immediately. |
| Weight `w` | One per distinct studied word, zero for everything else | Ten reviews of 電車 still add exactly one hill. |
| Grid spacing | `h/32` in the sample. Test `h/16` for the live map, with a finer check near narrow joins. | Controls numerical detail. Screen zoom must never change connectivity. |

### Height at a location

At time `t` let `S(t)` be the active set of studied words, with fixed 2D positions `pᵢ`. For each grid location `p` compute

$$
D_t(p)=\sum_{i\in S(t)} w_i\exp\left(-\frac{\lVert p-p_i\rVert^2}{2h^2}\right),\qquad L_t=\{p:D_t(p)\ge T\}.
$$

This is a sum of Gaussian kernels, in units of nearby words. A word contributes 1 at its own position, about 0.607 at one bandwidth and 0.135 at two bandwidths. Two words at the same location reach 2. A single word stays visible as a point below the default waterline.

**Keep the scale fixed.** Dividing by the current word count or stretching each day's maximum to 100% would make old terrain shrink when a distant word is learned. With fixed nonnegative additions, every location can only stay level or rise. Corrections, removals and changes to the settings are distinct events.

## What makes a bridge appear

1. Accumulate each kernel out to four bandwidths. Use fixed world coordinates and pad the map beyond every active point. In the example, the edges are safely below all displayed thresholds.
2. Apply `D >= T` and label land using four-neighbor connectivity. Diagonal corner contact remains water between two islands. Use consistent [marching squares contours](https://scikit-image.org/docs/stable/api/skimage.measure.html#skimage.measure.find_contours) with low values fully connected. Draw coastlines and nested higher contours. Do not fill a decorative gap that the mask still classifies as water.
3. Compare old and new components by overlap. A new component containing two formerly separate land components is a join. Highlight the newly exposed strip and keep the original peak names. No word counter, hand-drawn line, specified island pair or construction action participates in the decision.
4. For inspecting a pair of peaks, compute the highest possible minimum elevation along any grid path joining them. This value is the **saddle height**. It can be found by activating cells from high to low and uniting neighboring land until the peaks connect. The peaks are connected at exactly those waterlines at or below this value.
5. Identify contributors by evaluating their kernels near the joining saddle. Explain **which words raised this strip**. If a third island connects the pair indirectly, describe the actual connected region. Do not draw a direct crossing unless the land exists.

## Worked example with independently checked values

Open [Density-Study.html](Density-Study.html). Start at 16 words, then advance one step at a time. Four words initially occupy each of 鉄道, 食事, 登山 and 天気. The three new words happen to occupy the channel between the first two peaks. Example dates, names and positions are illustrative. The field, land areas and connected components are calculated.

| Step | New word | English / Traditional Chinese | Saddle height | Land area in h² | Islands at 1.80 |
| --- | --- | --- | ---: | ---: | ---: |
| Starting collection | 16 words | Four topics | 0.279 | 18.380 | 4 |
| Dec 1 | 駅弁・えきべん | Station bento / 鐵路便當 | 0.627 | 20.130 | 4 |
| Dec 5 | 食堂車・しょくどうしゃ | Dining car / 餐車 | 1.200 | 21.939 | 4 |
| Dec 10 | 駅そば・えきそば | Soba served at a station / 車站蕎麥麵 | 2.199 | 25.544 | 3 |

At 19 words, the connected island contains 11 words, while Hiking and Weather have four each. **Four topics remain visible on three islands.** Raise the preview waterline to 2.30 and the two peaks separate again. At 18 words, lower it to 1.10 and the connecting strip is already visible. Neither adjustment counts as learning.

The calculation uses a 449 × 289 grid over `[0,14] × [0,9]`, `h = 1` and 32 intervals per map unit. Area is the number of land samples divided by 1,024. The interactive file includes the exact 19 coordinates. Values in the table are rounded only for display.

**Negative control.** At step 18, place a hypothetical nineteenth word at `(4.10, 6.30)` near Hiking instead of `(6.18, 2.18)` in the channel. The hiking peak rises and four islands remain at 1.80. Any implementation that still joins Rail and Meals because there are now 19 words has the wrong rule.

## Tune for the actual Bunpro collection

- On a frozen reference map, replay the starting set and several chronological checkpoints. Compare bandwidths of 0.30, 0.45 and 0.65 times the reference scale and thresholds of 1.4, 1.8, 2.4 and 3.0. These are trial values.
- Track the fraction of studied words above water, share in the largest landmass, number of separate peaks and new joins. Inspect a mix of everyday, abstract and specialist vocabulary. A map that is instantly one continent or almost entirely submerged gives little useful feedback.
- Pick a legible combination once. **Waterline** remains a visible preview control with **Use as default** and **Reset**. Store the chosen value. Leave bandwidth in advanced settings. Never retune either silently after a sync.
- For a very large collection, reveal local summit contours and labels at higher zoom. Keep base geometry constant. For the first few words, render all studied points even when there is no dry land.

## History without false progress

Use the same positions, bandwidth and threshold on both sides of a time comparison. Show **Starting collection**, dated first studies and separately labeled first observations. Compress a bulk sync into one reveal. Allow scrubbing, stepping and **What's changed**. Attribute joins without trustworthy acquisition dates to the observation interval. Rebuilding the model, changing the waterline, filtering by JLPT or fixing a duplicate must never generate a learning milestone.
