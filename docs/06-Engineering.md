# 06  ·  Build a personal atlas

[Start here](00-Start-Here.md)  /  Next  [Build sequence and tests](07-Build-and-Tests.md)

**Suggested stack.** A local, single-user web app. Use Next.js with TypeScript for the map and forms, a Python FastAPI service for Bunpro and calculations, and SQLite for personal data. This keeps the first release usable on one laptop without a hosted account. The downloadable example is a separate, standalone illustration.

## Architecture

```mermaid
flowchart TD
    A["Bunpro read adapter"] --> C["Validate and match words"]
    B["Manual entry or CSV"] --> C
    C -->|Ambiguous| D["Review queue"]
    D -->|Confirmed| C
    C -->|Complete vocabulary| E["Word records and events"]
    F["Frozen reference projection"] --> G["Resolve coordinates"]
    E --> G
    G --> H["Publish density field"]
    H --> I["Coasts and peaks"]
    I --> J["Automatic topic names"]
    J --> K["Map and history"]
    E --> L["Search and word cards"]
    L --> K
```

| Module | Responsibility | Keep outside it |
| --- | --- | --- |
| Web UI | Canvas 2D terrain, SVG labels, accessible HTML controls and lists | Credentials, translation secrets and model fitting |
| Source adapters | Read-only Bunpro sync, manual input or CSV normalization, coverage and retry | Placement, naming and level inference |
| Lexicon | Sense validation, deduplication, bilingual glosses, level provenance and review queue | Study-stage scoring |
| Projection | Local embedding cache, cosine neighbors, frozen coordinates and model versions | User history and JLPT filtering |
| Terrain | Raster accumulation, connected components, saddles, contours, peak basins and spatial queries | Hand-authored connections |
| Naming | Rank topic labels, keep supporting examples and track identity through joins | Changing the density field |
| History | Study events, snapshot revisions, corrections and reproducible comparisons | Treating a display change as a new word |

## Data to persist

| Record | Minimum fields and invariants |
| --- | --- |
| `lexeme` | Local ID, canonical headword, reading, aliases, primary sense ID, lifecycle state, first study date, date basis. One contribution per eligible lexical ID. |
| `sense` | Local ID, lexeme ID, dictionary key and release, word class, English, Traditional Chinese, approval state and provenance per field. Retain a local ID if dictionary senses are reordered. |
| `level_assignment` | Lexeme ID, normalized six-way value, raw source value, source release, optional personal override. |
| `source_link` | Unique source, account and item ID tuple, lexical ID, last seen, SRS stage and source timestamps. Store only the progress facts used. |
| `import_run` and `pending_row` | Run ID, source, page checkpoint, counts, coverage status, unresolved fields, diagnostic and durable idempotency key. Keep access material out of both. |
| `event` | Stable event ID, lexical ID, effective time or baseline, observed time, event type, previous and new value, source run and optional reversal ID. |
| `projection` and `coordinate` | Version, model revision, input template, corpus digest, scale, seed, sense ID, vector cache key, x and y. One position per version and sense. |
| `map_revision` | Event cutoff, projection and parameter versions, bandwidth, threshold, cell spacing, grid origin, raster locations and publish status. |
| `component` and `peak` | Revision-local geometry, member IDs, summit location, persistent label ID, three display names, confidence, supporting words and prior IDs. |
| `change` | Previous and current revisions, affected peak IDs, trigger, joining height and top contributing words. Derived and rebuildable. |

Use a transaction for accepted records and their events. Build each new map offscreen, validate counts and then atomically swap the current revision pointer. On failure, retain the previous revision and show which updates are pending. Replaying an unchanged event batch must be a no-op.

## Local API contract

These paths belong to this project. They make no claims about Bunpro's URL structure.

| Method and path | Result |
| --- | --- |
| `POST /sync/bunpro`, `GET /runs/{id}` | Start one read job and poll staged, reviewed and published counts. Return an existing job on a duplicate request. |
| `POST /imports/preview`, `POST /imports/{id}/commit` | Map CSV columns, return row outcomes, then commit selected valid rows against the preview version. |
| `POST /words/preview` | Suggest readings, matching senses, both glosses, level, nearby words and a candidate position without changing terrain. |
| `POST /words`, `PATCH /words/{id}` | Add, mark studied, correct or archive a word. Include an idempotency key and expected record revision. |
| `GET /words?q=...` | Search normalized forms, readings and glosses. Support filters, an island ID, date, revision and pagination. |
| `GET /map?at=...` | Return revision, coverage dates, bounds, grid metadata, level counts, peak labels and a density tile manifest. |
| `GET /map/{revision}/tiles/{x}/{y}` | Retrieve a compressed, versioned field tile. Use the same tile for threshold previews and local hit testing. |
| `GET /map/{revision}/islands/{id}` | Return topic names, word pages, all six counts and semantic neighbors. Reject mismatched revisions. |
| `GET /changes?from=...&to=...` | Return words added, corrections, new land, joins and evidence. Specify whether dates are observed or supplied. |
| `POST /settings/terrain`, `POST /undo/{run_id}` | Save a waterline or reverse eligible effects of one batch. Neither action earns a study event. |

**Failure cases.** On ambiguous input, return the alternatives with the draft. On a stale edit, return a conflict with the changed fields. A cancelled sync never publishes a half-filled snapshot. A word saved during a sync stays in the event log and is included before the next publish.

## Computation and rendering

1. Build the reference projection offline. Cache float32 vectors and a versioned local index. Exact cosine search is a reasonable starting point at personal collection scale. Benchmark before adding a separate vector database.
2. For each eligible new ID, add its truncated kernel into affected tiles on a canonical grid. Use world-aligned tiles with enough neighboring data to avoid seams. On removal, subtract the prior contribution and periodically compare against a full rebuild.
3. For the initial implementation, relabel the whole active mask after a batch. For larger maps, join four-connected labels across tile edges. Recompute affected boundaries on splits. Compare with a full rebuild in tests. Avoid a full-resolution array spanning empty parts of an unbounded map.
4. Use a background process for model and raster jobs. Keep one writer to SQLite. Use a web worker for local threshold previews and contour drawing. A preview can change the displayed component count but cannot rewrite the stored event history.
5. For panning and word inspection, index visible points in a spatial grid, cache tile images by revision and draw only in-view labels. A hover should not query Bunpro or call a language model. Use cached cards and prefetch the selected island.
6. Save periodic checkpoints plus event deltas. Compare historical states under one parameter set. Keep coarse render tiles for overview and canonical cells for topology. Zoom and display density are independent.

## Operational boundaries

Run locally by default. Cache the latest complete map for offline exploration. Keep Bunpro access isolated in the adapter, redact source data in diagnostics and require a separate choice for any remote translation service. Provide a local backup/restore flow including dictionary and projection versions. Avoid redistributing a third-party corpus inside backups. Multi-device hosting, public sharing and account management are later decisions.

**Initial performance goals.** On a documented laptop with 10,000 studied words, target cached-map display in two seconds, local hover feedback within 100 ms and smooth panning at 30 frames per second or better. Measure cold model setup and network import separately. Report observed values before claiming these targets.
