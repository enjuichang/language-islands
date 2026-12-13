# 05  ·  Explore ことば諸島

[Start here](00-Start-Here.md)  /  [Try the example](Density-Study.html)  /  Next  [Engineering](06-Engineering.md)

## Using the atlas

GitHub Pages opens Eric’s published collection of 1,614 entries, including stages and first-study dates. A visitor can explore the map and its history without a Bunpro account. The browser loads a static vocabulary snapshot from the site. The API token is used only for local imports.

**Atlas** fills the window beneath the navigation bar. At world scale, Japanese place names identify groups of related words. Press **+** once to see dark green subtopic labels with Japanese and English names. Select a subtopic to zoom to its vocabulary and browse every member studied by the displayed date. A continent’s field notes also list its subtopics. Zoom further for more individual Japanese headwords. Select a word or dot to see its kana, English, Traditional Chinese, JLPT and imported Bunpro stage. Close the notes with **×** or Escape. **Fit world** restores the overview. The flat chart and globe draw the visible coastline at the current zoom. Sample and personal collections reach 3.5× and Bunpro reaches 12×. A moving globe refines after you release it. [Rendering and verification](08-Zoom-Resolution.md)

The map mode selector and **Flat / Globe** buttons work independently.

| Control | What it shows |
| --- | --- |
| **Terrain** | Shorelines and green elevation bands. Each studied word contributes one hill at its position in the selected geography. |
| **Proficiency** | Blue through gold to red shows the local mean Bunpro stage, from Beginner (0) to Master (4). Each dot shows its own stage. |
| **JLPT difficulty** | Five shades of purple show the most common nearby level, light N5 to dark N1. Stripes indicate a tie for the largest share. Each dot shows the word’s own tag. |
| **History** | Hover or tap along the timeline to see that date’s map. Dot size shows how many words you added that day. Gold-ringed dots mark vocabulary and island milestones. The **Milestones** menu jumps to those dates. Amber on the map marks land that crossed the waterline since the preceding date. History is a toggle over Terrain, Proficiency or JLPT difficulty. Over the stage ramp, new land is an amber outline and hatch on the flat map and a 55% amber blend on the globe, so the stage stays visible. |
| **Flat** | Scroll sideways or use Shift + wheel to circle the world in either direction at any zoom. Vertical panning stops at the double-ruled border along the top and bottom edges. After a full lap, the same islands and vocabulary come back into view. You can also drag with a mouse or one finger, or focus the map and use the arrow keys. Dragging from a label pans, and tapping it opens its notes. **Fit world** returns to the starting view. |
| **Globe** | A rotating sphere with ocean, shorelines and raised terrain. Drag horizontally or vertically to turn it. The curved arrows rotate east and west. Focus the map and use the keyboard arrows to turn toward either pole. Zoom to read headwords. A search result turns its location toward you. |

| Bunpro stage | Marker color |
| --- | --- |
| Beginner | Cold blue |
| Adept | Light blue |
| Seasoned | Gold |
| Expert | Orange |
| Master | Hot red |

**Semantic continents.** Bunpro opens with six broad regions. English definitions determine small groups of related words, and each group receives a topic name. The globe fits distances using the studied vocabulary at the displayed date. Its first overview faces the selected word’s continent. Select a continent to explore its subtopics and islands, or select a word for **Closest meanings**. Each row gives a Japanese headword, English gloss and cosine distance. Smaller values indicate closer meanings. A row can take you to another continent. The sample starts in **Original islands** for the Rail–Meals example. [Grouping, globe coverage and measured accuracy](03-Semantic-Geography.md)

**Orthographic islands.** Choose **Settings → Geography → Orthographic islands** to lay out words by their written forms. Select a spelling label such as 気 to zoom to the ridge and see examples. Word notes list studied spelling neighbors. Fitted positions are saved per collection in this browser and reused across dates. The same selector contains both meaning-based layouts. [Orthographic geography](09-Orthography-and-Climate.md)

