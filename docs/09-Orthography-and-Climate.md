# 09 · Climate on orthographic islands

In the optional **Orthographic islands** geography, an island groups words with similar spellings. The default Bunpro geography groups words by their English definitions. [Semantic continents](03-Semantic-Geography.md)

Its temperature tells the learner how well they know those words. Imagine a ridge formed by words containing 駅. Moist ocean air rises along one face and drops rain. The sheltered valley beyond the crest stays dry. As the learner masters those same words, the wet lowlands can become tropical rainforest and the dry valley can become hot desert. The learner can still find 駅前 on the same ridge.

## Using the local atlas

Choose **Settings → Geography → Orthographic islands**, return to the atlas, and select **Proficiency**. An island label shows its representative spelling and up to three example words. Select a word for its other studied spelling neighbors. Select a patch of land to inspect its local biome, exposure, modeled temperature, regional stage mean and rated word count. The flat chart and the globe read the same grid. Both of the semantic geographies are available in Settings.

### Geography and replay

The implemented layout version is `orthographic-ridges-v1`. Its reference is the collection’s available vocabulary on the first fit, including any saved entries. The graph compares one- to three-character written sequences after Unicode width normalization. It preserves hiragana and katakana, downweights frequent sequences and common kana endings, and gives shared kanji substantial weight. A vocabulary ID has one coordinate across its alternate spellings. Readings, meanings, study dates and SRS stages do not enter the similarity score. [Spelling graph and reference fit](../site/orthography.js)

Spelling exemplars and their strongest neighbors form short ridges. Seeded placement leaves room between unrelated families. Sparse words can lie offshore, and sufficiently close families can share one island. The browser stores reference positions and written forms per collection and layout version. Additions use the closest fitted spelling neighbor when available. Each replay date uses the same positions and contributes one hill per studied ID. Replacing the browser’s site data starts a new reference fit. [Study-date and layout handling](../site/app.js)

### Climate calibration

Sea-level temperature runs continuously from −10 °C at mean stage 0 to 34 °C at stage 4. Altitude cools the surface by up to 9 °C. These are display units for the learning model. The height conversion is `1 − exp(−height above waterline / 3)`. Each row receives ocean air from the west. Sea cells recover 7.5% of the remaining moisture deficit per grid step. Land receives background precipitation plus a bounded release during ascent, and descending air carries a diminishing rain shadow. A cell releasing less than 0.005 of a full moisture budget is arid. A release of 0.012 or more is persistently wet. Temperatures below 5 °C use the cold band, and 23 °C starts the hot band. Wet cells below freezing receive snow. [Moisture budget and biomes](../site/climate.js) · [Regional stage counts](../site/proficiency.js)

A stage change updates heat and vegetation. Rainfall depends on terrain, waterline and wind. Camera changes reuse the climate grid. Field notes and the historical legend identify the latest Bunpro import as the source of stage observations.

### Verified examples

- 駅前 and 駅長 share a ridge through 駅. 橋 and 箸 share no written feature. キラキラ and キラリ share a written sequence, while きらり retains its own script. Existing reference coordinates survive additions and stage changes.
- Equal-height sites on opposing flanks of the synthetic ridge receive about **9.2 times** as much precipitation on the windward side. Reversing the wind switches the wet slope. Flattening the ridge reduces the ratio below **1.5**. After 80 sea cells the next island receives over 99% of the first island’s coastal precipitation.
- Raising every rated word from Beginner to Master changes the sheltered floor from cold desert to hot desert and makes a wet lowland tropical rainforest. The precipitation field is identical in the two runs. Mixed and entirely unrated islands retain their genuine rated counts.
- The flat and rotated globe pick the same climate cell at overview and 12× zoom. History compares study snapshots on the chosen layout and continues to mark newly exposed land in amber. [Acceptance tests](../tests/orthography-climate.test.mjs)

## Build the land from spelling

The original atlas placed words by meaning and assigned one climate to an island or continent from its mean Bunpro stage. The design below adds a versioned orthographic layout and terrain-driven rainfall. [Current geography](03-Semantic-Geography.md) · [Current climate rules](05-Map-Design.md)

1. Build neighbors from the displayed Japanese headword. Give shared kanji and recurring written sequences more weight than a common kana ending. For kana-only words, compare sequences in their written script. 駅前 and 駅長 should be neighbors through 駅. 橋 and 箸 should gain no affinity from their shared reading はし. Keep alternate spellings attached to the same vocabulary ID so each studied item raises one hill.
2. Fit and save coordinates for a reference set using those neighbors. Anchor later additions to their closest written forms and give isolated forms a stable position. Feed these coordinates directly into the existing density and waterline calculation, bypassing semantic topic placement. Label an island with a representative shared spelling and example words. [Terrain and connectivity](../site/terrain.js) · [Current continent placement](../site/continents.js)
3. Use the resulting coast, ridges and valleys as climate inputs. Adding a studied word can raise a ridge or open a land bridge. Reviewing a word can warm or cool the land. Reconstruct each study date with one layout version so switching layouts never appears as a learning event.

## Give heat and precipitation separate causes

