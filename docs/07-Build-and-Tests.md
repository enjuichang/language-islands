# 07  ·  Build sequence and acceptance tests

[Start here](00-Start-Here.md)  /  [Bunpro](01-Bunpro-Sync.md)  /  [Terrain](04-Terrain-and-Bridges.md)  /  [Design](05-Map-Design.md)

**First milestone.** Put a small, real subset of studied Bunpro vocabulary on a stable map, inspect every card, then add a word manually. This checks the source, language data and geography before spending time on game art.

## Work in this order

| Stage | Build | Evidence required to move on |
| --- | --- | --- |
| 1. Establish access | Test a read-only Bunpro sample. Capture a synthetic shape for stage, pagination, word identity, reading and dates. Also load the supplied CSV. | Compare vocabulary counts with the source and explain omissions. Keep the connector acceptance test open if account access is unavailable. |
| 2. Prepare the vocabulary | Build review, deduplication, bilingual enrichment, JLPT tagging and manual entry. | Import 19 example words twice with no duplicates. A mixed import contributes zero grammar items. |
| 3. Prove the geometry | Reproduce the fixed-coordinate example, then train a reference projection and place real vocabulary. | The numerical checks below pass. Known semantic neighbors cluster, old coordinates are unchanged by additions, and outliers are visible. |
| 4. Raise and name land | Implement kernels, the waterline, contour extraction, peak detection, topic naming and join history. | Compare alternative settings on real data. Each new island gets an evidence-based name. Joined peaks keep recognizable names. |
| 5. Make it explorable | Add inspection, bilingual search, JLPT highlighting, map navigation, time comparison and accessible list controls. | Complete the walkthrough below with mouse, touch and keyboard. |
| 6. Test a complete sync | Run the entire collection through the read path, reconcile totals, verify recovery and measure performance. | A repeat sync creates no false growth. Export, restore and compare the map. Record actual timings and limitations. |

A connector problem need not delay the terrain, map or word editor. Use the supplied examples for those stages and keep the live sync milestone separate.

## Repeatable walkthrough

1. Open [the interactive study](Density-Study.html). Select **Start** and set the waterline to **1.80**. Check that 16 words yield four islands.
2. Add 駅弁 and 食堂車 in order. The two upper coasts move closer. With 18 words they are still separated. Inspect 食堂車 and read “dining car” and “餐車”.
3. Select 駅そば. The count reaches 19, the upper islands join and the island list shows 11 words. 鉄道 and 食事 remain visible as separate topics.
4. Raise the waterline to **2.30**. The land separates while the word count stays at 19. Select **Reset** to return to 1.80. Select Hiking or Weather and check that each contains four words.
5. In the full product, search 鐵路便當, filter Unranked, then clear the filter. The coastline stays put. Add an unrelated word and confirm that its local area alone rises.
6. Run a Bunpro sync with a duplicate and a stage change. The total remains the same. Compare study dates, then verify that a label change and an edit to the Chinese translation did not add learning events.

Steps 1 through 4 apply to the included illustration. Steps 5 and 6 describe the future app.

## Regression cases

| Case | Expected result |
| --- | --- |
| First word at `T = 1.80` | One searchable word, peak height 1 at its exact position, no dry land |
| Two distinct words at exactly the same coordinate | Peak height 2, one patch of land at the default setting, one marker with a two-word list |
| Two spellings of the same lexical item | One contribution and both spellings searchable |
| はし with no sense or reading resolution | Review choices. 橋 and 箸 remain separate after selection. |
| Known grammar source row with a plausible noun in its explanation | Entire grammar record stays out of the map |
| Blank English or Chinese translation | Draft or review queue only, with a reason |
| Unknown Bunpro level | Preserve source value, show one of the six supported tags, use Unranked when unresolved |
| Two above-water cells touch diagonally | Separate islands until there is a four-connected path |
| Height equals the threshold exactly | The sample counts as land |
| Only new studied words are added | Height never falls at any fixed grid location. Total dry area cannot decrease. Island count can increase or decrease. |
| First observation lacks a study date | Retain an unknown date or baseline. No invented daily spike. |
| User clears a level filter, pans or zooms | Same field checksum and unchanged progress |
| Interrupted final page or changed source schema | Last complete map remains usable. Partial import is clearly identified. |
| Old and new peak names overlap after a join | Keep peak identities and combine the island heading |
| Restore from backup | Same active IDs, accepted glosses, settings, positions and study history |

## What was checked in the example

The example uses 19 authored vocabulary rows, four predefined topic labels and illustrative coordinates. A separate scientific computing calculation checked the JavaScript results for all four steps at 31 waterlines from 1.10 through 2.60, at increments of 0.05. All **124 comparisons** agreed on island count, land area to display precision and Rail–Meals connectivity. At 1.80 the four land areas in squared bandwidth units were 18.380, 20.130, 21.939 and 25.544.

The diagram logic was exercised in JavaScript with simulated controls and checked independently in SciPy. Live browser rendering was not verified. The numerical example establishes how overlapping word contributions can create a crossing. Validating placement quality, translation coverage, automatic names and real Bunpro response fields requires the production pipeline and a real sample. The example does not connect to an account.

## Definition of done

A learner can start with their actual Bunpro history, add an unranked Japanese word, inspect English and Traditional Chinese meanings, and replay how studied words raised and joined automatically named regions. Every change in terrain has a traceable cause. No grammar record, duplicate, display filter or routine resync can create progress.