**Compare one place.** Choose **Proficiency**, then select a word on land or click a patch of shore. Read the local mean and the five stage percentages in Field notes. Switch directly to **JLPT difficulty** with those notes open. Its N5 through N1 percentages describe the same neighborhood. Nearby words contribute more than distant words, including across an island or continent boundary. Gray land reads **No stage data** or **Unranked** when the corresponding information is missing. The JLPT highlight in Settings emphasizes matching markers. [Calculation and worked example](10-Proficiency-and-JLPT-Maps.md)

**History playback.** Turn on **History** and choose **Play** for the whole world, or **Replay this island** in an island’s field notes and press **Play**. World history fits the continents to each date’s vocabulary. To identify newly exposed land, it compares both sets of words at that frame’s positions. An individual island replay holds the selected layout fixed and follows the same footprint back through time, including formerly separate islands that later joined. It visits study dates whose words could raise ground inside that footprint and ends on the date you selected. Hover over the bottom slider to pause at a snapshot, then move onto the map to inspect it. On touchscreens, tap or drag. With the slider focused, the arrow keys step one date and Home or End selects an endpoint. The speed selector offers 1×, 2× and 4×. Turning History off returns to the date you were viewing before the replay. The starting collection includes undated words. The ruler spaces dots by elapsed calendar time. In a gap, it shows the vocabulary studied by the hovered day. Playback steps between recorded study dates. [History timeline](11-History-Timeline.md)

**Waterline and peaks.** At the default Bunpro waterline of **2.60**, the published 1,614-word Semantic continents map has 41 islands covering about 27% of the globe. The tallest summit rises about 7% of the globe’s sea-level radius. Additional words raise dense peaks more gradually as their height approaches a 9% ceiling. In both Terrain views, a narrow ochre shoreline gives way to green slopes and olive-gray ridges.

**Settings** holds geography, collection, totals, JLPT highlight, study timeline, waterline and reading guide. The waterline slider runs from 1.10 to 4.00. Reset restores 2.60 for Bunpro and 1.80 for the sample and browser-entered collections. Switching collections remembers each slider position for the session. The timeline controls which words have appeared by a given date. Every date uses Bunpro stages from the latest local import.

**Vocabulary** opens the searchable list, including words hidden behind a hillside or omitted from crowded labels. Selecting a studied entry returns to its position on the atlas. Add, import and export controls also live here.

The following design notes describe the chart and planned interactions.

![Two views of the same map at a fixed waterline, before and after adding a connecting word](Density-Map.png)

## An illustrated sea chart

