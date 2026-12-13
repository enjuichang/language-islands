# 15 · Render your own map from a Bunpro API key

[Start here](00-Start-Here.md)  /  Builds on [01 · Bunpro sync](01-Bunpro-Sync.md) and [03 · Semantic geography](03-Semantic-Geography.md)

**Goal.** A visitor to the published site pastes their Bunpro API key and sees **their own** vocabulary atlas: the same continents, terrain, History, Proficiency and JLPT maps that Eric's atlas has. No account, no server of ours, and the key never leaves their browser except to go to Bunpro.

Two problems make this more than a form field:

1. **Browser access to Bunpro (CORS).** Can a page on GitHub Pages call `api.bunpro.jp` directly? This is unverified, and the whole design depends on it.
2. **Placement.** Eric's map positions come from an E5 + UMAP fit run in Python on Eric's machine (`scripts/bunpro-project.py`). A static site cannot run that per visitor. Another learner's words need positions without it.

## How it works today

- `scripts/bunpro-client.mjs` sends `Authorization: Token token="<key>"` with `?dangerously_authenticate_using_api_token=true` to `https://api.bunpro.jp/api/frontend/user_stats/…`. This is Bunpro's experimental settings-key method (see doc 01).
- `scripts/bunpro-import.mjs` `fetchVocabulary(read)` reads `srs_level_overview`, pages through `srs_level_details?level=<stage>&reviewable_type=Vocab` for the five stages, joins reviews to `included` vocab records, reconciles the counts and re-reads the overview to detect drift. It waits 1.1 s between requests. It is plain JS with an injected `read`, so it can run in a browser almost as is.
- `scripts/bunpro-project.py` embeds English meanings with E5, fits UMAP (cosine, `n_neighbors=20`, `min_dist=.16`), caches coordinates by vocab ID, names topics and computes neighbors. The output, trimmed by `export-public-atlas.mjs`, is `site/bunpro-atlas.json`: `{version, topics[{ja,en,zh}], words[{source_item_id, word, reading, en, zh_Hant, jlpt, srs_stage, studied_on, topic, x, y, neighbors, semantic{x,y,topic,cluster,neighbors[{id,distance}]}}]}`.
- `start()` in `site/app.js` loads `./local/bunpro.json` on localhost, then `./bunpro-atlas.json`, into the single `bunpro` collection. About 25 places in `app.js` branch on `collection === "bunpro"`.
- **Already browser-side:** density, terrain, continents (`continentalWords()`), orthographic layout (`spellingLayout()`), proficiency and JLPT grids and history. Only the semantic positions, topics, neighbors and Chinese glosses come from the offline pipeline.

## Decision 1 · Getting the data into the browser

### Step 0: a CORS spike (do this first, about an hour)

From the live site's origin (and the custom domain in `CNAME`, `language-islands.ericenjuicha.ng`), run in DevTools:

```js
await fetch("https://api.bunpro.jp/api/frontend/user_stats/srs_level_overview?dangerously_authenticate_using_api_token=true",
  {headers: {Accept: "application/json", Authorization: 'Token token="…"'}}).then(r => r.status)
```

