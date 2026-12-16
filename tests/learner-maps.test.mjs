import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {readAtlas} from "../site/atlas-format.js";
import {catalogFromAtlas, normalize} from "../site/bunpro-catalog.js";
import {paced} from "../site/bunpro-fetch.js";
import {learnerFormat, readLearnerSnapshot, matchKey, headwordIndex, catalogMatch, placeByHeadword} from "../site/learner-snapshot.js";
import {fetchWaniKani, wanikaniReader, wanikaniStage, wanikaniRow, localDay, resetDelay, WaniKaniRateLimit} from "../site/wanikani-fetch.js";

const atlas = readAtlas(JSON.parse(await readFile(new URL("../site/bunpro-atlas.json", import.meta.url), "utf8")));
const catalog = catalogFromAtlas(atlas);
const html = await readFile(new URL("../site/index.html", import.meta.url), "utf8");
const snapshot = (source, words) => ({format:learnerFormat, version:1, source, words});
// A Bunpro word whose headword names exactly one catalog item, to test matching against.
const counts = new Map();
for (const w of atlas.words) counts.set(w.word, (counts.get(w.word) ?? 0) + 1);
const unique = atlas.words.filter(w => counts.get(w.word) === 1 && w.reading && w.reading !== w.word);

test("learner snapshots keep known fields and reject other services, missing stages and duplicates", () => {
  const read = readLearnerSnapshot(snapshot("wanikani", [
    {source_item_id:"wk:1", word:"大人", reading:"おとな", en:"adult", srs_stage:"adept", studied_on:"2025-01-02", token:"never-kept"},
    {source_item_id:"wk:2", word:"人", reading:"ひと", en:"person", srs_stage:"master", studied_on:"not a date"},
  ]), "wanikani");
  assert.deepEqual(read.words.map(w => [w.source_item_id, w.studied_on]), [["wk:1", "2025-01-02"], ["wk:2", ""]]);
  assert.ok(!JSON.stringify(read).includes("never-kept"));
  assert.equal(read.stageCounts.adept, 1);
  assert.throws(() => readLearnerSnapshot(snapshot("anki", []), "wanikani"), /not a Kotoba Islands/);
  assert.throws(() => readLearnerSnapshot(snapshot("wanikani", [{source_item_id:"wk:1", word:"人", srs_stage:"burned"}]), "wanikani"), /stage/);
  const twice = {source_item_id:"wk:1", word:"人", srs_stage:"adept"};
  assert.throws(() => readLearnerSnapshot(snapshot("wanikani", [twice, twice]), "wanikani"), /twice/);
});

test("headwords match by spelling and reading, ignore katakana readings and suffix marks, and leave homographs unplaced", () => {
  assert.equal(matchKey("〜カ月"), "カ月");
  assert.equal(matchKey("ネコ"), "ネコ");
  assert.equal(matchKey("ネコ", true), "ねこ");
  const index = headwordIndex(catalog);
  const sample = unique[0];
  assert.equal(catalogMatch({word:sample.word, reading:sample.reading}, index), sample.source_item_id);
  assert.equal(catalogMatch({word:"〜" + sample.word, reading:""}, index), sample.source_item_id);
  assert.equal(catalogMatch({word:"存在しない語彙", reading:"そんざいしない"}, index), null);
  // A unique spelling with a different reading is a different word, such as 一日 (ついたち) and 一日 (いちにち).
  assert.equal(catalogMatch({word:sample.word, reading:"ぬぬぬ"}, index), null);
  const small = headwordIndex({items:new Map([["1", {word:"下さい", reading:"ください", aliases:["ください"]}], ["2", {word:"スキー", reading:""}]])});
  assert.equal(catalogMatch({word:"ください", reading:"ください"}, small), "1");
  assert.equal(catalogMatch({word:"ください", reading:"くだ"}, small), null);
  assert.equal(catalogMatch({word:"スキー", reading:"すきー"}, small), "2");
  // Two catalog items with one spelling need the reading to decide.
  const homograph = [...counts].find(([, n]) => n > 1)?.[0];
  if (homograph) {
    const options = atlas.words.filter(w => w.word === homograph);
    assert.equal(catalogMatch({word:homograph, reading:"ぬ"}, index), null);
    if (new Set(options.map(w => w.reading)).size === options.length) {
      assert.equal(catalogMatch({word:homograph, reading:options[1].reading}, index), options[1].source_item_id);
    }
  }
});

