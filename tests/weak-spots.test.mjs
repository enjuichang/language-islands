import test from "node:test";
import assert from "node:assert/strict";
import {weakSpots} from "../site/weak-spots.js";
import {rankOf} from "../site/proficiency.js";

test("weak spots rank places by Beginner and Adept words, then by their share", () => {
  const w = stage => ({srs_stage: stage});
  const groups = [
    {ja: "鉄道", words: [w("beginner"), w("master"), w("master"), w("adept")]},
    {ja: "食事", words: [w("adept"), w("beginner")]},
    {ja: "天気", words: [w("expert"), w("seasoned")]},
    {ja: "登山", words: [w("beginner"), w(undefined)]},
  ];
  const spots = weakSpots(groups, group => group.words, rankOf);
  assert.deepEqual(spots.map(s => [s.group.ja, s.weak.length, s.total]), [["食事", 2, 2], ["鉄道", 2, 4], ["登山", 1, 2]]);
  assert.equal(weakSpots(groups, group => group.words, rankOf, 1).length, 1);
});
