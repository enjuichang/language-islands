import {readFile, rename, writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {compactAtlas} from "../site/atlas-format.js";

// Publish only the fields used by the map. Raw Bunpro responses and account
// metadata stay local even if the import format later gains additional fields.
const root = new URL("../", import.meta.url);
const source = JSON.parse(await readFile(new URL(".private/bunpro-atlas.json", root), "utf8"));
if (source.version !== 1 || !source.words?.length || !Array.isArray(source.topics)) {
  throw Error("A complete local atlas is required to export a public snapshot.");
}
const text = value => {
  if (typeof value !== "string") throw Error("Invalid text in atlas snapshot.");
  return value;
};
const number = value => {
  if (!Number.isFinite(value)) throw Error("Invalid number in atlas snapshot.");
  return value;
};
const words = source.words.map(w => {
  const word = Object.fromEntries([
    "source_item_id", "word", "reading", "en", "zh_Hant", "jlpt", "srs_stage", "status", "studied_on", "topic"
  ].map(key => [key, text(w[key])]));
  const s = w.semantic;
  word.x = number(w.x);
  word.y = number(w.y);
  word.neighbors = w.neighbors.map(text);
  word.semantic = {
    x: number(s.x), y: number(s.y), topic: text(s.topic), cluster: number(s.cluster),
    neighbors: s.neighbors.map(n => ({id: text(n.id), distance: number(n.distance)})),
  };
  if (w.aliases?.length) word.aliases = w.aliases.map(text);
  return word;
});
const topics = source.topics.map(t => ({ja: text(t.ja), en: text(t.en), zh: text(t.zh)}));
const target = new URL("site/bunpro-atlas.json", root);
const temporary = fileURLToPath(target) + "." + process.pid + ".tmp";
// Stored compactly: rounded coordinates and [id, distance] neighbor pairs. See site/atlas-format.js.
await writeFile(temporary, JSON.stringify(compactAtlas({version: 1, topics, words})) + "\n", {flag: "wx"});
await rename(temporary, target);
console.log("Exported " + words.length + " vocabulary entries for the public atlas.");