test("matched words take the catalog's position, two cards for one word merge, and the rest await placement", () => {
  const [a, b] = unique;
  const learner = readLearnerSnapshot(snapshot("anki", [
    {source_item_id:"anki:1", word:a.word, reading:a.reading, en:"mine", srs_stage:"beginner", studied_on:"2025-03-01"},
    {source_item_id:"anki:2", word:a.word, reading:"", en:"again", srs_stage:"expert", studied_on:"2025-02-01"},
    {source_item_id:"anki:3", word:b.word, reading:b.reading, srs_stage:"adept", studied_on:""},
    {source_item_id:"anki:4", word:"存在しない語彙", reading:"そんざいしない", en:"nothing", srs_stage:"adept", studied_on:"2025-04-01"},
  ]), "anki");
  const map = normalize(placeByHeadword(learner, catalog), catalog);
  assert.deepEqual(map.words.map(w => w.source_item_id).sort(), [a.source_item_id, b.source_item_id].sort());
  const first = map.words.find(w => w.source_item_id === a.source_item_id);
  assert.deepEqual([first.srs_stage, first.studied_on, first.x, first.en, first.jlpt], ["expert", "2025-02-01", a.x, a.en, a.jlpt]);
  assert.deepEqual(map.awaiting.map(w => [w.source_item_id, w.jlpt, w.reason]), [["anki:4", "Unranked", "Awaiting placement"]]);
});

test("WaniKani stages fold onto the five map stages and dates use the visitor's time zone", () => {
  assert.deepEqual([0, 1, 4, 5, 6, 7, 8, 9, 10].map(wanikaniStage), [null, "beginner", "beginner", "adept", "adept", "seasoned", "expert", "master", null]);
  assert.equal(localDay("2025-01-01T03:00:00Z", "America/Los_Angeles"), "2024-12-31");
  assert.equal(localDay("2025-01-01T03:00:00Z", "Asia/Tokyo"), "2025-01-01");
  assert.equal(localDay(null), "");
  assert.equal(resetDelay("1000", 990_500), "10");
  assert.equal(resetDelay(null), null);
  const kana = wanikaniRow({id:9, object:"kana_vocabulary", data:{characters:"ある", meanings:[{meaning:"to be", primary:true, accepted_answer:true}]}},
    {data:{srs_stage:9, started_at:"2025-05-05T12:00:00Z"}}, "UTC");
  assert.deepEqual(kana, {source_item_id:"wk:9", word:"ある", reading:"ある", en:"to be", srs_stage:"master", studied_on:"2025-05-05"});
  assert.equal(wanikaniRow(undefined, {data:{srs_stage:5}}, "UTC"), null);
});