The `Authorization` header makes this a preflighted request. It works only if Bunpro answers `OPTIONS` with `Access-Control-Allow-Origin` (our origin or `*`) and `Access-Control-Allow-Headers: Authorization`. Record the preflight and response headers in this doc. (This could not be tested while writing: the sandbox's network blocks `api.bunpro.jp`.)

**Result (2026-12-13): blocked.** Run from `https://language-islands.ericenjuicha.ng` in a desktop browser with a deliberately invalid key, the preflighted request failed with `TypeError: Failed to fetch`. A plain `GET` with no `Authorization` header failed the same way, while a `no-cors` request reached Bunpro and came back opaque, so the server is reachable but sends no `Access-Control-Allow-Origin` for this origin. A request to `api.github.com` from the same page succeeded, which rules out the browser itself. The `enjuichang.github.io` origin redirects to the custom domain, so it was not tested separately. Exact preflight headers were not captured (the browser tools don't expose them); a DevTools Network check with a real key would confirm. Consequence: **option A is off**, and the site ships **B** (export file) and **C** (localhost relay). `bunproAllowsBrowsers` in `site/my-bunpro.js` turns A on if Bunpro ever allows the origin (option E).

### Options by spike result

| | If CORS **is** allowed | If CORS is **blocked** |
| --- | --- | --- |
| **A · Direct from the browser** (recommended when possible) | Paste key → fetch → render. Nothing else needed. | Not possible. |
| **B · Drop in an export file** | Still worth shipping as a no-key path. | **Ship this.** The visitor runs a one-file exporter (`npx kotoba-islands-export` or `node bunpro-export.mjs`) built from `fetchVocabulary()`. It writes `my-bunpro.json` with no key in it, and the visitor drops that file on the site. Needs Node 20. |
| **C · Local dev server proxy** | n/a | `npm run dev` gains a localhost-only `/bunpro/*` route that forwards to Bunpro. The key goes from the browser to 127.0.0.1 to Bunpro and stays on the user's machine. This is for people who clone the repo. |
| **D · Hosted proxy** (e.g. a Cloudflare Worker) | n/a | **Not recommended.** Every user's full-account key would pass through infrastructure Eric runs. All traffic would share one IP for Bunpro's throttling. The key method is experimental, and its own parameter is named `dangerously_authenticate_using_api_token`. Revisit only with Bunpro's explicit OK. |
| **E · Ask Bunpro** | n/a | In parallel with B, ask on the [API thread](https://community.bunpro.jp/t/bunpro-api-when/100574) for CORS on the `user_stats` routes for this origin. If granted, A becomes available with no code change beyond the spike. |

The rest of this plan assumes **A, with B always available**. Both feed the same normalized snapshot, so everything downstream is shared.

## Decision 2 · Where the key lives

- **Default: memory only.** The key sits in a `type="password"`, `autocomplete="off"` field, is used for one fetch, and is dropped. Only the resulting **snapshot** (words, stages, dates, with no key) is saved.
- **Opt-in "Remember on this device"** keeps the key in `localStorage` for one-click **Refresh**, with a plain warning. **Important:** on `enjuichang.github.io` the origin is shared by *every* GitHub Pages project under that account. Any of them could read a stored key. Only offer "Remember" on the custom domain (`language-islands.ericenjuicha.ng`), or not at all, until the site moves there.
- **Never** put the key in the URL, logs, error messages, exports, the CSV or analytics. The client already sends it only in the `Authorization` header. Keep that, and keep `redirect: "error"`.
- **Content Security Policy.** Add a `<meta http-equiv="Content-Security-Policy">` to `index.html`: `default-src 'self'; connect-src 'self' https://api.bunpro.jp; script-src 'self'; worker-src 'self'; style-src 'self'; img-src 'self' data:`. This limits where a key could ever be sent. (GitHub Pages can't set headers, so it has to be the meta tag. Check that `style.setProperty` and the `history-worker.js` module worker still work.)
- **Forget key** and **Remove my Bunpro data** are separate buttons. The second deletes the snapshot and the per-collection preferences.

## Decision 3 · Placing another learner's words: a catalog layout

Precompute positions once for **Bunpro's whole vocabulary catalog**, not just Eric's studied words, and publish them. A visitor's words then only need a lookup by Bunpro vocab ID, with no ML in the browser.

### Offline (Eric's machine)

1. **Enumerate the catalog.** This needs a second spike to find which route lists all vocab items. Candidates are the JLPT decks, or per-item lookup over an ID range as documented by the community client in doc 01. Respect the rate limits, and cache by ID and source version.
2. **Fit once** with `bunpro-project.py --catalog`. Initialize UMAP with Eric's existing coordinates for IDs he has already studied (UMAP accepts an `init` array), so his published map barely moves. Fit the remaining IDs around them. Freeze the result as today's geometry cache does.
3. **Topics and continents.** The same naming step assigns a `topic` to every catalog item. `continents.js` already maps topics to the six continents.
4. **Glosses.** Extend the `.private/bunpro-zh.json` process to the catalog so that `zh_Hant` is filled for every item.
5. **Neighbors.** For each item, store its 30 nearest catalog items (ID plus cosine distance). The browser filters these to the visitor's studied set to get the "eight closest studied meanings". If fewer than 8 remain, it falls back to `surfaceDistance()` on map positions.
6. **Export** with `npm run atlas:export-catalog` to `site/bunpro-catalog.json` as compact arrays (`ids[]`, `x[]`, `y[]`, `sx[]`, `sy[]`, `topic[]`, …), and put neighbors in a separate lazily-loaded `bunpro-catalog-neighbors.json`. Measure the size. Expect roughly 1–2 MB before gzip for about 10k items. Add both files to the copy list in `scripts/build.mjs`.

The catalog holds no personal data: only Bunpro's public vocabulary plus our positions and glosses. Confirm that redistributing titles and meanings is fine under Bunpro's terms before publishing. The current public snapshot already does this for 1,614 items.

### In the browser

- `normalize(snapshot, catalog)` joins each studied vocab ID to its catalog entry and produces the same row shape as `bunpro-atlas.json`. `srs_stage` and `studied_on` come from the visitor's data. Everything else comes from the catalog.
- **IDs not in the catalog** (new Bunpro items, custom decks) are listed as **Awaiting placement** in the Vocabulary index, using the same idea as manual words in doc 02. They still appear on **Orthographic islands**, which is computed in the browser.
- **Rejected for now:** running E5 in the browser with transformers.js. The model is a large download (the quantized multilingual-e5-small weights are on the order of 100 MB), UMAP can't extend an existing fit cheaply in JS, and the positions would drift from the published map.

## User experience

**Settings → Collection** gets a **Your Bunpro map** row:

1. Explanatory text: "Paste the API key from Bunpro Settings → API. It's sent only to Bunpro and is not saved unless you choose Remember." Include a link to Bunpro's settings page.
2. Key field, **Remember on this device** checkbox (custom domain only), and a **Build my map** button. There is also a **Drop an export file** zone for option B.
3. Progress through the same steps as `fetchVocabulary()`: "Reading Adept · page 3 of 7". The 1.1 s pacing is kept, so expect about a minute for 2,000 words. The progress text is a live region. **Cancel** aborts with an `AbortController`.
4. Result: "1,932 words · 1,901 placed · 31 awaiting placement". The atlas opens on **My Bunpro map** in Semantic continents at waterline 2.60.
5. Later visits open the saved map. **Refresh** re-fetches, asking for the key again unless it was remembered, and shows new, changed and removed counts. A partial or failed fetch keeps the last complete map, as doc 01 requires.

The collection menu then shows **My Bunpro map** (the visitor's), **Eric's Bunpro atlas**, **Sample atlas** and **My collection**. A visitor's map becomes the default on that device.

## Code changes

| File | Change |
| --- | --- |
| `scripts/bunpro-client.mjs`, `scripts/bunpro-import.mjs` | Move `reader()`, `vocabularyRow()`, `kanaReading()` and `fetchVocabulary()` into `site/bunpro-fetch.js`, which runs in both Node and the browser. The scripts import from it. `localToken()` stays Node-only. Add `onProgress` and `signal` parameters. |
| `site/bunpro-catalog.js` (new) | Load the catalog, `normalize()`, filter neighbors and report awaiting-placement words. |
| `site/app.js` | Replace `collection === "bunpro"` checks with `isBunpro(collection)` so that `bunpro` (Eric's) and `bunpro-mine` share behavior. Add the Settings row, progress, refresh and remove actions. Store the snapshot in IndexedDB, since it is too large to be comfortable in `localStorage`. |
| `site/index.html` | The Settings row and the CSP meta tag. |
| `scripts/serve.mjs` | Option C proxy route, localhost-only, with the same host and `sec-fetch-site` checks as `/local/bunpro.json`. |
| `scripts/bunpro-project.py`, new `scripts/export-catalog.mjs` | Catalog fit and export. |
| `scripts/build.mjs` | Add the new site modules to `names` and copy the catalog files. |

## Implementation status (first PR)

- **Done:** `site/bunpro-fetch.js` shared by the scripts and the browser, with `onProgress`, `signal` and `paced()` (1.1 s pacing, pause on 429 with `Retry-After`). Option B exporter `scripts/bunpro-export.mjs` (`npm run bunpro:export`); `npm run build` inlines the fetch module into a one-file `dist/bunpro-export.mjs` that the settings page links to. Option C relay `/bunpro/srs_level_overview|srs_level_details` in `scripts/serve.mjs`. `site/bunpro-catalog.js` (`readSnapshot`, `normalize`, `nearestMeanings`, `snapshotChanges`), `site/my-bunpro.js` (Settings row, IndexedDB snapshot, Remember only on the custom domain, Refresh, Forget key, Remove), `isBunpro()` in `app.js`, the CSP meta tag, and `scripts/export-catalog.mjs` (`npm run atlas:export-catalog`).
- **Interim catalog:** until `site/bunpro-catalog.json` exists, the browser uses Eric's published atlas as a partial catalog. A visitor's words that Eric has studied are placed; all others are listed as **Awaiting placement** and still appear on Orthographic islands.
- **Still to do on Eric's machine:** the catalog enumeration spike, `bunpro-project.py --catalog` writing `.private/bunpro-catalog-atlas.json` in the `bunpro-atlas.json` row shape (with up to 30 neighbors per item), then `npm run atlas:export-catalog`, and the license check before publishing it.

## Phases

1. **Spikes:** CORS from both origins, and catalog enumeration. Write the results into this doc.
2. **Catalog:** fit, export, and confirm that Eric's map is visually unchanged.
3. **Shared fetch module and option B (file drop).** This works whatever the CORS result.
4. **Option A (paste a key)** if the spike passed. Otherwise option C, plus the request to Bunpro.

## Checks

- Unit tests: `normalize()` with an ID missing from the catalog, a grammar record, a stage overlap and an undated word. Neighbor filtering returns 8 studied items when available and falls back otherwise. The existing pagination tests in `tests/bunpro-import.test.mjs` pass against the moved module.
- With Eric's own key, the visitor flow produces the same words, dates and stages as the published `bunpro-atlas.json`, and positions within a small tolerance.
- Network panel: the only requests carrying the key go to `api.bunpro.jp`, and the key appears in no URL. With "Remember" off, after a reload the key is in neither `localStorage` nor IndexedDB.
- Throttling: a mocked 429 with `Retry-After` pauses and resumes, and Cancel leaves the previous map intact.
- An export file from option B renders identically to option A for the same account.
