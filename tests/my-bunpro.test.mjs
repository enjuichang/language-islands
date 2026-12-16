import test from "node:test";
import assert from "node:assert/strict";
import {readFile, mkdtemp, rm} from "node:fs/promises";
import {spawn, execFileSync} from "node:child_process";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {readSnapshot, catalogFromAtlas, catalogFromCompact, normalize, nearestMeanings, snapshotChanges} from "../site/bunpro-catalog.js";
import {BunproRateLimit, fetchVocabulary, paced, retryDelay} from "../site/bunpro-fetch.js";
import {compactCatalog} from "../scripts/export-catalog.mjs";
import {readAtlas} from "../site/atlas-format.js";
import {snapshotFile} from "../scripts/bunpro-export.mjs";

const atlas = readAtlas(JSON.parse(await readFile(new URL("../site/bunpro-atlas.json", import.meta.url), "utf8")));
const root = fileURLToPath(new URL("../", import.meta.url));
const mine = (id, stage="adept", studied_on="2025-09-01", extra={}) => ({source_item_id:String(id), word:"語", reading:"ご", en:"word", jlpt:"N5", srs_stage:stage, studied_on, ...extra});

test("snapshots keep known fields, skip grammar, reject overlapping stages and blank bad dates", () => {
  const snapshot = readSnapshot({version:1, token:"never-kept", words:[
    mine(6, "adept", "", {api_key:"never-kept"}), mine(117, "master", "not a date"), {...mine(9001), kind:"grammar"},
  ]});
  assert.deepEqual(snapshot.words.map(w => [w.source_item_id, w.srs_stage, w.studied_on]), [["6","adept",""],["117","master",""]]);
  assert.equal(snapshot.skipped, 1);
  assert.ok(!JSON.stringify(snapshot).includes("never-kept"));
  assert.throws(() => readSnapshot({version:1, words:[mine(6), mine(6, "master")]}), /twice/);
  assert.throws(() => readSnapshot({version:1, words:[mine(6, "burned")]}), /stage/);
  assert.throws(() => readSnapshot({format:"other", version:1, words:[]}), /not a Kotoba Islands/);
});

test("normalize places catalog words with the visitor's stages and lists the rest as awaiting placement", () => {
  const catalog = catalogFromAtlas(atlas);
  const ids = ["6", "117", "837"];
  const map = normalize(readSnapshot({version:1, words:[...ids.map(id => mine(id, "seasoned", "2026-01-02")), mine(99999999, "beginner", "")]}), catalog);
  assert.deepEqual(map.words.map(w => w.source_item_id), ids);
  const shirt = map.words[0], published = atlas.words.find(w => w.source_item_id === "6");
  assert.equal(shirt.srs_stage, "seasoned"); assert.equal(shirt.studied_on, "2026-01-02");
  assert.equal(shirt.word, published.word); assert.equal(shirt.x, published.x); assert.equal(shirt.semantic.y, published.semantic.y);
  assert.deepEqual(shirt.semantic.neighbors.map(n => n.id), ["117", "837"]);
  assert.ok(shirt.neighbors.every(id => ids.includes(id)));
  assert.deepEqual(map.awaiting.map(w => [w.source_item_id, w.reason, w.status]), [["99999999", "Awaiting placement", "review"]]);
});

test("Eric's own snapshot rebuilds the published atlas words, dates, stages and positions", () => {
  const snapshot = readSnapshot({version:1, words:atlas.words.map(w => ({...w, kind:"vocabulary"}))});
  const map = normalize(snapshot, catalogFromAtlas(atlas));
  assert.equal(map.awaiting.length, 0);
  assert.equal(map.words.length, atlas.words.length);
  const byId = new Map(atlas.words.map(w => [w.source_item_id, w]));
  for (const w of map.words) {
    const p = byId.get(w.source_item_id);
    assert.deepEqual([w.word, w.studied_on, w.srs_stage, w.x, w.y, w.topic], [p.word, p.studied_on, p.srs_stage, p.x, p.y, p.topic]);
    assert.deepEqual(w.semantic.neighbors, p.semantic.neighbors.slice(0, 8));
  }
});

test("the compact catalog places words like the atlas it was exported from", () => {
  const {catalog, neighbors} = compactCatalog(atlas, 50);
  const compact = catalogFromCompact(JSON.parse(JSON.stringify(catalog)), JSON.parse(JSON.stringify(neighbors)));
  assert.equal(compact.items.size, atlas.words.length);
  const snapshot = readSnapshot({version:1, words:atlas.words.slice(0, 300).map(w => mine(w.source_item_id))});
  const a = normalize(snapshot, catalogFromAtlas(atlas)), b = normalize(snapshot, compact);
  assert.equal(b.words.length, a.words.length);
  for (const [i, w] of b.words.entries()) {
    assert.ok(Math.abs(w.x - a.words[i].x) < 1e-4 && Math.abs(w.semantic.y - a.words[i].semantic.y) < 1e-4);
    assert.deepEqual(w.semantic.neighbors.map(n => n.id), a.words[i].semantic.neighbors.map(n => n.id));
    assert.equal(w.topic, a.words[i].topic);
  }
  assert.ok(!JSON.stringify(catalog).includes("srs_stage") && !JSON.stringify(catalog).includes("studied_on"));
});

