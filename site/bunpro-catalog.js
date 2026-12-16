// Places a visitor's Bunpro words with a precomputed layout, so no ML runs in the browser.
// The catalog is either the compact whole-vocabulary layout (bunpro-catalog.json plus
// bunpro-catalog-neighbors.json) or, until that exists, Eric's published atlas.
import {stages, failure} from "./bunpro-fetch.js";
import {meaningNeighbors, surfaceDistance} from "./continents.js";

export const snapshotFormat = "kotoba-islands/bunpro-snapshot";
export const catalogFormat = "kotoba-islands/bunpro-catalog";
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const text = value => typeof value === "string" ? value.trim() : "";

// Accepts an exporter file or an in-browser fetch result and keeps only known fields.
// Anything else in the file, such as a key pasted in by mistake, is dropped.
export function readSnapshot(source) {
  if (!source || typeof source !== "object" || !Array.isArray(source.words) ||
      (source.format !== undefined && source.format !== snapshotFormat) || source.version !== 1) {
    throw failure("This is not a Kotoba Islands Bunpro export.", "myBunpro.error.notExport");
  }
  const words = [], seen = new Set();
  let skipped = 0;
  for (const raw of source.words) {
    if (raw?.kind !== undefined && raw.kind !== "vocabulary") {skipped++; continue;}
    const id = String(raw?.source_item_id ?? "");
    if (!/^\d+$/.test(id) || !text(raw.word) || !stages.includes(raw.srs_stage)) {
      throw failure("The export has a word without an ID, headword or Bunpro stage.", "myBunpro.error.incomplete");
    }
    if (seen.has(id)) throw failure("The export lists vocabulary ID " + id + " twice. Export a fresh copy.", "myBunpro.error.duplicate", {id});
    seen.add(id);
    const word = {source_item_id:id, word:text(raw.word), reading:text(raw.reading), en:text(raw.en),
      jlpt:/^N[1-5]$/.test(raw.jlpt) ? raw.jlpt : "Unranked", srs_stage:raw.srs_stage,
      studied_on:datePattern.test(raw.studied_on) ? raw.studied_on : ""};
    if (Array.isArray(raw.aliases)) {
      const aliases = raw.aliases.map(text).filter(Boolean);
      if (aliases.length) word.aliases = aliases;
    }
    words.push(word);
  }
  const stageCounts = Object.fromEntries(stages.map(stage => [stage, words.filter(w => w.srs_stage === stage).length]));
  return {format:snapshotFormat, version:1, saved_at:text(source.exported_at) || new Date().toISOString(), stageCounts, words, skipped};
}

export function catalogFromAtlas(atlas) {
  if (atlas?.version !== 1 || !Array.isArray(atlas.words) || !Array.isArray(atlas.topics)) throw Error("Unrecognized atlas.");
  const items = new Map();
  for (const w of atlas.words) {
    items.set(String(w.source_item_id), {
      word:w.word, reading:w.reading, en:w.en, zh_Hant:w.zh_Hant ?? "", jlpt:w.jlpt, aliases:w.aliases,
      topic:w.topic, x:w.x, y:w.y, island:w.neighbors ?? [],
      semantic:w.semantic && {x:w.semantic.x, y:w.semantic.y, topic:w.semantic.topic, cluster:w.semantic.cluster,
        neighbors:w.semantic.neighbors ?? []},
    });
  }
  return {topics:atlas.topics, items, complete:false};
}

