// Reads a learner's Anki words, either live from Anki desktop through the AnkiConnect add-on
// or from a "Notes in Plain Text" export. Anki has no web API and every deck is laid out
// differently, so the visitor maps which field holds the word, the reading and the meaning.
// Everything here is pure, so it runs in Node for the tests.
import {stages, failure} from "./bunpro-fetch.js";
import {learnerFormat} from "./learner-snapshot.js";
import {localDay} from "./wanikani-fetch.js";

export const ankiConnectBase = "http://127.0.0.1:8765";
const version = 6;

// One AnkiConnect action. The body is sent as text/plain so the browser makes a simple
// request: AnkiConnect reads JSON from any body, and there is no preflight to fail.
export function ankiConnect(request = fetch, {base = ankiConnectBase, key = "", signal} = {}) {
  return async function invoke(action, params = {}) {
    const timeout = AbortSignal.timeout(action === "requestPermission" ? 120000 : 60000);
    let response;
    try {
      response = await request(base, {method:"POST", credentials:"omit", referrerPolicy:"no-referrer", redirect:"error",
        signal:signal ? AbortSignal.any([signal, timeout]) : timeout,
        headers:{"Content-Type":"text/plain"}, body:JSON.stringify({action, version, params, ...(key ? {key} : {})})});
    } catch (error) {
      if (signal?.aborted) throw error;
      throw failure("Anki could not be reached. Open Anki with AnkiConnect installed.", "myAnki.error.unreachable");
    }
    if (!response.ok) throw failure("AnkiConnect returned HTTP " + response.status + ".", "myAnki.error.http", {status:String(response.status)});
    let body;
    try { body = await response.json(); }
    catch { throw failure("AnkiConnect returned an unreadable response.", "myAnki.error.unreadable"); }
    if (body?.error) {
      if (/valid api key/i.test(body.error)) throw failure("AnkiConnect needs its API key.", "myAnki.error.key");
      throw failure("AnkiConnect: " + body.error, "myAnki.error.anki", {message:String(body.error).slice(0, 200)});
    }
    return body?.result;
  };
}

// Asks Anki to let this site in. Anki shows a dialog the first time; the answer is kept there.
export async function connectAnki(invoke) {
  const result = await invoke("requestPermission");
  if (result?.permission !== "granted") throw failure("Anki did not allow this site.", "myAnki.error.denied");
  return {requireApiKey:Boolean(result.requireApiKey)};
}

// Anki search syntax: quote the deck, escape quotes and backslashes, and keep * and _ literal.
export const deckQuery = deck => 'deck:"' + deck.replace(/[\\"*_]/g, c => "\\" + c) + '"';

// Field text without HTML, sound tags or entities.
const entities = {amp:"&", lt:"<", gt:">", quot:'"', apos:"'", nbsp:" "};
// A numeric entity outside Unicode, or a lone surrogate, becomes a space rather than an error.
function codePoint(name) {
  const hex = name[1].toLowerCase() === "x", n = parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
  return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : " ";
}
export function fieldText(value) {
  return String(value ?? "").replace(/\[sound:[^\]]*\]/g, " ").replace(/<br\s*\/?>|<\/(?:div|p|li)>/gi, " ").replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, name) => name[0] === "#" ? codePoint(name) : entities[name.toLowerCase()] ?? match)
    .replace(/\s+/g, " ").trim();
}
// Anki's Japanese furigana, such as 食[た]べる, お金[おかね] or 日本[にほん] 語[ご], gives a word and
// a reading. As in Anki, a bracket covers the text back to the previous space. A bracket that
// holds anything but kana, such as 行く [godan], is a note: it is dropped and gives no reading.
const furigana = / ?([^ [\]>]+?)\[([^\]]*)\]/g;
const kana = /^[\p{Script=Hiragana}\p{Script=Katakana}ー・]+$/u;
export function splitFurigana(value) {
  const text = fieldText(value);
  if (!/\[[^\]]*\]/.test(text)) return {word:text, reading:""};
  let ruby = false;
  const reading = text.replace(furigana, (match, base, over) => kana.test(over) ? (ruby = true, over) : base)
    .replace(/\s*\[[^\]]*\]/g, "").replace(/\s+/g, "");
  const word = text.replace(furigana, "$1").replace(/\s*\[[^\]]*\]/g, "").replace(/\s+/g, "");
  return {word, reading:ruby ? reading : ""};
}

