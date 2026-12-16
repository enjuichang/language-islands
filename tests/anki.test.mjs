import test from "node:test";
import assert from "node:assert/strict";
import {readLearnerSnapshot} from "../site/learner-snapshot.js";
import {ankiConnect, connectAnki, deckQuery, fieldText, splitFurigana, guessFields, ankiStage, notesToWords,
  deckFields, readAnkiDeck, parseAnkiText, textToWords} from "../site/anki-read.js";

test("field text drops HTML, sound tags and entities", () => {
  assert.equal(fieldText("<div>食べる</div><br>[sound:taberu.mp3]&nbsp;&amp;&#x41;&#66;"), "食べる &AB");
  assert.equal(fieldText(undefined), "");
  assert.equal(fieldText("a &#x110000; &#99999999; &#xD800; b"), "a b");
});

test("Anki furigana gives the word and its reading", () => {
  assert.deepEqual(splitFurigana("食[た]べる"), {word:"食べる", reading:"たべる"});
  assert.deepEqual(splitFurigana(" 日本[にほん] 語[ご]"), {word:"日本語", reading:"にほんご"});
  assert.deepEqual(splitFurigana("お 茶[ちゃ]"), {word:"お茶", reading:"おちゃ"});
  assert.deepEqual(splitFurigana("<b>猫</b>"), {word:"猫", reading:""});
  assert.deepEqual(splitFurigana("お金[おかね]"), {word:"お金", reading:"おかね"});
  assert.deepEqual(splitFurigana("ご飯[ごはん]を 食[た]べる"), {word:"ご飯を食べる", reading:"ごはんをたべる"});
  assert.deepEqual(splitFurigana("食べ物[たべもの]"), {word:"食べ物", reading:"たべもの"});
  // A bracketed note is not furigana, so the Reading field still decides.
  assert.deepEqual(splitFurigana("行く [godan]"), {word:"行く", reading:""});
  assert.deepEqual(splitFurigana("食べる[v]"), {word:"食べる", reading:""});
});

test("field guesses cover common Japanese note types and fall back to the first fields", () => {
  assert.deepEqual(guessFields(["Expression", "Meaning", "Reading", "Audio"]), {word:"Expression", reading:"Reading", meaning:"Meaning"});
  assert.deepEqual(guessFields(["Vocab-Kanji", "Vocab-Furigana", "Vocab-Meaning"]), {word:"Vocab-Kanji", reading:"Vocab-Furigana", meaning:"Vocab-Meaning"});
  assert.deepEqual(guessFields(["Front", "Back"]), {word:"Front", reading:"", meaning:"Back"});
  assert.deepEqual(guessFields(["A", "B"]), {word:"A", reading:"", meaning:"B"});
});

test("card intervals fold onto the five map stages, and new cards are left out", () => {
  const card = (type, interval, queue = 2) => ({type, interval, queue});
  assert.deepEqual([card(0, 0, 0), card(1, -600, 1), card(3, 30, 3), card(2, 3), card(2, 7), card(2, 21), card(2, 90), card(2, 180)].map(ankiStage),
    [null, "beginner", "beginner", "beginner", "adept", "seasoned", "expert", "master"]);
  assert.equal(ankiStage(card(2, 400, -1)), "master", "a suspended card keeps its stage");
});

test("deck names are quoted for Anki search", () => {
  assert.equal(deckQuery('日本語::Core "2k"'), 'deck:"日本語::Core \\"2k\\""');
  assert.equal(deckQuery("a_b*c\\d"), 'deck:"a\\_b\\*c\\\\d"');
});

const fields = (word, reading, meaning) => ({Expression:{value:word, order:0}, Reading:{value:reading, order:1}, Meaning:{value:meaning, order:2}});
const cards = [
  {cardId:11, note:1, type:2, queue:2, interval:30, fields:fields("食べる", "たべる", "to eat")},
  {cardId:12, note:1, type:2, queue:2, interval:200, fields:fields("食べる", "たべる", "to eat")},
  {cardId:21, note:2, type:1, queue:1, interval:-600, fields:fields("飲[の]む", "", "to drink")},
  {cardId:31, note:3, type:0, queue:0, interval:0, fields:fields("新しい", "あたらしい", "new")},
  {cardId:41, note:4, type:2, queue:2, interval:10, fields:fields("", "から", "empty")},
];
const reviews = {11:[{id:Date.UTC(2025, 2, 3, 12)}, {id:Date.UTC(2025, 2, 1, 12)}], 12:[{id:Date.UTC(2025, 1, 1, 12)}], 21:[]};
const mapping = {word:"Expression", reading:"Reading", meaning:"Meaning"};

test("one word per note, at its most advanced card and its earliest review", () => {
  const stats = {};
  const words = notesToWords(cards, reviews, mapping, "UTC", stats);
  assert.equal(stats.skipped, 1);
  assert.deepEqual(words, [
    {source_item_id:"anki:1", word:"食べる", reading:"たべる", en:"to eat", srs_stage:"master", studied_on:"2025-02-01"},
    {source_item_id:"anki:2", word:"飲む", reading:"のむ", en:"to drink", srs_stage:"beginner", studied_on:""},
  ]);
});

