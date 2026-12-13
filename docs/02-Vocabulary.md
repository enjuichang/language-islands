# 02  ·  A word in, a word on the map

[Start here](00-Start-Here.md)  /  Next  [Semantic geography](03-Semantic-Geography.md)

**Goal.** Add a word during a lesson in a few keystrokes. Import years of vocabulary without manufacturing a giant spike in today's progress. Every word visible on the map must have a reading, a selected meaning, English, Traditional Chinese and one of six JLPT tags.

## Bring in Bunpro first

Use [Bunpro sync](01-Bunpro-Sync.md) as the normal starting point. Preview the number of distinct studied words, duplicates and items needing a reading, sense or translation. The same checks below apply to synced and manually entered vocabulary. The example and manual tools also work independently of a connection.

## Add a single word

1. Press **A** or choose **Add word** from the world or island view. Keep the map visible behind the form.
2. Type `えきべん` or `駅弁`. Show the spelling, kana reading and short English and Traditional Chinese meanings together. For `はし`, offer distinct choices including 橋 (bridge, 橋) and 箸 (chopsticks, 筷子). Never pick solely by pronunciation.
3. Preview the projected position and up to two related words already nearby. Show a level chip, **Studied** and **Save for later**. If the meaning belongs elsewhere, show where it will surface and offer **Review meaning**. The selected island never forces an unrelated word into that position.
4. Save once. A studied word lights up at its projected position. Update density and explain any change in the coastline. An isolated word stays visible in the water. A saved-for-later word lives in the list until studied. Offer **Undo** and **Add another**. An existing matching sense opens its current record with **Mark studied** or **Edit**.
5. When lookup fails, allow manual completion. Save incomplete input as a private draft, with the missing fields named. A draft has no marker, progress credit or bridge effect.

## What counts as vocabulary

Classify the selected meaning before activation. Apply the same rule to manual input, imports, edits, suggestions and any future connectors. A dictionary hit alone is insufficient.

| Input | Outcome | Reason |
| --- | --- | --- |
| きっかけ, 納得, 際立つ, やり切る | Accept | Lexical noun, verbal noun, verb and compound verb |
| 食べました | Offer 食べる for confirmation | Conjugations map to the learned base word |
| 駅弁, 駅そば | Accept after sense selection | A compound can name a single thing |
| は, を as particles, 〜ている, 〜わけではない, 〜にしても | Exclude | Particles, auxiliaries and grammar constructions |
| もの meaning “thing” versus 〜ものだ | Accept the noun sense only | Decide by meaning and use |
| A whole sentence, a conjugation chart, a kanji component | Exclude as a record | Offer to extract candidate words for review |
| Unrecognized slang or a fixed idiom | Review | Accept a lexical meaning after confirmation, never a reusable grammar template |

Use dictionary part of speech and sense restrictions first. Flag placeholders, sentence-like input, ambiguous function words and grammar-deck metadata for review. A leading tilde is a clue, never the only rule. Do not import grammar explanations, generate grammar islands or send rejected rows to the embedding model.

## Resolve meaning and translations