// Field names, in the order the visitor will see them, with a first guess for each role.
const guesses = {
  word:/^(expression|vocab(ulary)?(\s*-?\s*kanji)?|word|kanji|japanese|front|term|headword|単語|語彙|表記)$/i,
  reading:/^(reading|kana|furigana|vocab(ulary)?\s*-?\s*(reading|kana|furigana)|yomi|読み|かな)$/i,
  meaning:/^(meaning|english|definition|glossary|vocab(ulary)?\s*-?\s*(meaning|english|definition)|back|translation|意味)$/i,
};
export function guessFields(names) {
  const pick = role => names.find(name => guesses[role].test(name.trim())) ?? "";
  const word = pick("word") || names[0] || "";
  return {word, reading:pick("reading"), meaning:pick("meaning") || names.find(n => n !== word) || ""};
}

// The five map stages from a card's interval: learning cards and intervals under a week are
// Beginner, then under 3 weeks (Anki's "young"), 3 months, 6 months, and the rest Master.
export function ankiStage(card) {
  if (!card || card.type === 0 || card.queue === 0) return null;
  const days = Number(card.interval);
  if (card.type === 1 || card.type === 3 || !(days >= 7)) return stages[0];
  return days < 21 ? stages[1] : days < 90 ? stages[2] : days < 180 ? stages[3] : stages[4];
}

export function wordFrom(fields, mapping) {
  const read = name => name ? fields[name] ?? "" : "";
  const head = splitFurigana(read(mapping.word));
  const reading = mapping.reading ? splitFurigana(read(mapping.reading)) : {word:"", reading:""};
  return {word:head.word, reading:head.reading || reading.reading || reading.word, en:fieldText(read(mapping.meaning)).slice(0, 200)};
}

const later = (a, b) => !a ? b : stages.indexOf(a) >= stages.indexOf(b) ? a : b;
// One word per note: the most advanced of its cards, first studied at its earliest review.
// `stats.skipped` counts studied cards whose word field is empty, such as another note type's.
export function notesToWords(cards, reviews, mapping, timeZone, stats = {}) {
  stats.skipped ??= 0;
  const notes = new Map();
  for (const card of cards) {
    const stage = ankiStage(card);
    if (!stage) continue;
    const fields = Object.fromEntries(Object.entries(card.fields ?? {}).map(([name, field]) => [name, field?.value ?? ""]));
    const word = wordFrom(fields, mapping);
    if (!word.word) { stats.skipped++; continue; }
    const first = Math.min(...(reviews?.[card.cardId] ?? []).map(r => Number(r.id)).filter(Number.isFinite));
    const id = "anki:" + card.note;
    const prior = notes.get(id);
    const studied = Number.isFinite(first) ? first : Infinity;
    if (prior) { prior.srs_stage = later(prior.srs_stage, stage); prior.first = Math.min(prior.first, studied); continue; }
    notes.set(id, {source_item_id:id, ...word, srs_stage:stage, first:studied});
  }
  return [...notes.values()].map(({first, ...word}) => ({...word, studied_on:Number.isFinite(first) ? localDay(new Date(first).toISOString(), timeZone) : ""}));
}

export const snapshotOf = words => ({format:learnerFormat, version:1, source:"anki", exported_at:new Date().toISOString(), words});

