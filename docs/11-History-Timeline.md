# 11 · History timeline

Turn on **History** beside the Flat and Globe buttons to open the calendar across the bottom of the atlas, or open the atlas with `?mode=history` to start on the latest study date. History is a layer over the chosen color map: Terrain, Proficiency or JLPT difficulty. Add `&color=proficiency` or `&color=jlpt` to open it over a thematic map. Hover over a date to see the flat map or globe as it stood that day. The coral line follows the selected date. Moving onto the map keeps the snapshot open for inspection.

## Reading the ruler

- Calendar distance represents elapsed time. Major ticks label days, months or years according to the span and screen width. Shorter ticks divide the intervals. **Start** shows the undated starting collection.
- A mint dot marks a study day. Its size increases with the number of new words. Hover over the dot for the exact count. In a gap, the map shows the most recent vocabulary studied by that date and the readout shows zero new words. Amber land appears on the study day when it emerged.
- Gold-ringed dots mark the first dated addition, the earliest busiest day with at least two additions, and crossings of 10, 25, 50, 100, 250 and subsequent multiples of 500 words. First island emergence and first island join use the selected geography and waterline. A dot can have several milestones. The **Milestones** menu lists every milestone date, including dates that are close together on a narrow screen.
- **Replay this island** uses the selected island’s time span and footprint. An addition outside its footprint can still raise ground inside it. Such a day can have a coastline milestone with zero words added inside the island.

## Navigation

Tap or drag on a touchscreen. With the ruler focused, the arrow keys move by calendar day, Home opens the starting collection, and End opens the final date. Previous, Next and Play visit recorded study stops. Hovering pauses playback, and Play continues from the displayed snapshot. Turning History off restores the pre-replay date and keeps the color map. Changing the color map while History is open keeps the date, scope, cursor and playback. In Settings, **Explore this date on the map** opens the selected date in History over the current color map.

The native range, ticks, dots and cursor share a UTC day scale. Movement within a gap reuses the same terrain. The coast milestone worker compares both shores at the selected study date’s coordinates. [Calendar scale](../site/history-calendar.js) · [Pointer input](../site/history-slider.js) · [Milestone calculation](../site/history-events.js)

## Checks

- In the sample atlas at waterline 1.80, December 5 has 18 words and four islands. Hover over December 9 to see the same vocabulary and zero additions. Hover over the gold dot on December 10 to see 駅そば join Rail and Meals, bringing the totals to 19 words and three islands. Compare the milestone menu and playback on both projections.
- In the Bunpro atlas, the December 21, 2024 dot shows 120 additions and 339 total words. Sweep over a gap, return to the dot, then open an island replay. Check that the dates, totals and highlights follow the active scope.
- Resize the ruler from desktop to phone width, tap clustered dates, use the milestone menu, and check keyboard navigation and undated-only collections.