// A fake api.wanikani.com with two pages of assignments, so pagination and the token's destination are both checked.
function fakeWaniKani(requests) {
  const page = (data, next, total = data.length, per = 1) => ({object:"collection", total_count:total, pages:{per_page:per, next_url:next}, data});
  const subject = (id, characters, reading, meaning, object = "vocabulary") => ({id, object, data:{characters,
    meanings:[{meaning:"also " + meaning, primary:false, accepted_answer:true}, {meaning, primary:true, accepted_answer:true}, {meaning:"hidden", primary:false, accepted_answer:false}],
    readings:reading ? [{reading:"x", primary:false}, {reading, primary:true}] : undefined}});
  const assignment = (subject_id, srs_stage) => ({object:"assignment", data:{subject_id, srs_stage, started_at:"2025-06-01T09:00:00Z"}});
  const routes = {
    "/v2/assignments": page([assignment(1, 5)], "https://api.wanikani.com/v2/assignments?page_after_id=1", 2),
    "/v2/assignments?page_after_id=1": page([assignment(2, 9)], null, 2),
    "/v2/subjects": page([subject(1, "大人", "おとな", "adult"), subject(2, "ある", null, "to be", "kana_vocabulary"), subject(3, "未習", "みしゅう", "unseen")], null, 3, 1000),
  };
  return async (url, init) => {
    requests.push({url:String(url), init});
    const key = url.pathname + (url.searchParams.has("page_after_id") ? "?page_after_id=" + url.searchParams.get("page_after_id") : "");
    const body = routes[key];
    return body ? new Response(JSON.stringify(body), {status:200}) : new Response("missing", {status:404});
  };
}

test("WaniKani reads follow every page, send the token only in the header and only to WaniKani", async () => {
  const requests = [];
  const read = wanikaniReader("secret-token", fakeWaniKani(requests));
  const progress = [];
  const result = await fetchWaniKani(read, {timeZone:"UTC", onProgress:(text, info) => progress.push(info.step + " " + info.page + "/" + info.pages)});
  assert.deepEqual(result.words, [
    {source_item_id:"wk:1", word:"大人", reading:"おとな", en:"adult, also adult", srs_stage:"adept", studied_on:"2025-06-01"},
    {source_item_id:"wk:2", word:"ある", reading:"ある", en:"to be, also to be", srs_stage:"master", studied_on:"2025-06-01"},
  ]);
  assert.deepEqual(progress, ["assignments 1/1", "assignments 2/2", "subjects 1/1"]);
  for (const {url, init} of requests) {
    assert.equal(new URL(url).origin, "https://api.wanikani.com");
    assert.ok(!url.includes("secret-token"));
    assert.equal(init.headers.Authorization, "Bearer secret-token");
    assert.equal(init.redirect, "error"); assert.equal(init.credentials, "omit");
  }
  assert.ok(requests[0].url.includes("subject_types=vocabulary,kana_vocabulary") && requests[0].url.includes("started=true"));
  assert.doesNotThrow(() => readLearnerSnapshot(JSON.parse(JSON.stringify(result)), "wanikani"));
});

test("a next page on another host is refused before the token is sent", async () => {
  const requests = [];
  const read = wanikaniReader("secret-token", async url => { requests.push(String(url)); throw Error("should not be called"); });
  await assert.rejects(read("https://evil.example/v2/assignments"), /another site/);
  assert.deepEqual(requests, []);
});

test("WaniKani errors: a bad token, a rate limit that pauses and resumes, and an unreachable API", async () => {
  const status = (code, headers = {}) => wanikaniReader("t", async () => new Response("{}", {status:code, headers}));
  await assert.rejects(status(401)("user"), error => error.i18n[0] === "myWaniKani.error.token");
  await assert.rejects(status(429, {"retry-after":"5"})("user"), error => error instanceof WaniKaniRateLimit && error.retryAfter === "5");
  await assert.rejects(wanikaniReader("t", async () => { throw TypeError("Failed to fetch"); })("user"), error => error.i18n[0] === "myWaniKani.error.network");
  const waits = [];
  let calls = 0;
  const read = paced(async () => { if (++calls === 1) throw new WaniKaniRateLimit("3"); return {ok:true}; }, {wait:async ms => {waits.push(ms);}});
  assert.deepEqual(await read("x"), {ok:true});
  assert.deepEqual(waits, [1100, 3000, 1100]);
});

test("the page may connect to WaniKani and to AnkiConnect on this computer, and nowhere new besides", () => {
  const policy = html.match(/connect-src ([^;]+);/)[1].split(" ");
  assert.deepEqual(policy, ["'self'", "https://api.bunpro.jp", "https://api.wanikani.com", "http://127.0.0.1:8765"]);
});