Take inspiration from the fine outlines, warm paper, compact type and tactile controls of [Farflung](https://farflung.game/). Draw original coastlines from the density field. Give the atlas an original mountain-and-wave seal, light blue-green water, sandy beaches, terraced green hills and a vermilion mark for the word being inspected. Use crisp stepped edges at small scales. Reserve decorative sprites for spare space.

| Element | Treatment | Meaning |
| --- | --- | --- |
| Paper and ink | Warm `#FAF3DC` and deep blue `#173945` | Controls, labels, word cards and fine rules |
| Open sea and shallows | `#BEDAD6` to `#94C3C2` with sparse wave marks | Below threshold, with increasing density near shore |
| Beach and slope | `#EED498` through `#A4B980` | Newly exposed land and rising density |
| Peaks | `#52846A`, nested contours and a small summit mark | A dense group of nearby vocabulary |
| Selection | `#AD3E27`, double outline and a text flag | Current word or change under inspection |
| JLPT | Written level chips, plus optional shapes | Independent of terrain colors |

Use a Mincho or Noto Serif JP face for place names, a readable Japanese sans for body text and a Traditional Chinese font for `zh-Hant`. Use compact monospaced type for numbers and the timeline. Keep text at screen resolution as the terrain zooms. Give each language the correct language attribute so shared characters render appropriately.

## What appears at each scale

- **World.** A count of distinct studied words, named topics and connected islands. Show the largest place names and newly raised land. Hide overlapping labels by priority, keeping the selected place visible. A legend explains that greater elevation means more studied words nearby.
- **Island.** Fit the connected shoreline and enough sea to see its neighbors. Show each named peak, which words are new, the six level counts and a searchable list. If two peaks are connected, **Whole island** and individual topic tabs share the same map.
- **Word.** Reveal small markers. A dashed marker indicates a studied word below the waterline. If words coincide, a single numbered marker opens the full list. Spread markers only in a temporary display layer, leaving their underlying coordinates unchanged.

## Explore without losing your place

| Target | Hover or focus | Click, tap or Enter |
| --- | --- | --- |
| Land | Trace the entire connected coast, show its automatic name, count and three representative words | Pin an island panel, fit its bounds and expose the complete vocabulary list |
| Peak label | Highlight its basin and show the Japanese, English and Chinese topic names | Open the topic tab, with a path back to the whole island |
| Word | Show the word, kana, English, Traditional Chinese and JLPT tag together | Pin the card with Bunpro stage, date, source, close meanings and edit controls |
| New crossing | Outline just the newly exposed land | Compare the previous and current coastline, and list the words contributing near the pass |
| Open water | Leave the map quiet between markers | Clear a transient selection. A submerged marker is still selectable. |

Use pointer coordinates to read the actual component under the cursor. Give word targets priority over names, then land. Delay transient previews by about 120 ms. Clicking locks the selection until another explicit choice or Escape. Back restores zoom, scroll, selection and filters. On mobile use a bottom sheet with a compact preview, a full list and a close control.

**Example word card**

| 駅弁 | えきべん |
| --- | --- |
| English | Boxed meal sold at a railway station |
| 繁體中文 | 鐵路便當 |
| JLPT | Unranked · sample tag |
| Region | 鉄道・食事 |
| Nearby words | 弁当, 駅, 食堂車 |

## Progress and discovery

1. **Sync or add.** A single new word appears as a point. Raise its local ground over roughly 500 ms. Keep the camera steady unless **Show me** is chosen. Large imports play as one change.
2. **Notice a join.** Trace the previous coast faintly. Reveal the new strip using interpolated density. A compact note might read “駅そば joined 鉄道 and 食事. Explore all 11 words.” Clicking shows the evidence. The strip itself is the bridge.
3. **Compare dates.** Step through recorded states or drag a time slider. Use a dated outline overlay to see land gained in the last 7 or 30 days. Display first observations separately from confirmed study dates.
4. **Try the waterline.** Show the value, preview state and **Reset**. A higher threshold reveals the densest peaks. A lower one reveals connections. Keep history fixed while previewing a setting.
5. **Filter.** Toggle N5, N4, N3, N2, N1 and Unranked, alone or in combination. Dim unmatched words without altering the terrain. For the final example, the world totals in that order are 9, 2, 1, 2, 1 and 4. The joined island totals are 6, 1, 0, 1, 0 and 3.
6. **Find a word.** Search Japanese, kana, English or Traditional Chinese. Searching 鐵路便當 selects 駅弁, opens its card and centers the marker. If a level filter hides it, offer **Reveal result** without discarding the earlier filter state.

## Interaction checks

- [ ] Drag or use arrows to pan, wheel or pinch to zoom, and use **Fit world** to recover the frame. The same point stays under the cursor during zoom.
- [ ] Use Tab to enter the map, arrow navigation or an equivalent list to choose a region, Enter to inspect and Escape to return. Avoid thousands of tab stops. Shortcuts stay inactive inside text fields and Japanese input composition.
- [ ] Keep a parallel list for screen readers and dense areas. Provide full-sized touch controls and a larger nearest-target hit area for tiny marks. Use shape, text and contrast along with color.
- [ ] Reduced motion replaces travel and growth effects with an immediate before/after state. At phone width the timeline, selected gloss and level remain accessible without horizontal scrolling.
- [ ] At zero words, offer **Connect Bunpro**, **Add word** and **Try sample**. With a single word show its point and a brief explanation of why land has yet to rise.
