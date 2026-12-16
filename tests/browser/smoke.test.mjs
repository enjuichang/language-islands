import test, {after, before} from "node:test";
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {createServer} from "node:http";
import {mkdtemp, readFile, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {extname, join, normalize, sep} from "node:path";
import {promisify} from "node:util";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

// Loads the production build in Chromium, as GitHub Pages serves it, and walks the
// main paths: each language folder, a word, every color mode and History.
const root = fileURLToPath(new URL("../../", import.meta.url));
const types = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".csv": "text/csv", ".mjs": "text/javascript", ".webmanifest": "application/manifest+json"};
let folder, server, browser, origin;

before(async () => {
  folder = await mkdtemp(join(tmpdir(), "kotoba-smoke-"));
  const dist = join(folder, "dist");
  await promisify(execFile)(process.execPath, [join(root, "scripts/build.mjs"), "--out", dist]);
  server = createServer(async (req, res) => {
    let path = normalize(join(dist, decodeURIComponent(new URL(req.url, "http://x").pathname)));
    if (!path.startsWith(dist + sep) && path !== dist) return res.writeHead(403).end();
    if (path.endsWith(sep)) path = join(path, "index.html");
    try {
      const bytes = await readFile(path);
      res.writeHead(200, {"content-type": types[extname(path)] ?? "application/octet-stream"}).end(bytes);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
  if (folder) await rm(folder, {recursive: true, force: true});
});

async function open(path, viewport = {width: 1280, height: 800}) {
  const page = await browser.newPage({viewport});
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  // The app asks for local/bunpro.json only on localhost, by design, and a 404 there is expected.
  page.on("console", message => {
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) errors.push(message.text());
  });
  page.on("response", response => {
    if (response.status() >= 400 && !response.url().endsWith("/local/bunpro.json")) errors.push(response.status() + " " + response.url());
  });
  await page.goto(origin + path);
  await page.waitForFunction(() => [...document.querySelectorAll("#collection option")].some(o => o.value === "bunpro"));
  await page.waitForFunction(() => document.querySelector("#marks")?.childElementCount > 0 || document.querySelector("#terrain")?.width > 0);
  return {page, errors};
}

for (const [path, lang] of [["/", "en"], ["/ja/", "ja"], ["/zh-hant/", "zh-Hant"]]) {
  test("the " + lang + " page selects a word, switches color modes and opens History without errors", async () => {
    const {page, errors} = await open(path);
    assert.equal(await page.getAttribute("html", "lang"), lang);
    await page.click("#nav-words");
    await page.fill("#query", "駅");
    await page.locator(".word-row").first().click();
    await page.waitForSelector("#inspector:not([hidden]) .headword");
    assert.match(await page.textContent("#word-detail .headword"), /駅/);
    for (const mode of ["proficiency", "jlpt", "terrain"]) {
      await page.selectOption("#color-mode", mode);
      assert.equal(await page.locator("#theme-key").isHidden(), mode === "terrain");
    }
    await page.click("#history-toggle");
    await page.waitForSelector("#history-player:not([hidden])");
    assert.equal(await page.getAttribute("#history-toggle", "aria-pressed"), "true");
    await page.click("#relief-view");
    await page.waitForSelector("#relief:not([hidden])");
    assert.deepEqual(errors, []);
    await page.close();
  });
}

test("map search flies to a word, the address restores it, and a Japanese voice adds a speaker", async () => {
  const {page, errors} = await open("/");
  await page.click("#coach-dismiss");
  await page.fill("#map-search", "station");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#inspector:not([hidden]) .headword");
  await page.selectOption("#color-mode", "jlpt");
  await page.waitForFunction(() => /word=/.test(location.search) && /color=jlpt/.test(location.search));
  const shared = page.url();
  const headword = await page.textContent("#word-detail .headword");
  const next = await browser.newPage({viewport: {width: 1280, height: 800}});
  // Headless Chromium has no voices, so offer one Japanese voice.
  await next.addInitScript(() => {
    const voice = {lang: "ja-JP", name: "Test voice", default: true, localService: true, voiceURI: "test"};
    speechSynthesis.getVoices = () => [voice];
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    speechSynthesis.speak = utterance => { window.spoken = utterance; };
  });
  await next.goto(shared);
  await next.waitForSelector("#inspector:not([hidden]) .headword");
  assert.equal(await next.textContent("#word-detail .headword"), headword);
  assert.equal(await next.inputValue("#color-mode"), "jlpt");
  assert.equal(await next.locator("#coach").isHidden(), true);
  await next.click("#word-detail .speak");
  assert.deepEqual(await next.evaluate(() => ({text: window.spoken.text, lang: window.spoken.lang})), {text: "えき", lang: "ja-JP"});
  await next.close();
  // Places are found by any of their names.
  await page.fill("#map-search", "Home");
  await page.locator(".search-result", {hasText: "住まい"}).first().click();
  await page.waitForSelector("#inspector:not([hidden])");
  assert.match(await page.textContent("#word-detail"), /住まい/);
  assert.deepEqual(errors, []);
  await page.close();
});

test("a phone fills its height with the map and keeps the language menu", async () => {
  const {page, errors} = await open("/", {width: 390, height: 844});
  const plane = await page.locator("#plane").boundingBox();
  const ocean = await page.locator("#ocean").boundingBox();
  assert.ok(plane.height >= ocean.height - 1, plane.height + " < " + ocean.height);
  // The phone's fitted view is the default, so the address stays plain.
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => location.search), "");
  assert.equal(await page.locator(".mast-inner .language-switch").isVisible(), true);
  await page.selectOption("#language", "ja");
  await page.waitForFunction(() => document.documentElement.lang === "ja");
  await page.click("#coach-dismiss");
  assert.equal(await page.evaluate(() => localStorage.getItem("kotoba-islands/coach/v1")), "seen");
  assert.deepEqual(errors, []);
  await page.close();
});