const chunk = (list, size) => Array.from({length:Math.ceil(list.length / size)}, (_, i) => list.slice(i * size, i * size + size));
// The field names used by studied notes in a deck, from up to 100 cards spread across it, so a
// deck that mixes note types usually shows each type's fields.
export async function deckFields(invoke, deck) {
  const ids = (await invoke("findCards", {query:deckQuery(deck) + " -is:new"})) ?? [];
  if (!ids.length) return {count:0, names:[], sample:[]};
  const step = Math.max(1, ids.length / 100);
  const spread = [...new Set(Array.from({length:Math.min(100, ids.length)}, (_, i) => ids[Math.floor(i * step)]))];
  const sample = (await invoke("cardsInfo", {cards:spread})) ?? [];
  const names = [];
  for (const card of sample) for (const [name, field] of Object.entries(card.fields ?? {}).sort((a, b) => (a[1]?.order ?? 0) - (b[1]?.order ?? 0))) {
    if (!names.includes(name)) names.push(name);
  }
  return {count:ids.length, names, sample:sample.map(card => Object.fromEntries(Object.entries(card.fields ?? {}).map(([name, f]) => [name, f?.value ?? ""])))};
}

export async function readAnkiDeck(invoke, {deck, mapping, onProgress, signal, timeZone} = {}) {
  const check = () => { if (signal?.aborted) throw signal.reason ?? Error("Cancelled."); };
  const ids = (await invoke("findCards", {query:deckQuery(deck) + " -is:new"})) ?? [];
  const cards = [], reviews = {};
  const parts = chunk(ids, 500);
  for (const [i, part] of parts.entries()) {
    check();
    onProgress?.({step:"cards", page:i + 1, pages:parts.length});
    cards.push(...((await invoke("cardsInfo", {cards:part})) ?? []));
    Object.assign(reviews, (await invoke("getReviewsOfCards", {cards:part})) ?? {});
  }
  check();
  const stats = {};
  return {...snapshotOf(notesToWords(cards, reviews, mapping, timeZone, stats)), skipped:stats.skipped};
}

// "Notes in Plain Text" export: optional #key:value header lines, then rows separated by a tab
// (or the #separator named), with fields quoted CSV-style when they hold the separator.
const separators = {tab:"\t", comma:",", semicolon:";", space:" ", pipe:"|", colon:":"};
function parseRows(text, separator) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === separator) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(f => f.trim()));
}
export function parseAnkiText(text) {
  text = String(text).replace(/^\ufeff/, "");
  const lines = text.split(/\r?\n/), header = {};
  let start = 0;
  while (start < lines.length && lines[start].startsWith("#")) {
    const [, key, value] = lines[start].match(/^#([\w ]+):(.*)$/) ?? [];
    if (key) header[key.trim().toLowerCase()] = value.trim();
    start++;
  }
  const body = lines.slice(start).join("\n");
  const firstLine = lines[start] ?? "";
  const separator = separators[header.separator?.toLowerCase()] ?? header.separator?.[0] ??
    (firstLine.includes("\t") ? "\t" : firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",");
  const rows = parseRows(body, separator);
  const width = Math.max(0, ...rows.map(r => r.length));
  if (!rows.length || width < 1) throw failure("This file has no notes.", "myAnki.error.emptyFile");
  const named = header.columns ? parseRows(header.columns, separator)[0] ?? [] : [];
  const special = {};
  for (const key of ["guid", "notetype", "deck", "tags"]) {
    const n = Number(header[key + " column"]);
    if (Number.isInteger(n) && n >= 1) special[n - 1] = key;
  }
  const columns = Array.from({length:width}, (_, i) => ({index:i, name:named[i] || "", role:special[i] ?? "",
    sample:fieldText(rows.find(r => fieldText(r[i]))?.[i] ?? "").slice(0, 40)}));
  return {columns, rows, html:header.html !== "false"};
}

// Words from an export. It carries no review history, so every word is Beginner with no date.
export function textToWords({rows, columns}, mapping, stats = {}) {
  stats.skipped ??= 0;
  const guid = columns.find(c => c.role === "guid")?.index;
  const words = new Map();
  for (const row of rows) {
    const fields = Object.fromEntries(row.map((value, i) => [String(i), value]));
    const word = wordFrom(fields, mapping);
    if (!word.word) { stats.skipped++; continue; }
    const id = guid !== undefined && row[guid] ? "anki:" + row[guid].trim() : "anki:" + word.word + "|" + word.reading;
    if (!words.has(id.slice(0, 80))) words.set(id.slice(0, 80), {source_item_id:id.slice(0, 80), ...word, srs_stage:stages[0], studied_on:""});
  }
  return [...words.values()];
}