// Compact arrays keep ~10k items small. Topics are indexes into `topics`.
export function catalogFromCompact(catalog, neighbors = {}) {
  if (catalog?.format !== catalogFormat || catalog.version !== 1 || !Array.isArray(catalog.ids)) throw Error("Unrecognized catalog.");
  const items = new Map();
  catalog.ids.forEach((id, i) => {
    id = String(id);
    const topic = catalog.topics[catalog.topic[i]]?.ja ?? "";
    items.set(id, {
      word:catalog.word[i], reading:catalog.reading[i], en:catalog.en[i], zh_Hant:catalog.zh_Hant?.[i] ?? "",
      jlpt:catalog.jlpt[i], aliases:catalog.aliases?.[id], topic, x:catalog.x[i], y:catalog.y[i],
      island:(neighbors.island?.[id] ?? []).map(String),
      semantic:{x:catalog.sx[i], y:catalog.sy[i], topic:catalog.topics[catalog.stopic[i]]?.ja ?? topic, cluster:catalog.cluster[i],
        neighbors:(neighbors.semantic?.[id] ?? []).map(([other, distance]) => ({id:String(other), distance}))},
    });
  });
  return {topics:catalog.topics, items, complete:true};
}

// Bunpro IDs in numeric order, then other services' IDs (such as wk:123) in text order.
const sort = (a, b) => {
  const x = Number(a.source_item_id), y = Number(b.source_item_id), nx = Number.isFinite(x), ny = Number.isFinite(y);
  if (nx && ny) return x - y;
  if (nx !== ny) return nx ? -1 : 1;
  return a.source_item_id < b.source_item_id ? -1 : a.source_item_id > b.source_item_id ? 1 : 0;
};
// Joins a snapshot to the catalog and produces the same rows as bunpro-atlas.json.
// Stages and dates come from the visitor; everything else from the catalog.
export function normalize(snapshot, catalog, limit = 8) {
  const placedIds = new Set(snapshot.words.filter(w => catalog.items.has(w.source_item_id)).map(w => w.source_item_id));
  const words = [], awaiting = [];
  for (const mine of snapshot.words) {
    const item = catalog.items.get(mine.source_item_id);
    if (!item) {
      awaiting.push({...mine, zh_Hant:"", status:"review", reason:"Awaiting placement"});
      continue;
    }
    const row = {source_item_id:mine.source_item_id, word:item.word, reading:item.reading, en:item.en, zh_Hant:item.zh_Hant,
      jlpt:item.jlpt, srs_stage:mine.srs_stage, status:"studied", studied_on:mine.studied_on, topic:item.topic,
      x:item.x, y:item.y, neighbors:item.island.filter(id => placedIds.has(id)).slice(0, limit)};
    if (item.aliases?.length) row.aliases = item.aliases;
    if (item.semantic) row.semantic = {...item.semantic, neighbors:item.semantic.neighbors.filter(n => placedIds.has(n.id)).slice(0, limit)};
    words.push(row);
  }
  return {version:1, topics:catalog.topics, words:words.sort(sort), awaiting:awaiting.sort(sort)};
}

// The eight closest studied meanings, topped up by distance on the map when the catalog
// lists fewer than eight studied neighbors.
export function nearestMeanings(word, activeById, limit = 8) {
  const found = meaningNeighbors(word, activeById);
  if (found.length >= limit) return found.slice(0, limit);
  const taken = new Set([word.source_item_id, ...found.map(n => n.id)]);
  const extra = [...activeById.values()].filter(other => !taken.has(other.source_item_id))
    .map(other => ({id:other.source_item_id, word:other, gap:surfaceDistance(other, word)}))
    .sort((a, b) => a.gap - b.gap).slice(0, limit - found.length)
    .map(({id, word:other}) => ({id, word:other}));
  return [...found, ...extra];
}

export function snapshotChanges(before, after) {
  const old = new Map((before?.words ?? []).map(w => [w.source_item_id, w]));
  const next = new Map(after.words.map(w => [w.source_item_id, w]));
  let added = 0, changed = 0, removed = 0;
  for (const [id, w] of next) {
    const prior = old.get(id);
    if (!prior) added++;
    else if (prior.srs_stage !== w.srs_stage || prior.studied_on !== w.studied_on) changed++;
  }
  for (const id of old.keys()) if (!next.has(id)) removed++;
  return {added, changed, removed};
}
