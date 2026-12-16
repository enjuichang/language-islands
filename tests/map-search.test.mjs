import test from "node:test";
import assert from "node:assert/strict";
import {rank, mapMatches} from "../site/map-search.js";

test("exact matches rank above prefixes, and prefixes above substrings", () => {
  assert.equal(rank(["駅"], "駅"), 0);
  assert.equal(rank(["station"], "sta"), 1);
  assert.equal(rank(["bus station"], "station"), 2);
  assert.equal(rank(["train", "", undefined], "bus"), 3);
  assert.equal(rank(["Ｓｔａｔｉｏｎ"], "station"), 0);
});

test("map search lists matching places first, then studied, placed words by rank", () => {
  const word = (w, en, extra = {}) => ({word: w, reading: w, en, zh_Hant: "", status: "studied", x: 1, y: 1, ...extra});
  const rows = [word("駅員", "station staff"), word("駅", "station"), word("切符", "ticket"),
    word("駅前", "in front of the station", {status: "saved"}), word("駅弁", "station lunch", {x: undefined})];
  const opened = [];
  const context = {rows, active: [], continental: false, orthographic: false, regions: [], visibleTopics: [], isBunpro: false,
    subtopics: [{ja: "鉄道", en: "Rail stations", anchors: [{x: 1, y: 1}]}, {ja: "食事", en: "Meals", anchors: [{x: 2, y: 2}]}],
    openSubtopic: group => opened.push(group.ja)};
  const results = mapMatches("station", context);
  assert.deepEqual(results.map(r => r.word?.word ?? r.place.ja), ["鉄道", "駅", "駅員"]);
  results[0].open();
  assert.deepEqual(opened, ["鉄道"]);
  assert.deepEqual(mapMatches("  ", context), []);
});