test("closest meanings return eight studied items when listed and fall back to map distance otherwise", () => {
  const word = {source_item_id:"1", x:7, y:4.5, semantic:{neighbors:Array.from({length:10}, (_, i) => ({id:String(i + 2), distance:i / 10}))}};
  const others = Array.from({length:12}, (_, i) => ({source_item_id:String(i + 2), x:7 + (12 - i) / 10, y:4.5}));
  const all = new Map(others.map(w => [w.source_item_id, w]));
  assert.deepEqual(nearestMeanings(word, all).map(n => n.id), ["2","3","4","5","6","7","8","9"]);
  const sparse = {...word, semantic:{neighbors:[{id:"3", distance:.1}]}};
  const result = nearestMeanings(sparse, all);
  assert.equal(result.length, 8); assert.equal(result[0].id, "3");
  assert.deepEqual(result.slice(1, 3).map(n => n.id), ["13", "12"]);
  assert.ok(result.slice(1).every(n => n.distance === undefined));
});

test("refresh reports new, changed and removed words", () => {
  const before = {words:[mine(1), mine(2), mine(3)]};
  const after = {words:[mine(1), mine(2, "expert"), mine(4)]};
  assert.deepEqual(snapshotChanges(before, after), {added:1, changed:1, removed:1});
});

test("a 429 with Retry-After pauses and resumes, and cancelling stops the read", async () => {
  const waits = [];
  let calls = 0;
  const read = paced(async () => { if (++calls === 1) throw new BunproRateLimit("7"); return {ok:true}; },
    {wait:async ms => {waits.push(ms);}, onWait:() => {}});
  assert.deepEqual(await read("x"), {ok:true});
  assert.deepEqual(waits, [1100, 7000, 1100]);
  assert.equal(retryDelay(null), 30000); assert.equal(retryDelay("9999"), 120000);
  const controller = new AbortController();
  const progress = [];
  const reading = fetchVocabulary(async () => { controller.abort(Error("Cancelled.")); return {vocab:{beginner:1, adept:0, seasoned:0, expert:0, master:0}}; },
    {signal:controller.signal, onProgress:text => progress.push(text)});
  await assert.rejects(reading, /Cancelled/);
  assert.deepEqual(progress, ["Reading the stage overview"]);
});

test("the exporter writes a keyless snapshot that the site accepts", async () => {
  const folder = await mkdtemp(join(tmpdir(), "kotoba-export-"));
  try {
    const target = join(folder, "my-bunpro.json");
    execFileSync(process.execPath, ["--import", "./tests/fixtures/mock-bunpro-fetch.mjs", "scripts/bunpro-export.mjs", target],
      {cwd:root, env:{...process.env, BUNPRO_API_TOKEN:"synthetic-export-key"}, stdio:"pipe"});
    const text = await readFile(target, "utf8");
    assert.ok(!text.includes("synthetic-export-key"));
    const snapshot = readSnapshot(JSON.parse(text));
    assert.deepEqual(snapshot.words.map(w => [w.source_item_id, w.srs_stage]), [["6","beginner"],["117","master"]]);
    assert.deepEqual(Object.keys(snapshotFile({stageCounts:{}, words:[]})), ["format","version","exported_at","stageCounts","words"]);
  } finally { await rm(folder, {recursive:true, force:true}); }
});

test("the dev server relays Bunpro reads only for same-origin localhost requests with a key", async () => {
  const server = spawn(process.execPath, ["scripts/serve.mjs"], {cwd:root, env:{...process.env, PORT:"0"}, stdio:["ignore","pipe","inherit"]});
  try {
    const origin = await new Promise(resolve => server.stdout.on("data", chunk => {
      const match = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) resolve(match[0]);
    }));
    const status = (path, headers={}) => fetch(origin + path, {headers}).then(r => r.status);
    assert.equal(await status("/bunpro/srs_level_overview"), 403);
    assert.equal(await status("/bunpro/srs_level_overview", {authorization:"Token token=\"x\"", "sec-fetch-site":"cross-site"}), 403);
    assert.equal(await status("/bunpro/user", {authorization:"Token token=\"x\""}), 404);
  } finally { server.kill(); }
});
