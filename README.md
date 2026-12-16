# Kotoba Islands · ことば諸島

Explore Eric’s 1,614 Japanese vocabulary entries on six semantic continents. Select a word for its reading, bilingual glosses, proficiency and closest meanings. [Open Kotoba Islands on GitHub Pages](https://enjuichang.github.io/language-islands/)

## Run locally

Use Node.js 20.11 or newer. The browser app, build and tests use built-in APIs.

```sh
npm run dev
npm test
npm run build
```

`npm test` runs the Node tests, including a build into a temporary folder that checks every published import resolves. Two more suites run in CI on every pull request: `npm run test:python` for the layout script (needs `numpy`, `scipy`, `onnxruntime` and `tokenizers`), and `npm run test:browser`, a Playwright smoke test of the built site (run `npm install` once). `npm run docs:images` redraws `docs/Density-Map.png` from the interactive study.

Open [the local atlas](http://127.0.0.1:4173/). The static build lands in `dist/`. Everything in the atlas runs in the browser and the sample requires no credentials.

## Try the map

The atlas fills the window. The Bunpro map starts in **Semantic continents**. The atlas clusters English definitions and then names those groups. Select a word for its eight closest studied meanings, including matches across continents. Smaller cosine distances indicate closer meanings. [How the globe preserves meaning](docs/03-Semantic-Geography.md)

In **Settings → Geography**, choose **Orthographic islands** to explore shared kanji and kana. The atlas remembers this choice for each collection. Zoom in once for subtopics such as Food, Shopping and Weather. Select a subtopic to browse its studied words, or zoom further to read individual headwords on the map. Continent spacing follows semantic neighbor links and the positions of the words studied by each date. Choose **Globe** and drag to turn the spherical map, or focus it and use the arrow keys. Both views redraw shorelines and vocabulary dots through 3.5× on sample and personal maps and 12× on Bunpro. [Zoom rendering and measurements](docs/08-Zoom-Resolution.md)

Turn on **History** beside the 2D and Globe buttons and move your pointer along the bottom slider to see the coastline on each study date. Moving off the slider holds that date for inspection. Choose **Play** to continue. Amber shows newly exposed land. History keeps the chosen color map, so Proficiency and JLPT difficulty grow date by date too. For a single coastline, choose **Replay this island** in its field notes. **Compare…** in the History bar draws an earlier date to the left of a divider you can drag, and **Record** saves the replay as a short video, one study date per beat. [History timeline](docs/11-History-Timeline.md)

Choose **Proficiency** to see how well you know the words near any point. Blue means Beginner and red means Master. Select a word on land, then switch to **JLPT difficulty** to see the most common nearby level, from light purple N5 to dark purple N1. Field notes give the distance-weighted percentages for that location. [Reading the two maps](docs/10-Proficiency-and-JLPT-Maps.md) In Proficiency, **Weak spots** under the legend ranks the places with the most Beginner and Adept words. **Study these words** opens just those words on the Vocabulary page.

Type in **Find a word or place** on the map, or press `/`, to fly to a word and open its field notes, or to a continent, subtopic or island by any of its names. Choose the speaker beside a reading to hear it with your device's Japanese voice; the button is hidden when there is none. The address keeps the collection, geography, color map, History date, selected word, zoom and Globe view, so a copied link opens the same place, for example `?color=jlpt&word=1085&z=4`.

Choose the download button under the zoom controls to save the map as it is on screen, labels included, as a PNG with the collection, word count and date in a footer. Shared links show a preview image of the atlas; `npm run docs:images` redraws it.

The published site installs to a home screen and opens offline: a service worker keeps this release's pages, code and atlas snapshot. With the system in dark mode the atlas becomes a night sea chart.

Open **Settings** to change collections, highlight a JLPT level, choose a study date or adjust the waterline. The Bunpro atlas opens at **2.60**, with low ridges and muted olive-gray summits. The sample starts at **1.80**. Choose **Sample atlas** and select **Baseline** to see 16 studied words on four islands. On December 10, 駅そば joins Rail and Meals. Raise the waterline to 2.30 to separate them again. Select a place name to see the words on that landmass.

Open **Vocabulary** to search four languages/scripts or filter by JLPT. Choose **My collection** to start an independent atlas. **Add word** offers bilingual reference entries and stores other words in review. **Import words** previews CSV, TSV or pasted headwords. Complete reference entries marked `studied` contribute once. Blank status means saved. Blank study dates belong to the starting collection. Browser storage is per origin and device. Use **Export CSV** to move vocabulary between them.

The sample and browser-entered words use the worked example’s reference positions. New manual meanings await placement. The Bunpro collection uses its own semantic map. [Project plans](docs/00-Start-Here.md) · [Example CSV](docs/Sample-Words.csv)

## Bunpro access

The local probe reads the vocabulary overview and the first page of the highest populated SRS stage. It reports stage counts, distinct vocabulary IDs on the sampled page, and whether that page contains a study timestamp or a scheduled future review. The live site serves the approved vocabulary snapshot. Bunpro access is required only for a fresh local import.

Put the API key from **Bunpro Settings → API** in the git-ignored `.env.local` as `BUNPRO_API_TOKEN=your-token`, then run `npm run bunpro:check`. The probe uses Bunpro’s experimental settings-key authentication and sends the key only in the authorization header. Bunpro may change which routes accept this method. If you have a frontend bearer token instead, run `npm run bunpro:check -- --bearer`. [Settings-key reference](https://github.com/cbullard-dev/bunpro-community-api#authentication-and-temporary-api-token-workaround)

### My Bunpro atlas

The published site opens **Eric’s Bunpro atlas** by default. When a newer private snapshot exists, the local server opens **My Bunpro atlas**. Select a dot to inspect its reading, English meaning, suggested Traditional Chinese translation, JLPT tag and Bunpro stage. The timeline uses first-study dates in New York time and puts undated entries in the starting collection. The vocabulary index includes points below the waterline. The collection switcher also opens the sample and your browser-entered words.

Run `npm run bunpro:import` to fetch all five stages, join reviews to vocabulary IDs and check the stage totals before and after pagination. The local E5 model embeds English definitions for Semantic continents. Original islands use a separate reference fit of headword, kana and gloss. Each fit caches its coordinates for later imports. Each studied entry raises one hill. Semantic continents use a 2.8° bandwidth on the sphere, and Original islands use 0.10 chart units. To rebuild both layouts from an existing local download, run `.private/geo-env/bin/python scripts/bunpro-project.py`.

The source, glosses, geometry and displayed snapshot live in the git-ignored `.private/` directory. The localhost server serves only the finished snapshot at `/local/bunpro.json`. The production build includes a separate public snapshot of Eric’s 1,614 words, including stages and first-study dates. Each import also appends any changed SRS stages to `.private/stage-log.json` (and, for a visitor's own map, to browser storage). Bunpro reports only the current stage, so this log is the only record of stage changes over time; History will use it once it covers a few months. Run `npm run atlas:export-public` after a local import when you want to release updated vocabulary. The exporter selects the fields the map uses. It stores them compactly (version 2: coordinates and distances to 4 decimals, neighbors as `[id, distance]` pairs), which takes the file from 1.49 MB to 0.92 MB; `site/atlas-format.js` expands it on load. The Bunpro token stays in the owner-readable, ignored `.env.local` file. GitHub Pages and the Actions build read the committed snapshot. Suggested Chinese glosses are keyed by Bunpro vocabulary ID in `.private/bunpro-zh.json`, with the exact source headword and English meaning. If new meanings need glosses, the projection step reports the pending count and retains the last complete atlas.

The projection environment for this checkout is installed in `.private/geo-env`. To rebuild that environment, create a Python 3.11 virtual environment there and install `scripts/bunpro-requirements.txt`. Store the pinned repository’s `onnx/model_quantized.onnx` as `.private/e5/model.onnx` and its `tokenizer.json` as `.private/e5/tokenizer.json`. Embedding and projection run on the local machine. [Pinned E5 model and tokenizer](https://huggingface.co/Xenova/multilingual-e5-small/tree/761b726dd34fb83930e26aab4e9ac3899aa1fa78)

For the English dictionary context used by this local atlas, save the NLTK WordNet 3.0 archive as `.private/wordnet.zip`. The projector checks its SHA-256 digest and reads it locally. A checkout without that archive fits plain English glosses in a separate cache. [WordNet archive](https://raw.githubusercontent.com/nltk/nltk_data/gh-pages/packages/corpora/wordnet.zip) · [English sense lookup](scripts/english_senses.py)

## Hosting

The site uses GitHub Actions as its Pages source. A push to `main` runs the tests, builds the static atlas and deploys `dist/`. The site is served at the custom domain in `CNAME`, and the default Pages address redirects there. [Live atlas](https://language-islands.ericenjuicha.ng/) · [Deployment workflow](.github/workflows/deploy-pages.yml)