| Field | How to compute it |
| --- | --- |
| Temperature | Use the existing one-vote-per-rated-word mean from Beginner (0) to Master (4) as a continuous sea-level temperature. Island scale averages rated words on connected land. Where continent scale is available, retain its regional mean, including offshore members. Apply modest cooling with height so a summit can receive snow above a rainy coast. Record the mean and rated count separately from local temperature. [Stage aggregation](../site/proficiency.js) |
| Relief and wind | Measure height above the waterline on the world grid. Use a fixed, bounded conversion from density to relief so a distant new summit cannot rescale every mountain. Start with a prevailing ocean wind, west to east in atlas coordinates. Both projections use the same wind. |
| Precipitation | Sweep along the wind carrying a moisture budget. Over ocean, replenish it gradually with distance traveled over water. Over land, release a small background fraction, then release more where the air climbs. Cap each release at the moisture still available and pass the remainder downwind. Descending air warms and its relative humidity falls. This leaves a dry valley beyond the crest and lets a long sea crossing recharge the air before the next island. |
| Surface climate | Classify each land cell from local temperature and accumulated precipitation. For this first model, use normalized climate bands calibrated against the examples below. Count snowfall as precipitation. On unrated land show wet or dry exposure with temperature marked *unrated*. |

## What the map should show

| Local temperature | Arid | Moderately moist | Persistently wet |
| --- | --- | --- | --- |
| Cold | Cold desert with exposed gravel | Tundra | Snowy upland where temperatures stay below freezing |
| Mild | Dry steppe or cool desert | Grassland or woodland | Temperate rainforest |
| Hot | Hot desert with sparse cover | Open woodland | Tropical rainforest |

Use these Earth landscapes to tune the transitions.

- **Hawaiʻi** receives moist trade winds on its windward slopes and has much drier leeward lowlands. On a warm atlas island, broad wet slopes should follow the incoming wind. A low, flat island should show a much weaker contrast. [National Weather Service climate of Hawaiʻi](https://www.weather.gov/hfo/climate_summary)
- **Washington’s Olympic Peninsula** has temperate rainforest in the Hoh Valley, which can receive about 140 inches of rain per year. Sequim, in the rain shadow, receives about 16. Use this as a reference for a strong ridge. Even at mild proficiency, the windward forest should be visibly wetter than the lee. [National Park Service on the Olympic rain shadow](https://www.nps.gov/olym/planyourvisit/deer-park-area-brochure.htm)
- **The Great Basin and Mojave** give the two deserts distinct identities. The Great Basin is a cold desert in the Sierra Nevada rain shadow. The Mojave is a hot desert. A sufficiently dry atlas basin should qualify at either end of the proficiency scale. [National Park Service on hot and cold deserts](https://www.nps.gov/grba/learn/nature/deserts.htm)
- **Puerto Rico’s Luquillo forest** receives substantial rain even in its drier months. Use warm, persistently wet lowlands for tropical rainforest. Reserve lighter woodland for warm cells with a more limited moisture supply. [US Forest Service on Luquillo rainfall](https://research.fs.usda.gov/iitf/forestsandranges/locations/lef)

## Implementation and acceptance

1. **Prove the geography first.** Use a small fixture containing 駅前, 駅長, 橋, 箸 and kana-only entries. Inspect their nearest written neighbors. Change only SRS stages and verify identical word coordinates, density, coastlines and island membership. Replay a new word separately to verify that it can add land.
2. **Prove the rain shadow on a cross-section.** Build a synthetic ocean → coastal plain → ridge → sheltered valley → ocean. Sample equal-height sites on opposite flanks with identical proficiency. As a first tuning target, require the windward slope to receive at least twice the precipitation of the lee. Reverse the wind and the wetter side must switch. Flatten the ridge and the contrast must shrink. Check moisture recovery across a long stretch of sea before a second island.
3. **Prove that proficiency controls heat.** Run the same ridge once at Beginner and once at Master. Every rated cell must warm, and the precipitation field must match between runs. Tune the fixture so its sheltered floor yields cold desert then hot desert. At Master, its wet lowland must support rainforest. Test an entirely unrated island and a mixed island so missing stages never count as zero.
4. **Render one climate field in 2D and Globe.** Cache temperature, precipitation and biome on the terrain grid. Recompute moisture when terrain, waterline or wind changes. A stage edit only requires temperature and biome updates. Give wet forest a canopy texture and dry terrain sparse cover. Keep vocabulary dots in their individual stage colors. In field notes show the selected cell’s biome, exposure and regional stage mean, for example “Temperate rainforest · windward slope · mean stage 2.1/4.” [Flat chart](../site/map.js) · [Globe](../site/relief.js) · [Field notes and controls](../site/app.js)
5. **Check the learner’s view.** Replace the old three-biome assertions with the cross-section and warming checks. Select the same cell in 2D and on a rotated globe and verify the same climate description. Check that zoom leaves climate fixed, History still marks newly exposed land, and the legend explains that temperature follows proficiency and rainfall follows terrain. For historical dates, identify stages from the latest import wherever historical stage observations are unavailable. [Map-view tests](../tests/map-views.test.mjs)
