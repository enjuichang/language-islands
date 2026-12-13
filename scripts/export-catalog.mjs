import {readFile, rename, writeFile} from "node:fs/promises";
import {fileURLToPath, pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {catalogFormat} from "../site/bunpro-catalog.js";

// Turns a whole-catalog layout (the bunpro-atlas.json row shape, one row per Bunpro
// vocabulary item) into compact arrays for visitors' maps. Only public vocabulary,
// positions and glosses are kept: no stage, date or other account data.
export function compactCatalog(layout, neighborLimit = 30) {
  if (layout?.version !== 1 || !Array.isArray(layout.words) || !Array.isArray(layout.topics)) {
    throw Error("A catalog layout with version, topics and words is required.");
  }
  const topicIndex = new Map(layout.topics.map((t, i) => [t.ja, i]));
  const index = name => {
    if (!topicIndex.has(name)) throw Error("Unknown topic " + JSON.stringify(name) + ".");
    return topicIndex.get(name);
  };
  const number = value => {
    if (!Number.isFinite(value)) throw Error("Invalid number in catalog layout.");
    return Math.round(value * 1e5) / 1e5;
  };
  const words = [...layout.words].sort((a, b) => Number(a.source_item_id) - Number(b.source_item_id));
  const catalog = {format:catalogFormat, version:1, topics:layout.topics.map(({ja, en, zh}) => ({ja, en, zh})),
    ids:[], word:[], reading:[], en:[], zh_Hant:[], jlpt:[], topic:[], x:[], y:[], sx:[], sy:[], stopic:[], cluster:[], aliases:{}};
  const neighbors = {version:1, island:{}, semantic:{}};
  for (const w of words) {
    const id = String(w.source_item_id);
    catalog.ids.push(Number(id));
    for (const key of ["word", "reading", "en", "zh_Hant", "jlpt"]) catalog[key].push(w[key] ?? "");
    catalog.topic.push(index(w.topic));
    catalog.x.push(number(w.x)); catalog.y.push(number(w.y));
    catalog.sx.push(number(w.semantic.x)); catalog.sy.push(number(w.semantic.y));
    catalog.stopic.push(index(w.semantic.topic)); catalog.cluster.push(w.semantic.cluster);
    if (w.aliases?.length) catalog.aliases[id] = w.aliases;
    neighbors.island[id] = (w.neighbors ?? []).slice(0, neighborLimit).map(Number);
    neighbors.semantic[id] = (w.semantic.neighbors ?? []).slice(0, neighborLimit).map(n => [Number(n.id), Math.round(n.distance * 1e6) / 1e6]);
  }
  return {catalog, neighbors};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = new URL("../", import.meta.url);
  const source = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL(".private/bunpro-catalog-atlas.json", root));
  try {
    const {catalog, neighbors} = compactCatalog(JSON.parse(await readFile(source, "utf8")));
    for (const [name, value] of [["bunpro-catalog.json", catalog], ["bunpro-catalog-neighbors.json", neighbors]]) {
      const target = fileURLToPath(new URL("site/" + name, root));
      const body = JSON.stringify(value) + "\n";
      await writeFile(target + "." + process.pid + ".tmp", body, {flag:"wx"});
      await rename(target + "." + process.pid + ".tmp", target);
      console.log(name + ": " + (Buffer.byteLength(body) / 1e6).toFixed(2) + " MB");
    }
    console.log("Exported " + catalog.ids.length + " catalog items.");
  } catch (error) {
    console.error(error.message); process.exitCode = 1;
  }
}
