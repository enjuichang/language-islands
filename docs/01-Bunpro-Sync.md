# 01  ·  Read vocabulary progress from Bunpro

[Start here](00-Start-Here.md)  /  Next  [Word rules](02-Vocabulary.md)  /  [Build sequence](07-Build-and-Tests.md)

**Primary route.** Start with Bunpro's per-word study records, then merge any words added directly to the map. The connector reads progress in one direction. Adding a word to the map has no effect on Bunpro's review queue.

## What to verify first

The [Bunpro team's April 2026 posts, especially 29 and 32](https://community.bunpro.jp/t/bunpro-api-when/100574?page=2) describe access for hobby projects and the removal of the legacy `/api/user/**` routes on April 21. The [community reference](https://github.com/cbullard-dev/bunpro-community-api) describes a changing interface and throttling. A [community client](https://pkg.go.dev/github.com/jbeshir/mcp-servers/bunpro/internal/client#Client.GetSRSLevelDetails) documents paginated reviews by stage, a vocabulary type, included records and individual word lookup. These are implementation leads. No private account or live response was used to make these plans.

Verify the API access available to this account against the current Bunpro instructions. Use the account's supported access method. Do not assume that a key, permission set or response shape in an older example works today.

| Check | What the first development test must establish |
| --- | --- |
| Scope | Can it enumerate distinct studied vocabulary, including completed items and words with no reviews due? Upcoming reviews and aggregate totals alone cannot reconstruct a map. |
| Identity | Is there a stable vocabulary item ID, separate from a review ID? Can title, reading, sense or dictionary ID and level be joined to it? |
| Dates | Is a first study timestamp supplied? Check the meaning against the account UI. A last review timestamp cannot substitute for it. |
| Counts | Compare each stage with the account's vocabulary view. Record how self-study, manual mastery, deleted items, custom decks and duplicate reviews are represented. |
| Limits | Verify paging, rate limits, retry headers and permission to retrieve details. Keep a minimal synthetic response fixture for each shape. |

**Success criterion.** A read-only sample reconciles with the vocabulary view, includes an item that is not due, and identifies a real studied word unambiguously. If access is limited, show exactly which records were covered, keep the last complete map, and offer [paste or file import](02-Vocabulary.md). Never treat a partial result as a complete collection.

## Adapter and sync sequence

The names below are local adapter operations. Resolve the actual routes and response keys in one implementation module after the access check.

1. **Connect.** Store the credential in a local secret store on the backend. Exclude secrets from the browser bundle, logs, screenshots, exports and backups. Use only the minimum read capability. Provide **Disconnect** and **Remove local data** as separate actions.
2. **Read coverage.** Prefer a complete personal vocabulary listing if available. Otherwise read the vocabulary SRS overview, then page through stage details. The community client lists Beginner, Adept, Seasoned, Expert and Master. Recheck available stages at runtime. Reconcile any extra studied categories separately.
3. **Collect in a staging table.** Filter vocabulary at the source where possible. Allow only verified vocabulary types per endpoint, such as `Vocab`. Drop grammar before any text enrichment. Quarantine unknown types, skip ghost duplicates and merge stage overlaps by account and vocabulary ID. A bookmark or deck membership alone adds no density.
4. **Resolve words.** Join included vocabulary data first. Batch or cache missing detail lookups by item ID and source version. Cross-match manual entries using the [same identity rules](02-Vocabulary.md). Keep unresolved records in **Needs review**. Preserve any personal corrections.
5. **Publish once.** Check all pages, source counts and consistency. If stages shifted during paging, retry the affected pages or keep the snapshot incomplete. Compare against the previous successful import. Publish a single change set, recompute affected terrain, and show **new / updated / unresolved / excluded** with last successful sync time.
6. **Refresh.** Start with **Sync now** and one refresh on opening if the last success is over 24 hours old. Use a change cursor only if verified. Otherwise recheck paginated records with cached details. Avoid parallel bursts. On throttling honor retry instructions and back off. On denied access, stop and retain the last map. Never erase a word just because one request omitted it.

## Example of the internal record

This is synthetic data after normalization. It is deliberately independent of Bunpro's wire format.

```json
{
  "source": "bunpro",
  "source_item_id": "demo-17",
  "kind": "vocabulary",
  "word": "駅弁",
  "reading": "えきべん",
  "en": "boxed meal sold at a railway station",
  "zh_Hant": "鐵路便當",
  "jlpt": "Unranked",
  "raw_level": null,
  "srs_stage": "Beginner",
  "status": "studied",
  "studied_on": "2026-12-01",
  "date_basis": "source_first_study"
}
```

### One studied word contributes once

| Source observation | Map behavior |
| --- | --- |
| First confirmed study, or already known on entry | Include the completed bilingual word at unit weight. Track manual mastery separately. |
| Any later review, correct answer, lapse or stage change | Update the SRS detail only. The land stays stable. |
| Same word in two decks or a manual entry later matched to Bunpro | Link both sources, keep one contribution and the earliest credible study date. |
| Unstarted, wishlisted or ambiguously classified | Keep out of the active field until resolved. |
| Source level outside N5 through N1 | Preserve the original value. Show Unranked unless a trusted vocabulary match or personal correction supplies a level. |
| Newly observed without a reliable first-study date | Mark the first sync as **Starting collection**. Later differences are **First seen**, with a separate observation date. |
| Item absent after a complete refresh | Flag for review. Only explicit local removal, a corrected duplicate or a confirmed exclusion subtracts its contribution. |

The initial metric is **words studied**, including early SRS stages. This measures vocabulary breadth. Show mastery separately. Do not convert repeated practice, raw review counts or a cumulative SRS streak into extra word mass.

## Integration tests

- [ ] Mock three pages with an overlap, a grammar record, a ghost review and a completed vocabulary item. The published ID set equals the unique eligible items.
- [ ] Fail page two, resume, then sync twice. The first failure preserves the old map. Identical successful snapshots produce no further changes.
- [ ] Bring in a personal word after it was entered manually. Exactly one marker remains and the corrected Chinese gloss survives.
- [ ] Simulate missing dates and a changed field name. Keep valid records, identify coverage problems, and never invent an acquisition date.
- [ ] Inspect the outbound operations and a backup. There are no remote writes and no exported credentials.
