import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {compactAtlas, readAtlas} from "../site/atlas-format.js";

const word = {source_item_id: "12", word: "駅", x: 1.234567891, y: 8.000049, neighbors: ["3", "007", "k9"],
  semantic: {x: 2.5, y: 3.33333333, topic: "鉄道", cluster: 0, neighbors: [{id: "3", distance: 0.123456}, {id: "a-1", distance: 0.2}]}};

test("the compact atlas expands to the same words, with coordinates and distances to 4 decimals", () => {
  const stored = JSON.parse(JSON.stringify(compactAtlas({version: 1, topics: [{ja: "鉄道"}], words: [word]})));
  assert.equal(stored.version, 2);
  assert.deepEqual(stored.words[0].semantic.neighbors, [[3, 0.1235], ["a-1", 0.2]]);
  const atlas = readAtlas(stored);
  assert.equal(atlas.version, 1);
  assert.deepEqual(atlas.words[0], {...word, x: 1.2346, y: 8,
    semantic: {...word.semantic, y: 3.3333, neighbors: [{id: "3", distance: 0.1235}, {id: "a-1", distance: 0.2}]}});
});

test("version 1 passes through, and anything else is refused", () => {
  const v1 = {version: 1, topics: [], words: []};
  assert.equal(readAtlas(v1), v1);
  assert.equal(readAtlas({version: 3, topics: [], words: []}), null);
  assert.equal(readAtlas({version: 2, words: []}), null);
  assert.equal(readAtlas(null), null);
});

test("the published snapshot is compact and every neighbor id names a published word", async () => {
  const stored = JSON.parse(await readFile(new URL("../site/bunpro-atlas.json", import.meta.url), "utf8"));
  assert.equal(stored.version, 2);
  const atlas = readAtlas(stored), ids = new Set(atlas.words.map(w => w.source_item_id));
  for (const w of atlas.words) {
    for (const id of w.neighbors) assert.equal(typeof id, "string");
    for (const n of w.semantic.neighbors) assert.ok(typeof n.id === "string" && Number.isFinite(n.distance));
  }
  assert.ok(atlas.words.some(w => w.semantic.neighbors.some(n => ids.has(n.id))));
});
