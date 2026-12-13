# 11 · Hover to scrub History

In **History**, hover over a dot, diamond or space between them to see the map at the nearest recorded study date. Move onto the map to inspect that snapshot. From **Settings → Study timeline**, choose **Explore this date on the map** to open History at the selected date.

## Interaction

- The left end selects **Starting collection**, including undated words. Each following stop is one recorded study date in the active replay, with equal spacing even across calendar gaps. The right end selects the final snapshot. **Replay this island** uses that island’s shorter date list.
- Hovering over the track pauses playback. The thumb, displayed date, word and island counts, and amber new land all follow the selected stop. Leaving the track keeps that date selected. Pressing **Play** continues from there, and **Replay** at the final stop starts over.
- Touch users can tap or drag the same slider. Keyboard users can focus it, step one date with the arrow keys, or use Home and End to reach either end. The existing Previous and Next buttons provide precise steps for crowded histories.
- Each green dot represents one day of newly studied vocabulary. Larger dots mean more words, and the selected date shows the exact count. Undated words contribute to the starting total. In an island replay, counts cover words inside the selected footprint. A nearby study can change its coast on a day with zero additions inside it.
- Amber diamonds mark the first dated addition, the earliest busiest day with two or more additions, and the dates the running total reaches 10, 25, 50, 100, 250 and each subsequent multiple of 500 words. Thresholds already passed in the starting collection stay undated. The first newly emerged island and first island join also get diamonds, using the current geography and waterline. Several milestones on one date share a diamond. The **Milestones** menu lists them by date and jumps directly to the corresponding map.

## Implementation

1. The native date slider spans the activity dots, track and diamonds in a single 56-pixel hit area. All markers use the same horizontal scale as the thumb. On phones, field notes sit above the player, with map controls and the legend below. [Player markup](../site/index.html) · [Responsive styles](../site/styles.css)
2. Mouse and hovering pen positions snap to the nearest study stop between the two thumb centers. Touch and keyboard use the native range. Its accessible value is the displayed date. A history containing only the starting collection has a disabled slider. [Slider input](../site/history-slider.js)
3. Hover pauses playback and clears the crossfade. The renderer uses the last requested stop each animation frame and skips the current date. A new control action, scope change or exit from History cancels pending hover work. [Replay and rendering](../site/app.js)
4. Vocabulary counts are ready when the timeline opens. A worker checks the dated coastlines for first emergence and first join while the slider remains interactive. Changing the geography, scope or waterline discards the old results. [Milestone calculation](../site/history-events.js)

## Acceptance checks

The sample’s **December 5** stop shows **18 words and four islands** at waterline 1.80. One stop to the right, **December 10** shows **19 words and three islands**. 駅そば raises the land bridge between Rail and Meals. Hover and the step buttons produce the same coastline in both 2D and Globe.

- In the sample atlas at waterline **1.80**, hover forward to the date 駅そば joins Rail and Meals, then back one stop. Compare the coast, date and totals with Previous and Next on both the flat map and globe.
- Start playback, sweep quickly across several dates and leave the track. Verify the map settles on the last hovered date and stays there until Play. Repeat in island history, switch to **Show world**, then exit History and verify the pre-replay date returns.
- Check both endpoints on a long Bunpro history and the disabled slider on an undated collection. At phone width, tap and drag without moving the map. With a keyboard, check focus, single-date steps, Home and End, and the announced date.
- On the sample map at waterline 1.80, choose **Dec 10, 2026 · First island join** in the milestones menu. The same map and count appear when you hover over its diamond.
