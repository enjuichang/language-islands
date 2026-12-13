# 11 · Hover to scrub History

In **History**, move your pointer along the slider below the playback buttons. The date, totals and coastline change together. Move onto the map to inspect the selected date.

## Interaction

- The left end selects **Starting collection**, including undated words. Each following stop is one recorded study date in the active replay, with equal spacing even across calendar gaps. The right end selects the final snapshot. **Replay this island** uses that island’s shorter date list.
- Hovering over the track pauses playback. The thumb, displayed date, word and island counts, and amber new land all follow the selected stop. Leaving the track keeps that date selected. Pressing **Play** continues from there, and **Replay** at the final stop starts over.
- Touch users can tap or drag the same slider. Keyboard users can focus it, step one date with the arrow keys, or use Home and End to reach either end. The existing Previous and Next buttons provide precise steps for crowded histories.

## Implementation

1. The native date slider spans the player below the playback buttons and has a 44-pixel hit area. On phones, field notes sit above the player, with map controls and the legend below. [Player markup](../site/index.html) · [Responsive styles](../site/styles.css)
2. Mouse and hovering pen positions snap to the nearest study stop between the two thumb centers. Touch and keyboard use the native range. Its accessible value is the displayed date. A history containing only the starting collection has a disabled slider. [Slider input](../site/history-slider.js)
3. Hover pauses playback and clears the crossfade. The renderer uses the last requested stop each animation frame and skips the current date. A new control action, scope change or exit from History cancels pending hover work. [Replay and rendering](../site/app.js)

## Acceptance checks

The sample’s **December 5** stop shows **18 words and four islands** at waterline 1.80. One stop to the right, **December 10** shows **19 words and three islands**. 駅そば raises the land bridge between Rail and Meals. Hover and the step buttons produce the same coastline in both 2D and Globe.

- In the sample atlas at waterline **1.80**, hover forward to the date 駅そば joins Rail and Meals, then back one stop. Compare the coast, date and totals with Previous and Next on both the flat map and globe.
- Start playback, sweep quickly across several dates and leave the track. Verify the map settles on the last hovered date and stays there until Play. Repeat in island history, switch to **Show world**, then exit History and verify the pre-replay date returns.
- Check both endpoints on a long Bunpro history and the disabled slider on an undated collection. At phone width, tap and drag without moving the map. With a keyboard, check focus, single-date steps, Home and End, and the announced date.