// A fake AnkiConnect that records every action, to check the protocol and batching.
function fakeAnki(log, {permission = "granted", requireApiKey = false, error = null} = {}) {
  return async (url, init) => {
    const body = JSON.parse(init.body);
    log.push({url:String(url), body, init});
    const results = {
      requestPermission:{permission, requireApiKey, version:6},
      deckNames:["日本語"],
      findCards:cards.map(c => c.cardId),
      cardsInfo:cards.filter(c => body.params.cards?.includes(c.cardId)),
      getReviewsOfCards:Object.fromEntries(Object.entries(reviews).filter(([id]) => body.params.cards?.includes(Number(id)))),
    };
    return new Response(JSON.stringify({result:results[body.action] ?? null, error}), {status:200});
  };
}

test("AnkiConnect reads a deck with simple requests, version 6 and the optional key", async () => {
  const log = [];
  const invoke = ankiConnect(fakeAnki(log), {key:"local-key"});
  assert.deepEqual(await connectAnki(invoke), {requireApiKey:false});
  const {count, names, sample} = await deckFields(invoke, "日本語");
  assert.equal(count, 5);
  assert.deepEqual(names, ["Expression", "Reading", "Meaning"]);
  assert.equal(sample[0].Expression, "食べる");
  const progress = [];
  const snapshot = await readAnkiDeck(invoke, {deck:"日本語", mapping, timeZone:"UTC", onProgress:info => progress.push(info)});
  assert.deepEqual(readLearnerSnapshot(JSON.parse(JSON.stringify(snapshot)), "anki").words.map(w => w.source_item_id), ["anki:1", "anki:2"]);
  assert.equal(snapshot.skipped, 1);
  assert.deepEqual(progress, [{step:"cards", page:1, pages:1}]);
  for (const {url, body, init} of log) {
    assert.equal(url, "http://127.0.0.1:8765");
    assert.equal(init.method, "POST"); assert.equal(init.headers["Content-Type"], "text/plain"); assert.equal(init.credentials, "omit");
    assert.equal(body.version, 6); assert.equal(body.key, "local-key");
  }
  assert.equal(log.find(e => e.body.action === "findCards").body.params.query, 'deck:"日本語" -is:new');
});

test("AnkiConnect refusals and errors become readable messages", async () => {
  await assert.rejects(connectAnki(ankiConnect(fakeAnki([], {permission:"denied"}))), e => e.i18n[0] === "myAnki.error.denied");
  assert.deepEqual(await connectAnki(ankiConnect(fakeAnki([], {requireApiKey:true}))), {requireApiKey:true});
  await assert.rejects(ankiConnect(fakeAnki([], {error:"valid api key must be provided"}))("deckNames"), e => e.i18n[0] === "myAnki.error.key");
  await assert.rejects(ankiConnect(fakeAnki([], {error:"collection is not available"}))("deckNames"), e => e.i18n[0] === "myAnki.error.anki");
  await assert.rejects(ankiConnect(async () => { throw TypeError("Failed to fetch"); })("deckNames"), e => e.i18n[0] === "myAnki.error.unreachable");
});

test("a Notes in Plain Text export with headers, quotes and furigana", () => {
  const text = "\ufeff#separator:tab\n#html:true\n#guid column:1\n#notetype column:2\n#deck column:3\n" +
    "a1\tJapanese\t日本語\t食[た]べる\t\"to eat\tconsume\"\n" +
    "b2\tJapanese\t日本語\t<b>猫</b>\tcat\n" +
    "c3\tJapanese\t日本語\t\t(blank)\n";
  const parsed = parseAnkiText(text);
  assert.deepEqual(parsed.columns.map(c => [c.index, c.role]), [[0, "guid"], [1, "notetype"], [2, "deck"], [3, ""], [4, ""]]);
  assert.equal(parsed.columns[3].sample, "食[た]べる");
  const stats = {};
  const words = textToWords(parsed, {word:"3", reading:"", meaning:"4"}, stats);
  assert.equal(stats.skipped, 1);
  assert.deepEqual(words, [
    {source_item_id:"anki:a1", word:"食べる", reading:"たべる", en:"to eat consume", srs_stage:"beginner", studied_on:""},
    {source_item_id:"anki:b2", word:"猫", reading:"", en:"cat", srs_stage:"beginner", studied_on:""},
  ]);
});

test("an export without headers is sniffed, and the same word twice is kept once", () => {
  const parsed = parseAnkiText("犬,いぬ,dog\r\n犬,いぬ,\"a dog, the animal\"\n");
  assert.equal(parsed.columns.length, 3);
  const words = textToWords(parsed, {word:"0", reading:"1", meaning:"2"});
  assert.deepEqual(words.map(w => [w.source_item_id, w.en]), [["anki:犬|いぬ", "dog"]]);
  assert.throws(() => parseAnkiText("#separator:tab\n\n"), /no notes/);
});
