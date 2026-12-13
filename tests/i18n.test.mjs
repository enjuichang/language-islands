import assert from "node:assert/strict";
import test from "node:test";
import {readFile, readdir} from "node:fs/promises";
import {catalogs, chooseLocale, localizeHtml, translate, setLocale, t, formatShortDay, formatMonth, formatDate,
  glossOrder, placeSubtitle, attributePairs, pseudoLocale} from "../site/i18n.js";
import {historyCalendar, calendarTicks} from "../site/history-calendar.js";
import {continents} from "../site/continents.js";

const site = new URL("../site/", import.meta.url);
const read = name => readFile(new URL(name, site), "utf8");
const scripts = Object.fromEntries(await Promise.all((await readdir(site)).filter(name => name.endsWith(".js"))
  .map(async name => [name, await read(name)])));
const html = await read("index.html");
const en = catalogs.en;
const placeholders = message => new Set((typeof message === "object" ? Object.values(message) : [message])
  .flatMap(text => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1])));
const htmlKeys = [
  ...[...html.matchAll(/data-i18n(?:-lang)?="([^"]+)"/g)].map(m => m[1]),
  ...[...html.matchAll(/data-i18n-attr="([^"]+)"/g)].flatMap(m => attributePairs(m[1]).map(([, key]) => key)),
];

test("every catalog has the same keys and the same placeholders as English", () => {
  for (const [code, catalog] of Object.entries(catalogs)) {
    assert.deepEqual(Object.keys(catalog).sort(), Object.keys(en).sort(), code + " keys");
    for (const [key, message] of Object.entries(catalog)) {
      assert.deepEqual([...placeholders(message)].sort(), [...placeholders(en[key])].sort(), code + " " + key);
      if (typeof message === "object") assert.ok("other" in message, code + " " + key + " needs an other form");
    }
  }
});

test("every key is used, and every key the page asks for exists", () => {
  const source = Object.values(scripts).join("\n") + html;
  const literals = new Set([...source.matchAll(/"([a-z][\w-]*(?:\.[\w-]+)+)"/g)].map(m => m[1]).concat(htmlKeys));
  assert.deepEqual(Object.keys(en).filter(key => !literals.has(key)), [], "unused keys");
  const asked = [...source.matchAll(/\bt\("([^"]+)"/g)].map(m => m[1]).concat(htmlKeys);
  assert.deepEqual([...new Set(asked)].filter(key => !(key in en)), [], "missing keys");
});

test("no new hard-coded English reaches the page from scripts", () => {
  const allowed = new Set(["JLPT", "N5", "N4", "N3", "N2", "N1", "CSV", "TSV", "Bunpro"]);
  // CSV column names are a data format and stay the same in every language.
  const dataFormats = new Set(["word,reading,en,zh_Hant,jlpt,status,studied_on"]);
  const patterns = [/textContent\s*=\s*"([^"]*)"/g, /\belement\("\w+",\s*"([^"]*)"/g, /\bbutton\("([^"]*)"/g,
    /new Option\("([^"]*)"/g, /setAttribute\("(?:aria-label|aria-valuetext|title|placeholder)",\s*"([^"]*)"/g,
    /\.(?:title|placeholder)\s*=\s*"([^"]*)"/g];
  const offenders = [];
  for (const [name, source] of Object.entries(scripts)) {
    if (name === "i18n.js") continue;
    for (const pattern of patterns) for (const [, text] of source.matchAll(pattern)) {
      const words = text.match(/[A-Za-z]{2,}/g) ?? [];
      if (!dataFormats.has(text) && words.some(word => !allowed.has(word))) offenders.push(name + ": " + text);
    }
  }
  assert.deepEqual(offenders, []);
});

test("scripts that translate never shadow t with a local name", () => {
  for (const [name, source] of Object.entries(scripts)) {
    if (!/import \{[^}]*\bt\b[^}]*\} from "\.\/i18n\.js"/.test(source)) continue;
    const shadows = source.match(/(?:const|let|var)\s+t\b|[{,]\s*t\s*[,}](?=[^;\n]*\bof\b|[^;\n]*=)|\(\s*t\s*[,)]|\bt\s*=>/g) ?? [];
    assert.deepEqual(shadows, [], name);
  }
});

test("the language comes from the path, then ?lang, then the saved choice, then the browser", () => {
  assert.equal(chooseLocale({pathname: "/zh-hant/", search: "?lang=ja", saved: "en"}), "zh-Hant");
  assert.equal(chooseLocale({pathname: "/islands/ja/index.html"}), "ja");
  assert.equal(chooseLocale({pathname: "/", search: "?lang=zh-hant", saved: "ja"}), "zh-Hant");
  assert.equal(chooseLocale({search: "?lang=en-XA"}), pseudoLocale);
  assert.equal(chooseLocale({saved: "ja", languages: ["zh-TW"]}), "ja");
  const browser = languages => chooseLocale({languages});
  assert.equal(browser(["zh-TW"]), "zh-Hant");
  assert.equal(browser(["zh-HK", "en"]), "zh-Hant");
  assert.equal(browser(["zh-MO"]), "zh-Hant");
  assert.equal(browser(["zh-Hant-SG"]), "zh-Hant");
  assert.equal(browser(["ja-JP"]), "ja");
  assert.equal(browser(["zh-CN", "ja"]), "en");
  assert.equal(browser(["zh-Hans"]), "en");
  assert.equal(browser(["fr-FR", "ja"]), "ja");
  assert.equal(browser([]), "en");
});

