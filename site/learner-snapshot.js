// Snapshots from services other than Bunpro (WaniKani, Anki) and their placement on the map.
// Those words have no Bunpro vocabulary ID, so they are placed by matching the headword and
// reading against the catalog. Unmatched words are listed as Awaiting placement, as for Bunpro.
import {stages, failure} from "./bunpro-fetch.js";

export const learnerFormat = "kotoba-islands/learner-snapshot";
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const text = value => typeof value === "string" ? value.trim() : "";

// Keeps only known fields, so a token pasted into a file by mistake is dropped.
export function readLearnerSnapshot(source, expected) {
  if (!source || typeof source !== "object" || source.format !== learnerFormat || source.version !== 1 ||
      source.source !== expected || !Array.isArray(source.words)) {
    throw failure("This is not a Kotoba Islands " + expected + " snapshot.", "learner.error.notSnapshot");
  }
  const words = [], seen = new Set();
  for (const raw of source.words) {
    const id = text(raw?.source_item_id);
    if (!id || id.length > 80 || !text(raw.word) || !stages.includes(raw.srs_stage)) {
      throw failure("A word is missing its ID, headword or stage.", "learner.error.incomplete");
    }
    if (seen.has(id)) throw failure("The snapshot lists " + id + " twice.", "learner.error.duplicate", {id});
    seen.add(id);
    words.push({source_item_id:id, word:text(raw.word), reading:text(raw.reading), en:text(raw.en), srs_stage:raw.srs_stage,
      studied_on:datePattern.test(raw.studied_on) ? raw.studied_on : ""});
  }
  const stageCounts = Object.fromEntries(stages.map(stage => [stage, words.filter(w => w.srs_stage === stage).length]));
  return {format:learnerFormat, version:1, source:expected, saved_at:text(source.exported_at) || new Date().toISOString(), stageCounts, words};
}

// Full-width forms and the 〜 that marks suffixes compare equal. Readings also fold katakana
// to hiragana; headwords keep their script, so ハシ and はし stay different words.
export function matchKey(value, reading = false) {
  const key = text(value).normalize("NFKC").replace(/^[〜~]+|[〜~]+$/g, "").trim();
  return reading ? key.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)) : key;
}

export function headwordIndex(catalog) {
  const pairs = new Map(), words = new Map(), aliases = new Map(), readings = new Map();
  const add = (map, key, id) => { if (key) map.set(key, [...(map.get(key) ?? []), id]); };
  for (const [id, item] of catalog.items) {
    const word = matchKey(item.word);
    readings.set(id, matchKey(item.reading, true));
    add(pairs, word + "|" + matchKey(item.reading || item.word, true), id);
    add(words, word, id);
    for (const alias of item.aliases ?? []) add(aliases, matchKey(alias), id);
  }
  return {pairs, words, aliases, readings};
}

// The catalog ID for a word: headword and reading first, then a headword or alternate
// spelling that names exactly one catalog item. That fallback applies only when the readings
// agree or one side has none, so 一日 (ついたち) is never placed on 一日 (いちにち). Anything else stays unplaced.
export function catalogMatch(word, index) {
  const head = matchKey(word.word), reading = matchKey(word.reading, true);
  const exact = index.pairs.get(head + "|" + (reading || matchKey(word.word, true)));
  if (exact?.length === 1) return exact[0];
  if (exact?.length > 1) return null;
  const agrees = id => !reading || !index.readings.get(id) || index.readings.get(id) === reading;
  const unique = ids => ids?.length === 1 && agrees(ids[0]) ? ids[0] : null;
  return unique(index.words.get(head)) ?? unique(index.aliases.get(head));
}

const later = (a, b) => stages.indexOf(a) >= stages.indexOf(b) ? a : b;
const earlier = (a, b) => !a ? b : !b ? a : a < b ? a : b;
// Rewrites a learner snapshot into the Bunpro snapshot shape that `normalize()` places.
// Two of the learner's cards for one catalog word become one word, at the more advanced
// stage and the earlier date.
export function placeByHeadword(snapshot, catalog) {
  const index = headwordIndex(catalog), placed = new Map(), words = [];
  for (const mine of snapshot.words) {
    const id = catalogMatch(mine, index);
    if (!id) { words.push({...mine, jlpt:"Unranked"}); continue; }
    const prior = placed.get(id);
    if (prior) { prior.srs_stage = later(prior.srs_stage, mine.srs_stage); prior.studied_on = earlier(prior.studied_on, mine.studied_on); continue; }
    const row = {...mine, source_item_id:id, origin_id:mine.source_item_id, jlpt:"Unranked"};
    placed.set(id, row); words.push(row);
  }
  return {...snapshot, words};
}