| Field | Default source | When uncertain |
| --- | --- | --- |
| Headword, reading, word class, English | Local, versioned [JMdict Japanese-English data](https://www.edrdg.org/jmdict/j_jmdict.html) or the learner's supplied values | Offer compatible spelling, reading and sense combinations. Allow a custom lexical entry. |
| Traditional Chinese | Supplied `zh_Hant`, then a previously approved translation for this sense, then a proposed translation from a configurable local translator | Present Japanese, reading and the selected English gloss together. Ask for confirmation or a manual translation. |
| JLPT | Personal override, then a valid Bunpro or confirmed import tag, then a pinned [OpenJLPT vocabulary file](https://github.com/evanclan/OpenJLPT), otherwise `Unranked` | Explain an unmatched or conflicting entry. Allow correction. |

Use Taiwan wording as the initial preference and `lang="zh-Hant"` for Chinese. A translation proposal should contain a concise equivalent, without explanations or unrelated senses. For example, keep `手紙・てがみ・letter・信件` together. Copying the Japanese characters into the Chinese column would change the meaning. Flag simplified-only forms for review, allow valid shared characters such as 雨, and never assume a script conversion fixes a mistranslation.

Cache accepted translations by dictionary release, entry, chosen sense and locale. Preserve human edits across refreshes. For a large deck, show one review grid with **Accept selected** and a separate queue for conflicts. Manual bilingual input always works, even before any translator is installed. A cloud translator would require a separate choice to send data off-device.

### One tag per word

Use exactly `N5`, `N4`, `N3`, `N2`, `N1` or `Unranked`. The [JLPT FAQ, section 4](https://www.jlpt.jp/sp/e/faq/) explains why the revised test has no published exhaustive vocabulary specification. Explain that the tags are study estimates in the filter help. `Unranked` covers missing, ambiguous or deliberately unassigned matches and has no implied difficulty.

Match dictionary entry ID plus compatible reading and form, falling back to an unambiguous normalized form and reading. Use only vocabulary rows from the level data. A level associated with the whole dictionary entry is labeled as such. Store source, source version and user override separately. A tag edit changes only the chip and counts. Never use level to place a word, compute distance, complete a bridge or infer the learner's proficiency.

## Import a file or paste a list

Start with [Sample-Words.csv](Sample-Words.csv). The 19 rows are fictional study data with illustrative level selections. Use a separate preview collection for them. Delete the example rows to use the header as a template.

```csv
word,reading,en,zh_Hant,jlpt,status,studied_on
電車,でんしゃ,electric train,電車,N5,studied,
駅弁,えきべん,boxed meal sold at a railway station,鐵路便當,Unranked,studied,2026-12-01
```

- Accept UTF-8 CSV or TSV, a pasted column, or mapped spreadsheet headers. Only `word` is required at intake. Require all display fields before activation. Allow a custom column for a stable source ID.
- Preview counts for **Ready**, **Already here**, **Needs review** and **Excluded**. Let the learner map columns, select rows, choose a common status and confirm the preview. Coordinates and topic names are computed downstream.
- A blank status defaults to **Saved**. **I have studied these** includes selected rows in the terrain. An undated studied word belongs to the starting collection. Never assign its import date as the study date. Preserve a supplied local date with its precision.
- Normalize matching keys with Unicode NFKC, trim exterior spaces and use kana folding for lookup. Keep original display spellings and Japanese long vowels. Use a dictionary identity plus sense or a reviewed local ID. Merge verified aliases, such as 弁当 and べんとう for the same meaning. Never merge by reading or English gloss alone.
- Resolve conflicts in preview. A second import cannot silently demote a studied word, overwrite an edited translation or reset a date. Saving an unchanged file twice adds zero words and zero events the second time.
- Commit valid rows in one batch. Keep unresolved rows in the review queue with line numbers and reasons. Display one map change summary with a single batch undo. Preserve later independent edits when undoing.
- Export editable UTF-8 CSV plus a versioned full backup for IDs, aliases, source links, confirmed meanings, history and layout. Test a restore in an empty collection.

## Counting rule

A marker represents one selected word meaning. Maintain a stable lexical ID for grouping verified spelling variants and related senses of one word. The headline counts distinct studied lexical IDs. If several senses are active, show the separate meaning count in detail. Each word has one primary meaning for island totals, JLPT totals and placement. Secondary senses appear as linked details and may be promoted to primary. They never add a second contribution to the density field. Distinct lexical entries such as 橋 and 箸 count separately.

## Ready to ship

- [ ] Type きっかけ, choose a meaning, fill both translations and find it by any of the three languages or kana.
- [ ] Paste 橋, 箸, は and 〜わけではない. With readings and senses confirmed, exactly two words can reach the map.
- [ ] Import the example twice. The result stays at 19 studied words, including 16 with unknown study dates.
- [ ] Review a mistaken translation, change a tag and restore a backup. Both corrections persist.

Keep the upstream source notices and field provenance with each data snapshot. Check the [EDRDG dictionary terms](https://www.edrdg.org/edrdg/licence.html) and [OpenJLPT attribution details](https://github.com/evanclan/OpenJLPT#license) when packaging data or exports.