test("Save image downloads a PNG of the map with a footer", async () => {
  const {page, errors} = await open("/");
  await page.click("#coach-dismiss");
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#save-image")]);
  assert.match(download.suggestedFilename(), /^kotoba-islands-bunpro(-\d{4}-\d{2}-\d{2})?\.png$/);
  const bytes = await readFile(await download.path());
  assert.equal(bytes.subarray(1, 4).toString(), "PNG");
  const ocean = await page.locator("#ocean").boundingBox();
  assert.equal(bytes.readUInt32BE(16), Math.round(ocean.width));
  assert.equal(bytes.readUInt32BE(20), Math.round(ocean.height + 34));
  assert.deepEqual(errors, []);
  await page.close();
});

test("weak spots list places to review, and Study these words narrows the Vocabulary page", async () => {
  const {page, errors} = await open("/?color=proficiency");
  await page.click("#coach-dismiss");
  await page.click("#weak-spots");
  await page.waitForSelector(".weak-spots li");
  const first = await page.locator(".weak-count").first().textContent();
  const n = Number(/\d+/.exec(first)[0]);
  await page.locator(".weak-spots .edit-link").first().click();
  await page.waitForSelector("#index-focus:not([hidden])");
  assert.equal(await page.locator(".word-row").count(), Math.min(n, 80));
  await page.click("#index-focus-clear");
  assert.ok(await page.locator(".word-row").count() >= Math.min(n, 80));
  assert.equal(await page.locator("#index-focus").isHidden(), true);
  assert.deepEqual(errors, []);
  await page.close();
});

test("History compares an earlier date beside the current one and records the replay as a video", async () => {
  const {page, errors} = await open("/?atlas=sample&mode=history");
  await page.selectOption("#history-compare", "start");
  await page.waitForSelector("#compare-divider:not([hidden])");
  assert.equal(await page.textContent("#compare-before"), await page.locator("#history-compare option[value=start]").textContent());
  await page.focus("#compare-divider");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.getAttribute("#compare-divider", "aria-valuenow"), "45");
  await page.selectOption("#history-compare", "off");
  assert.equal(await page.locator("#compare-divider").isHidden(), true);
  if (await page.locator("#history-record").isVisible()) {
    const [download] = await Promise.all([page.waitForEvent("download", {timeout: 60000}), page.click("#history-record")]);
    assert.match(download.suggestedFilename(), /^kotoba-islands-sample-history\.(webm|mp4)$/);
    assert.equal(await page.textContent("#history-record"), "Record");
  }
  assert.deepEqual(errors, []);
  await page.close();
});

test("the built site installs a service worker and opens offline", async () => {
  const context = await browser.newContext({viewport: {width: 1280, height: 800}});
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(origin + "/ja/");
  assert.equal(await page.getAttribute('link[rel="manifest"]', "href"), "../manifest.webmanifest");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(async () => (await caches.keys()).some(name => name.startsWith("kotoba-islands-")));
  await page.waitForFunction(async () => {
    const cache = await caches.open((await caches.keys()).find(name => name.startsWith("kotoba-islands-")));
    return Boolean(await cache.match(new URL("/bunpro-atlas.json", location.origin).href));
  });
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => [...document.querySelectorAll("#collection option")].some(o => o.value === "bunpro"));
  assert.equal(await page.getAttribute("html", "lang"), "ja");
  await page.goto(origin + "/?atlas=sample");
  await page.waitForSelector("#ocean");
  assert.deepEqual(errors, []);
  await context.close();
});
