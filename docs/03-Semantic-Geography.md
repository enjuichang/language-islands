# 03  ·  Give each meaning a lasting position

[Start here](00-Start-Here.md)  /  Next  [Terrain and bridges](04-Terrain-and-Bridges.md)

**Design rule.** Similar meanings should tend to be neighbors. Study activity determines how high the ground rises at those locations. The same vocabulary should stay in the same place as more words arrive.

## Semantic continents in the local atlas

The default Bunpro geography uses the English definition of each vocabulary ID. For example, two differently written entries with the same English definition receive the same meaning vector. A shared kanji, reading, JLPT level or stage earns no similarity score. When Bunpro lists several senses in one definition, the atlas embeds them together.

1. **Measure meaning.** Run the pinned multilingual E5 model locally on the English gloss with its query prefix. The local WordNet 3.0 dictionary adds context for short definitions. The lookup uses supplied alternatives and qualifiers, then tagged usage frequency. An ambiguous entry can still receive an imperfect sense or topic label. Normalize each vector to unit length. Cosine distance is `1 − vᵢ · vⱼ`. Identical vectors have distance zero. The word card lists the eight closest studied entries across the whole collection, ordered before rounding. Selecting one takes you there. Earlier study dates use the eight closest entries available on that date, or all available neighbors for a smaller collection.
2. **Find groups before naming them.** Ward clustering merges nearby gloss vectors into small neighborhoods. The target is about eight entries per neighborhood on a full atlas. Compare the neighborhood’s mean topic scores against 41 English topic descriptions. Its best match supplies the subtopic and one of six broad continent names. This gives close meanings with different spellings a shared home.
3. **Lay the groups on a sphere.** Six starting locations cover both hemispheres. Each date’s cross-continent neighbor links account for 80% of the spacing target when links are available. The separation of the groups’ mean gloss-projection coordinates supplies the balance. Each continent keeps a pull toward its starting location. Within it, clusters begin at their projected meaning coordinates. Their strongest semantic links attract them, even across boundaries, and crowded clusters spread apart. The available room depends on the nearest continent. Individual words retain an offset from their cluster center.
4. **Raise the land.** Each studied ID raises one Gaussian hill with a 2.8° angular bandwidth. The terrain uses great-circle distance even where the flat chart cuts a continent in two. Joined coasts, local proficiency and JLPT distributions, and focused island history follow the same longitude seam. Nearby offshore words can contribute to the colors on either shore.

Map distance is approximate. A pair can be separated by ocean and still appear near the top of **Closest meanings**. The card displays the underlying cosine distance to three decimals. Study dates, waterline and proficiency do not change that score. The reference projection is cached by gloss and model version. Membership and labels can change on a new import as more meanings become available. [Local projection and grouping](../scripts/bunpro-project.py) · [Spherical layout](../site/continents.js)

### Checks on the 1,614-entry local atlas

| Measurement | Previous continents | Semantic continents |
| --- | ---: | ---: |
| Eight closest gloss neighbors also among the eight closest globe positions | 12.9% | 34.2% |
| Eight closest gloss neighbors among the twenty closest globe positions | 19.1% | 42.8% |
| Largest sampled distance to the nearest word | 60.7° | 28.9° |

A direct vector search reproduced the word-card rankings in 3,988 checks covering first-study dates, the median study date and the latest atlas. For example, 電車 (train) ranks バス (bus) first at 0.106 and 乗り換え (transfer) second at 0.113.

The first two rows average over every word using the same gloss-distance ranking for both layouts. The last row samples 2,048 nearly evenly spaced points on the sphere and records the largest great-circle distance to a studied word. This measures the largest gap in vocabulary coverage. The waterline controls how much of that vocabulary forms visible land. [Map-view regression tests](../tests/map-views.test.mjs)

## Original islands and reference-map design

Prepare a reference vocabulary wider than the words currently studied. For a first version, use the N5 to N1 vocabulary lists joined to dictionary senses, plus the learner's unranked and custom words. Keep the reference set versioned and separate from personal progress. An unstudied reference point helps position other words and contributes exactly zero elevation. It is invisible to the learner.

