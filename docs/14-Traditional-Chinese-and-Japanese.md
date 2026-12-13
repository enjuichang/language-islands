# 14 · Traditional Chinese and Japanese versions

[Start here](00-Start-Here.md)  /  Related: [02 · Vocabulary](02-Vocabulary.md) (glosses), [13 · Flat map](13-Flat-Map-Bounds.md) (control names)

**Goal.** The whole app, meaning every control, label, legend, field note, message, dialog and the in-app guide, is available in **Traditional Chinese (Taiwan)** and **Japanese**, alongside English. The two languages share one localization layer, so this plan covers both. They ship as separate releases (phase 2 and phase 3 below).

**Not in scope:** the Markdown docs in `docs/`, `README.md` and the CSV column names. CSV headers are a data format and stay `word,reading,en,zh_Hant,…` in every language.

## What has to be translated today

All UI text is hard-coded English:

| Where | Roughly | Examples |
| --- | --- | --- |
| `site/index.html` | ~85 text nodes and `aria-label` / `title` / `placeholder` / `meta` values | nav (Atlas, Vocabulary, Settings), map mode menu, history player, settings rows, the index toolbar |
| `site/app.js` | ~130 string literals, many joined with `+` | field notes, legends, notices, the **Reading the atlas** guide, add/import dialogs, `map-totals` ("1,614 words · 6 continents · 12 islands") |
| `site/collection.js` | ~11 | CSV import validation messages |
| `site/history-events.js` | 4 | milestone text ("100 words reached") |
| `site/history-calendar.js` | 2 formatters | ruler ticks, hard-coded `Intl.DateTimeFormat("en", …)` |
| `site/proficiency.js` | stage and category names | Beginner … Master, Unranked, Mixed, No stage data |
| `site/continents.js` | 6 continent English names | "Everyday life", "The natural world" |
| Data | topic and region labels | `bunpro-atlas.json` topics already carry `ja`, `en` and `zh`. Continents have no `zh`. |

The main refactoring risk is **string concatenation with plurals**, for example `active.length + (active.length===1 ? " word · " : " words · ")`. Word order and counters differ in Chinese and Japanese (1,614 個單字 / 1,614語), so every such sentence becomes one message with parameters.

## Architecture

Keep the no-build, plain-ES-module style.

- **`site/i18n.js`** exports `t(key, params)`, `locale`, `setLocale()`, and shared formatters (`formatDate`, `formatShortDay`, `formatMonth`, `formatNumber`, `formatPercent`). Plurals use `Intl.PluralRules(locale)`. Chinese and Japanese only need the `other` form, but English needs `one` and `other`.
- **`site/locales/en.js`, `zh-Hant.js`, `ja.js`** each export a flat object of messages with `{name}` placeholders:

  ```js
  export default {
    "totals.words": {one: "{n} word", other: "{n} words"},
    "history.milestone.words": "{n} words reached",
    "mode.color": "Color",
    "projection.flat": "Flat",
  };
  ```

  ```js
  // zh-Hant
  export default {
    "totals.words": "{n} 個單字",
    "history.milestone.words": "達到 {n} 個單字",
    "mode.color": "配色",
    "projection.flat": "平面",
  };
  ```

- **Static HTML:** mark translatable nodes with `data-i18n="key"` (text) and `data-i18n-attr="aria-label:key;title:key"`. `i18n.js` fills them on start and on language change. English stays in the HTML as the no-JS fallback.
- **Dates and numbers:** replace every hard-coded `"en"` in `Intl.*` calls (`app.js` `dateLabel` and `historyDateFormat`, `history-calendar.js`, `history-events.js` `toLocaleString("en")`) with the active locale. Keep `timeZone: "UTC"` for calendar days. "Dec 10" becomes 12月10日 in both languages, and "Dec 2024" becomes 2024年12月.
- **Build:** add `i18n.js` and the three locale files to the `names` list in `scripts/build.mjs`. That list is the publish allowlist, so a file left off would 404 in production. The asset hash already covers every file in it.

### Choosing the language

In order of precedence:

1. **URL path.** The build also writes `dist/zh-hant/index.html` and `dist/ja/index.html`. They are copies of `index.html` with `<html lang>`, `<title>`, `meta description` and the static text pre-rendered in that language, and they point at the same hashed assets. Shared links and search results then open in the right language, and there is no English flash before the script runs.
2. `?lang=zh-Hant|ja|en`
3. A saved choice in `localStorage` (`kotoba-islands/locale`)
4. `navigator.languages`: `zh-TW`, `zh-HK`, `zh-MO` and `zh-Hant*` → zh-Hant; `ja*` → ja. Simplified Chinese (`zh-CN`, `zh-Hans`) falls back to **English**, not zh-Hant, until a Simplified version exists.
5. English

A **language switcher** (English · 繁體中文 · 日本語) sits at the right of the masthead nav and is repeated in Settings. Switching re-renders in place, keeping the camera, selection, date and History state, and updates `<html lang>` and the URL path.

Relative paths (`./bunpro-atlas.json`, `./seal.svg`) must resolve from `/ja/` and `/zh-hant/` too. The build either copies these files into each folder or switches to `../`-aware URLs built from `import.meta.url`.

## What each language shows for vocabulary content

The UI language changes the chrome *and* which gloss leads. Headwords are always Japanese.

