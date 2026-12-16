# ことば諸島  ·  Kotoba Islands

**A 2D map of your Japanese vocabulary.** Each word you study in Bunpro raises a little ground around its meaning. Related words raise the same hillside. Over time, two hills can grow together until you can walk between them.

[Open the interactive example](Density-Study.html)  ·  [View the comparison](Density-Map.png)  ·  [See the sample vocabulary](Sample-Words.csv)

![Rail and Meals begin as two islands. A new word in the gap raises a natural land bridge.](Density-Map.png)

## Try it in a minute

Open the HTML file in a browser after extracting the folder. It works offline and uses 19 example words.

1. Choose **Start**, then 駅弁 and 食堂車. Watch the channel narrow between 鉄道 and 食事.
2. Choose 駅そば. At the default waterline of 1.80 the channel becomes dry land. The world now has three islands and four named topics.
3. Hover over a shore or word, or select a Japanese label. Inspect the reading, English, Traditional Chinese and JLPT chip. Try raising the waterline to 2.30.
4. Reset the waterline and compare the same two dates. The only difference in the terrain comes from the additional word.

The example calculates density, connectivity and area from fixed illustrative word positions. The full project will obtain words from Bunpro, project their meanings and generate names automatically. No personal Bunpro records or credentials were used.

## Product decisions

For the running local app, see the [full-window atlas, proficiency colors, 3D terrain and Settings controls](05-Map-Design.md#using-the-local-atlas).

| Part of the world | What it represents |
| --- | --- |
| Position | Meaning. Nearer words tend to be more closely related. JLPT level never decides geography. |
| Height | The sum of nearby studied words. Each distinct word contributes once, regardless of its review count. |
| Island | One connected patch above a configurable waterline. A sparse word can be visible before land emerges. |
| Peak | A local concentration of words. The app proposes a topic name from its representative vocabulary. |
| Bridge | The land that naturally appears when the low point between two peaks rises above water. |
| Progress | New studied words, changes to shorelines, higher peaks and newly connected areas over time. A falling island count can mean growth. |

## Project guides

| Plan | Key decision or output |
| --- | --- |
| [01 · Bunpro sync](01-Bunpro-Sync.md) | Verify read access, retrieve studied vocabulary, preserve dates and reconcile repeat syncs. |
| [02 · Vocabulary](02-Vocabulary.md) | Add words, exclude grammar, choose senses, supply both translations and assign N5 through N1 or Unranked. |
| [03 · Semantic geography](03-Semantic-Geography.md) | Fit one reusable map of meanings, rank related topics and automatically name new islands. |
| [04 · Terrain and bridges](04-Terrain-and-Bridges.md) | Implement the density formula, tune the waterline and reproduce the numerical example. |
| [05 · Map design](05-Map-Design.md) | Draw the sea chart, explore islands, inspect words, filter by JLPT and compare dates. |
| [06 · Engineering](06-Engineering.md) | Specify the local app, data model, API operations, rendering and recovery. |
| [07 · Build and tests](07-Build-and-Tests.md) | Deliver the work in stages, with acceptance tests and a repeatable walkthrough. |
| [08 · Sharper atlas zoom](08-Zoom-Resolution.md) | Trace and select a shoreline at maximum zoom on the flat map and on the globe. |
| [12 · History in every mode](12-History-in-Every-Mode.md) | Turn History on over Terrain, Proficiency or JLPT difficulty instead of as a separate mode. |
| [13 · Flat map bounds](13-Flat-Map-Bounds.md) | Pan sideways forever, stop at a visible top and bottom border, and rename 2D to Flat. |
| [14 · Traditional Chinese and Japanese](14-Traditional-Chinese-and-Japanese.md) | Localize the whole app with one message layer, per-language gloss order and CJK typography. |
| [15 · Your own Bunpro map](15-Bring-Your-Own-Bunpro-Key.md) | Let a visitor paste a Bunpro key, handle CORS, keep the key in the browser and place words with a catalog layout. |
| [17 · Your own WaniKani and Anki maps](17-WaniKani-and-Anki-Maps.md) | Build the same map from a WaniKani token or an Anki collection, placing words by headword and reading. |

The local Bunpro atlas opens in **Semantic continents**. Select a word for its eight closest studied meanings and their distances. The separate **Orthographic islands** option in Settings explores shared written forms. Select land in **Proficiency** to see the local Bunpro stage mean. Switch to **JLPT difficulty** to see the level distribution around the same spot. [Spelling layout](09-Orthography-and-Climate.md) · [Reading the two maps](10-Proficiency-and-JLPT-Maps.md)

## Assumptions worth checking on the first real import

**No further design decisions are needed to start.** The proposed first release is a private web app for one learner. It counts every distinct vocabulary item whose study has begun, including early Bunpro stages. Mastery stays visible in the details. A review or a lapse never creates or erases terrain. Extra words can be added locally without changing Bunpro.

The first integration task is to confirm which vocabulary records and first-study dates the account can supply. Undated words form a starting collection. For Traditional Chinese, the initial preference is Taiwan wording with editable suggestions. The sample waterline is a starting point for calibration on the first real map.

Keep all files together when moving these plans. The relative links work offline, except for external references in individual plans.