| Step | First implementation | Reason |
| --- | --- | --- |
| Select meaning | Use headword, kana and one concise, disambiguated English definition. Keep unrelated senses separate in the reference set. | はし alone cannot distinguish 橋 from 箸. |
| Embed | Start with local [multilingual E5 small](https://huggingface.co/intfloat/multilingual-e5-small). Prefix both sides of the similarity comparison with `query: ` and L2-normalize vectors. Cache by model revision, template and sense ID. | A repeatable baseline for Japanese and English. |
| Compare | Compute cosine similarity `s(i,j) = vᵢ · vⱼ` and distance `1 − s(i,j)`. Use the closest neighbors by rank. | Raw similarity scores are model dependent. A single global score cutoff can mislead. |
| Project | Fit [UMAP](https://umap-learn.readthedocs.io/en/latest/transform.html) once on the reference set with cosine distance, 2 dimensions, 20 neighbors, minimum distance 0.2 and seed 42 as a starting experiment. Save the fitted model, IDs and coordinates. | Nearby meanings can share a patch of sea. Reuse the projection for future words. |
| Scale | Subtract the reference median per axis. Divide both axes by the same robust scale, initially the median reference distance to the eighth nearest distinct word in 2D. Persist that transform. | The terrain bandwidth has one meaning across all sessions and dates. |
| Place a new word | Reuse exact sense coordinates. Otherwise transform just that meaning against the frozen model and cache the result. Inspect its nearest semantic neighbors to catch ambiguous matches. | One addition must never shuffle the rest of the map. |

Example input to the encoder is `query: 駅弁 (えきべん) | boxed meal sold at a railway station`. The English gloss defines the chosen sense. Keep Traditional Chinese in the card and search index. Test a trilingual input variant only if it improves the evaluation below.

Exclude JLPT, Bunpro stage, review numbers, learning dates, deck names, island labels and UI language from the vector. A spelling correction that preserves identity can keep its existing coordinate. An actual sense correction calls for a local move and an explanation in history.

### Distances between islands

For each named peak, take a central sample of its studied members, using at most 20 members closest in meaning to its medoid. A medoid is the member with the smallest average semantic distance to its peers. Unit-normalize their mean vector to obtain a topic vector. Use `1 − cosine(topic A, topic B)` to rank related topics. For an entire island, average its member vectors using one vote per word, normalize and apply the same distance. Use the same snapshot for both comparisons.

Show **Nearby meanings** from these rankings, with example shared concepts. Screen distance is an approximation. A flat map cannot preserve every high-dimensional distance, and [UMAP can distort density](https://umap-learn.readthedocs.io/en/latest/faq.html). Label the map as a view of studied words in projected space. Assess both local neighborhoods and distances between topics before choosing the projection. Never draw an artificial path to reconcile a poor projection.

## Name islands automatically

Run this after the land mask has been calculated. Keep a distinction between a **topic** around a peak and an **island** of connected land. A single island can retain two or more names after a merge.

1. **Find peaks.** Detect regional maxima above the waterline. Collapse a plateau to a single representative. Ignore minor bumps for naming if their height above the joining saddle is less than `0.25` density units. This suppresses duplicate labels and leaves the coastline intact. Always retain at least one label for each island.
2. **Assign words.** Use a watershed on the negative field inside each connected component, seeded by the retained peaks. Assign each word on land to one basin using its nearest grid sample. Break ties by stable peak ID. Submerged words remain inspectable in **Open water**. The sum of basin counts and open-water words must equal the world count.
3. **Select examples.** Take up to eight central, distinct words per basin. Prefer words semantically close to the medoid and distinctive relative to neighboring basins. A word near the saddle should rarely name both sides.
4. **Propose a short topic.** Rank a starter set of Japanese topic labels with English and Traditional Chinese translations against the representative words, using the same embeddings. Score each by its average similarity to that basin minus half its average similarity to the nearest competing basin. For a single basin, omit the comparison. The label list is a naming aid and cannot change coordinates or land.
5. **Handle unfamiliar topics.** If a label is weak or the runners-up are close, use two representative headwords, such as `納得・理解`. Optionally ask a local language model for a short concrete category supported by at least two representatives. Provide only the selected words and glosses. Reject generic names such as “Other” and labels based on JLPT, part of speech or grammar. One-word labels are fine for a tiny emerging patch.
6. **Preserve identity.** Match old and new basins by member overlap, with peak distance as a tie-breaker. Reuse the old ID and label unless a replacement scores materially better across two complete syncs. On merge, keep constituent labels and use a combined island heading. On split, prefer the prior IDs with the strongest overlap. Keep prior names searchable.

| Representative words | Main label | English | Traditional Chinese |
| --- | --- | --- | --- |
| 駅, 電車, 切符, 線路 | 鉄道 | Rail | 鐵路 |
| ご飯, 弁当, そば, 食堂 | 食事 | Meals | 餐飲 |
| 登山, 山頂, 登山道, 尾根 | 登山 | Hiking | 登山健行 |
| 雨, 雲, 風, 天気 | 天気 | Weather | 天氣 |

A joined **鉄道・食事** island can keep 鉄道 and 食事 over their own peaks. At world scale, show the combined title only if it fits. The label never changes which words connect.

## Prove the map is semantically useful

- Create a small hand-judged evaluation set across concrete words, abstract words, verbs, compounds and unranked expressions. Include 納得, きっかけ, やり切る and the two senses pronounced はし. Reserve some examples until tuning ends.
- Compare Japanese headword alone against the selected-sense template. Check whether at least 4 of the top 5 semantic neighbors are defensible on average. Record the scores by word class and review bad examples.
- Measure how many of the original 10 nearest neighbors survive in the 2D top 20. Compare projected distances between topic centers with the original cosine distances using rank correlation. Try an alternative projection or landmark multidimensional scaling if global topic ordering is poor. Do not judge quality from coastline aesthetics alone.
- Review the first 20 suggested labels with their top examples. Target at least 16 clear and accurate names. Check that unseen words and repeated changes in study stage do not rename an island.
- Save coordinates and labels, introduce 100 new words, and verify zero movement of old coordinates within the current version. Before a projection upgrade, preview a separate version, align shared anchors, retain the old snapshot and keep remapping out of the learning timeline.

These are proposed tests. The [worked map](Density-Study.html) uses fixed example positions so its density behavior can be tested independently of any embedding model.
