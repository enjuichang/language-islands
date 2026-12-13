# 09 · Orthographic islands

Choose **Settings → Geography → Orthographic islands** to explore similar spellings. A spelling label opens its ridge and examples. Select a word for its studied spelling neighbors. The default Bunpro geography groups words by their English definitions. [Semantic continents](03-Semantic-Geography.md)

### Geography and replay

The implemented layout version is `orthographic-ridges-v1`. Its reference is the collection’s available vocabulary on the first fit, including any saved entries. The graph compares one- to three-character written sequences after Unicode width normalization. It preserves hiragana and katakana, downweights frequent sequences and common kana endings, and gives shared kanji substantial weight. A vocabulary ID has one coordinate across its alternate spellings. Readings, meanings, study dates and SRS stages do not enter the similarity score. [Spelling graph and reference fit](../site/orthography.js)

Spelling exemplars and their strongest neighbors form short ridges. Seeded placement leaves room between unrelated families. Sparse words can lie offshore, and sufficiently close families can share one island. The browser stores reference positions and written forms per collection and layout version. Additions use the closest fitted spelling neighbor when available. Each replay date uses the same positions and contributes one hill per studied ID. Replacing the browser’s site data starts a new reference fit. [Study-date and layout handling](../site/app.js)

### Compare a spelling neighborhood

Select 駅前 on land and switch to **Proficiency** to see how familiar the nearby words are. Switch to **JLPT difficulty** with the notes open to compare their levels. Each mode weights nearby vocabulary by its distance from the selected point. Both modes work with this spelling layout and with either semantic layout. [Proficiency and JLPT difficulty](10-Proficiency-and-JLPT-Maps.md)

The spelling fixture places 駅前 and 駅長 together through 駅. 橋 and 箸 share no written feature. キラキラ and キラリ share a written sequence, while きらり retains its own script. Existing reference coordinates survive additions and stage changes. [Spelling and map tests](../tests/orthography-climate.test.mjs)
