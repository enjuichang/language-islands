# 17 · Your own WaniKani and Anki maps

[Start here](00-Start-Here.md)  /  Builds on [15 · Your own Bunpro map](15-Bring-Your-Own-Bunpro-Key.md)

**Goal.** A visitor who studies with WaniKani or Anki instead of Bunpro gets the same thing doc 15 gives Bunpro learners: their own vocabulary atlas, built in their browser, with no account and no server of ours. Each service becomes its own collection (**My WaniKani map**, **My Anki map**) next to **My Bunpro map**, so a learner who uses more than one can compare them.

## What is shared with the Bunpro map

- **Placement.** Doc 15 places words by Bunpro vocabulary ID against the catalog (or, until the catalog is published, Eric's atlas). WaniKani and Anki words carry no Bunpro ID, so `site/learner-snapshot.js` matches each word to a catalog item first:
  1. headword plus reading (katakana readings fold to hiragana; full-width forms and a leading or trailing 〜 are ignored),
  2. otherwise a headword that names exactly one catalog item,
  3. otherwise an alternate spelling that names exactly one item.

  Homographs that the reading can't settle stay unplaced rather than guessing. Two of the learner's items for one catalog word (two Anki notes, say) become one word at the more advanced stage and the earlier date. Matched words take the catalog's headword, meaning, JLPT level, topic, position and neighbors, and the learner's stage and date. Unmatched words are **Awaiting placement**, appear on **Orthographic islands**, and get a position once the catalog includes them.
- **Rows.** `placeByHeadword()` rewrites a learner snapshot into the Bunpro snapshot shape, and the existing `normalize()` does the rest, so terrain, continents, History, Proficiency and JLPT all work unchanged.
- **Storage.** The tokenless snapshot is saved in the same IndexedDB store as the Bunpro snapshot, under the service's name. The token stays in memory unless the visitor ticks **Remember**, which is offered only on the custom domain for the reason doc 15 gives.
- **Collections.** `app.js` keeps a `myMaps` table (`bunpro-mine`, `wanikani-mine`, …). Every visitor map behaves like `bunpro-mine` did: default waterline 2.60, Semantic continents, closest meanings with the map-distance fallback, and its own Remove button that clears its cached layout and preferences.

## WaniKani

WaniKani's [API v2](https://docs.api.wanikani.com/) is official, and its documentation says CORS is turned on for client-side use, so this is doc 15's **option A** with no exporter or relay.

- **Token.** A personal access token from WaniKani Settings → API Tokens. The default read-only token is enough. It goes only in the `Authorization: Bearer` header to `api.wanikani.com`, with `Wanikani-Revision: 20170710`, `redirect: "error"` and `credentials: "omit"`. Pagination follows `pages.next_url`, and the reader refuses any next page that isn't on `api.wanikani.com`, so a changed response can't send the token elsewhere. The CSP's `connect-src` adds `https://api.wanikani.com` and nothing else.
- **Reads.** `assignments?subject_types=vocabulary,kana_vocabulary&started=true` for the learner's stages and start dates, then `subjects?types=vocabulary,kana_vocabulary` (about eight pages of 1,000) for spellings, readings and meanings. Requests are paced 1.1 s apart, well inside WaniKani's 60 a minute. A 429 waits until `RateLimit-Reset` (or `Retry-After`) and retries, as for Bunpro. Cancel aborts.
- **Stages.** WaniKani's nine SRS stages fold onto the five the map colors: Apprentice 1–4 → Beginner, Guru 1–2 → Adept, Master → Seasoned, Enlightened → Expert, Burned → Master. Lessons not yet started are left out.
- **Dates.** `started_at`, as a day in the visitor's own time zone.
- **Meanings.** The primary meaning first, then up to two other accepted meanings, used only for words awaiting placement (placed words show the catalog's meaning).

## Anki

Anki has no web API. See the Anki section once it lands.

## Checks

- `tests/learner-maps.test.mjs`: snapshot validation drops unknown fields and rejects other services, bad stages and duplicates; matching by reading, suffix marks and homographs; merging two cards for one word; WaniKani stage and date folding; pagination with progress; the token only in the header and only to `api.wanikani.com`; a next page on another host refused before any request; 401, 429 and network errors; the CSP.
- In a browser with the API mocked, a token builds **My WaniKani map**, the collection opens on it, a reload reopens it, the token is not in `localStorage` with Remember off, and **Remove my WaniKani data** falls back to the next collection.