test("messages fill placeholders, pick English plurals and format numbers for each language", () => {
  assert.equal(translate("en", "totals.words", {n: 1}), "1 word");
  assert.equal(translate("en", "totals.words", {n: 1614}), "1,614 words");
  assert.equal(translate("zh-Hant", "totals.words", {n: 1614}), "1,614 個單字");
  assert.equal(translate("ja", "totals.words", {n: 1614}), "1,614語");
  assert.equal(translate("zh-Hant", "milestone.words", {n: 100}), "達到 100 個單字");
  assert.match(translate(pseudoLocale, "nav.atlas"), /^\[Átlás ·+\]$/);
});

test("dates follow the language and stay on the UTC calendar day", () => {
  const day = Date.UTC(2024, 11, 10);
  assert.equal(formatShortDay(day, "en"), "Dec 10");
  assert.equal(formatShortDay(day, "zh-Hant"), "12月10日");
  assert.equal(formatShortDay(day, "ja"), "12月10日");
  assert.equal(formatMonth(day, "ja"), "2024年12月");
  assert.equal(formatMonth(day, "zh-Hant"), "2024年12月");
  assert.equal(formatDate("2024-12-10", "en"), "Dec 10, 2024");
  const calendar = historyCalendar(["", "2024-12-01", "2024-12-20"]);
  try {
    setLocale("ja");
    assert.ok(calendarTicks(calendar, 900).filter(tick => tick.label).every(tick => /月/.test(tick.label)));
    assert.equal(t("nav.atlas"), "地図");
  } finally {setLocale("en");}
  assert.ok(calendarTicks(calendar, 900).filter(tick => tick.label).every(tick => /^Dec/.test(tick.label)));
});

test("Chinese leads with Chinese glosses and names, and Japanese drops the subtitle", () => {
  assert.deepEqual(glossOrder("en"), ["en", "zh_Hant"]);
  assert.deepEqual(glossOrder("zh-Hant"), ["zh_Hant", "en"]);
  assert.deepEqual(glossOrder("ja"), ["en", "zh_Hant"]);
  for (const continent of continents) assert.ok(continent.zh, continent.en + " needs a Chinese name");
  const place = {ja: "家族", en: "Family", zh: "家人"};
  assert.deepEqual(placeSubtitle(place, "en"), {text: "Family", lang: "en"});
  assert.deepEqual(placeSubtitle(place, "zh-Hant"), {text: "家人", lang: "zh-Hant"});
  assert.deepEqual(placeSubtitle({ja: "家族", en: "Family", zh: ""}, "zh-Hant"), {text: "Family", lang: "en"});
  assert.equal(placeSubtitle(place, "ja"), null);
});

test("language folders are pre-rendered with translated text and assets one level up", () => {
  for (const code of ["zh-Hant", "ja"]) {
    const page = localizeHtml(html, code);
    assert.match(page, new RegExp('<html lang="' + code + '" data-root="../"'));
    assert.match(page, /href="\.\.\/styles\.css"/);
    assert.match(page, /src="\.\.\/app\.js"/);
    assert.match(page, /<a class="brand" href="\.\/">/);
    for (const [, key, text] of page.matchAll(/data-i18n="([^"]+)"[^>]*>([^<]*)</g)) {
      assert.equal(text, translate(code, key).replace(/&/g, "&amp;"), code + " " + key);
    }
    for (const [, tag] of page.matchAll(/(<[^>]*data-i18n-attr="[^"]+"[^>]*>)/g)) {
      for (const [attribute, key] of attributePairs(/data-i18n-attr="([^"]+)"/.exec(tag)[1])) {
        assert.ok(tag.includes(attribute + '="' + translate(code, key) + '"'), code + " " + attribute + " " + key);
      }
    }
  }
  assert.match(localizeHtml(html, "zh-Hant"), /<title data-i18n="meta.title">ことば諸島 · 詞語群島/);
  assert.match(localizeHtml(html, "zh-Hant"), /lang="ja" data-i18n="brand.name"[^>]*>ことば諸島<.*lang="zh-Hant" data-i18n="brand.sub"[^>]*>詞語群島</s);
});

test("the build publishes the localization modules", async () => {
  const build = await readFile(new URL("../scripts/build.mjs", import.meta.url), "utf8");
  for (const name of ["i18n.js", "locales/en.js", "locales/zh-Hant.js", "locales/ja.js"]) assert.ok(build.includes('"' + name + '"'), name);
});