| | English (today) | 繁體中文 | 日本語 |
| --- | --- | --- | --- |
| Word marker tooltip | 語 · reading · English · 中文 · JLPT | 語 · reading · **中文** · English · JLPT | 語 · reading · English · 中文 · JLPT |
| Field notes, meaning | English first, then 中文 | **中文 first**, then English | English and 中文, labeled. There are no Japanese definitions in the data. A Japanese-gloss source is a possible later project. |
| Island and subtopic labels | `ja` large, `en` small | `ja` large, **`zh`** small | `ja` only. Drop the small subtitle, or show the reading where one exists. |
| Continent labels | 暮らし / Everyday life | 暮らし / **日常生活** (add `zh` to `continents.js`) | 暮らし only |
| Search placeholder | Japanese, kana, English or 繁體中文 | 日文、假名、英文或繁體中文 | 日本語・かな・英語・繁体字中国語 |

Missing `zh_Hant` glosses fall back to English and are never left blank.

## Typography

- **Tag languages correctly so CJK glyphs render right.** Japanese headwords already get `lang="ja"` through `language(node, "ja")` in `app.js`. Add `lang="zh-Hant"` wherever a `zh_Hant` gloss or `topic.zh` is rendered, and `lang="en"` on English glosses inside a non-English UI. Without this, a zh-Hant page renders Japanese headwords with Chinese glyph forms (for example 骨 and 直 differ), and a ja page does the reverse.
- **Font stacks.** Add `:lang(zh-Hant)` stacks (`"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif`, plus a serif `"Noto Serif TC"`) next to the existing Japanese ones. The label-measuring context in `app.js` (`measureContext.font = '600 14px "Hiragino Sans"…'`) must use the stack of the language being measured, or label collision boxes will be wrong.
- **Spacing and style.** Headings use negative `letter-spacing` (−0.055em on `h1`), and several labels are italic. Reset both under `:lang(ja)` and `:lang(zh-Hant)`. CJK has no true italic, and tight tracking makes characters collide.
- Check line wrapping in the inspector, the legend and the history toolbar. CJK strings are shorter but cannot hyphenate. Use `word-break: auto-phrase` for Japanese where supported.

## Glossary (draft, needs Eric's review)

Taiwan wording for zh-Hant, matching the project's existing preference.

| English | 繁體中文 | 日本語 |
| --- | --- | --- |
| Kotoba Islands (title) | ことば諸島 · 詞語群島 (decide) | ことば諸島 |
| Atlas | 地圖 | 地図 |
| Vocabulary (index) | 詞彙 | 単語帳 |
| Settings | 設定 | 設定 |
| Terrain / Proficiency / JLPT difficulty | 地形 / 熟練度 / JLPT 難度 | 地形 / 習熟度 / JLPT レベル |
| History | 歷史 | 履歴 |
| Flat / Globe | 平面 / 地球儀 | 平面 / 地球儀 |
| Island / Continent / Land bridge | 島嶼 / 大陸 / 陸橋 | 島 / 大陸 / 陸橋 |
| Waterline | 水位線 | 水位 |
| Field notes | 田野筆記 | フィールドノート |
| Semantic continents | 語意大陸 | 意味の大陸 |
| Original islands / Orthographic islands | 原始群島 / 字形群島 | 元の島々 / 字形の島々 |
| Starting collection | 初始詞彙 | 初期の語彙 |
| New land | 新陸地 | 新しい陸地 |
| Milestones | 里程碑 | マイルストーン |
| Play / Pause | 播放 / 暫停 | 再生 / 一時停止 |
| Study days | 學習日 | 学習日 |
| Mixed / Unranked / No stage data | 混合 / 未分級 / 無階段資料 | 混在 / 級外 / 段階データなし |
| Beginner · Adept · Seasoned · Expert · Master | 新手 · 熟手 · 老手 · 專家 · 大師 | ビギナー · アデプト · シーズンド · エキスパート · マスター |

**Open choices for Eric:**

- **Bunpro stage names.** Translate them as above, or keep Bunpro's English names as product terms? Bunpro's own Japanese UI wording would be the best source if one exists.
- **The zh-Hant title.** Keep ことば諸島 as the brand, or add a Chinese name?

## Quality gates

- **`tests/i18n.test.mjs`** checks that every key exists in all three catalogs, that each translation uses the same `{placeholders}` as English, that no key is unused, and that `site/index.html`'s `data-i18n` keys exist.
- **A hard-coded-English check** in the same test fails on new `textContent = "…"`, `element(tag, "…")` or `button("…")` calls with a Latin-letter literal in `site/*.js`, with an allowlist for things like "JLPT" and "N5".
- **A pseudo-locale** (`?lang=en-XA`) wraps every message in brackets and pads it by about 40%. It shows untranslated strings and overflow at a glance during development. It is never offered in the switcher.
- **Screenshots** of the atlas, settings, vocabulary, the add-word dialog and the History player in each language, at desktop and 390 px widths, using the pre-installed Playwright.

## Phases

1. **Extract (no visible change).** Add `i18n.js` and `en.js`, move every English string into messages, replace concatenations, and route `Intl` through the locale. Ship once `npm test` passes and the English screenshots match the current site.
2. **Traditional Chinese.** Add `zh-Hant.js`, continent `zh` names, gloss ordering, typography, the switcher and `/zh-hant/`. Eric reviews the strings.
3. **Japanese.** Add `ja.js`, the label rules for the ja UI and `/ja/`. Ideally a native speaker reviews the strings.

## Checks

- Open `/zh-hant/` and `/ja/` directly, then use the switcher in each direction mid-History. The camera, date and selection survive, and the URL and `<html lang>` update.
- With `navigator.language` set to `zh-TW`, `ja-JP` and `zh-CN`, confirm the defaults are zh-Hant, ja and English.
- History ruler at 390 px in each language: the ticks don't overlap, and milestone text and the date readout are localized.
- Field notes in zh-Hant on a word with no `zh_Hant` gloss show English, not a blank.
- In zh-Hant, inspect a headword containing 骨 or 直 in DevTools and confirm that its computed `lang` is `ja`.
- Screen reader: map mode, Flat/Globe and History controls announce in the page language.
