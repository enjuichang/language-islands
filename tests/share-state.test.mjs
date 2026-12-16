import test from "node:test";
import assert from "node:assert/strict";
import {readShareState, writeShareState, wordId, findWord} from "../site/share-state.js";

test("a shared address round-trips the collection, geography, color, history date, word, zoom and globe", () => {
  const state = {atlas: "bunpro", geography: "islands", color: "jlpt", history: true, date: "2025-06-01",
    word: "1050", zoom: 4.123, center: {x: 3, y: 4}, globe: true};
  const search = writeShareState("?lang=ja", state, {atlas: "sample", geography: "continents"});
  assert.equal(search, "?lang=ja&atlas=bunpro&geo=islands&color=jlpt&mode=history&at=2025-06-01&word=1050&z=4.12&view=globe");
  assert.deepEqual(readShareState(search), {atlas: "bunpro", geography: "islands", color: "jlpt", history: true,
    date: "2025-06-01", word: "1050", zoom: 4.12, center: null, globe: true});
});

test("a plain visit keeps a plain address, and any shared view names its collection and geography", () => {
  const defaults = {atlas: "bunpro", geography: "continents"};
  assert.equal(writeShareState("", {atlas: "bunpro", geography: "continents", color: null, history: false, date: null, word: null, zoom: 1}, defaults), "");
  assert.equal(writeShareState("", {atlas: "sample", geography: "islands", zoom: 1}, defaults), "?atlas=sample&geo=islands");
  assert.equal(writeShareState("?x=1&word=9", {atlas: "bunpro", geography: "continents", zoom: 2, center: {x: 12.3456, y: 1}}, defaults),
    "?atlas=bunpro&geo=continents&z=2&x=12.35&y=1");
  // A flat map at zoom 1 has no center to keep; the globe's facing is kept at any zoom.
  assert.equal(writeShareState("", {atlas: "bunpro", geography: "continents", zoom: 1, center: {x: 3, y: 2}}, defaults), "");
  assert.equal(writeShareState("", {atlas: "bunpro", geography: "continents", zoom: 1, center: {x: 3, y: 2}, globe: true}, defaults),
    "?atlas=bunpro&geo=continents&x=3&y=2&view=globe");
  // The camera center is left out when a word is selected, since the word is the center.
  assert.equal(writeShareState("", {atlas: "bunpro", geography: "continents", zoom: 3, word: "5", center: {x: 3, y: 2}}, defaults),
    "?atlas=bunpro&geo=continents&word=5&z=3");
  // The starting collection, before any dated study, is written as "start".
  assert.equal(writeShareState("", {atlas: "bunpro", geography: "continents", date: ""}, defaults), "?atlas=bunpro&geo=continents&at=start");
  assert.equal(readShareState("?at=start").date, "");
});

test("unknown or malformed values are ignored", () => {
  assert.deepEqual(readShareState("?atlas=other&geo=moon&color=sepia&mode=edit&at=yesterday&z=40&x=99&y=2&view=cube"), {
    atlas: null, geography: null, color: null, history: false, date: null, word: null, zoom: null, center: null, globe: false});
  assert.equal(readShareState("?z=").zoom, null);
});

test("Bunpro words are found by id and other words by headword and reading", () => {
  const words = [{source_item_id: "7", word: "駅"}, {word: "電車"}, {word: "生", reading: "せい"}, {word: "生", reading: "なま"}];
  assert.equal(wordId(words[0]), "7");
  assert.equal(findWord(words, "7"), words[0]);
  assert.equal(findWord(words, "電車"), words[1]);
  assert.equal(findWord(words, wordId(words[3])), words[3]);
  assert.equal(findWord(words, "駅"), null);
  assert.equal(findWord(words, null), null);
});
