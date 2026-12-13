#!/usr/bin/env node
// Kotoba Islands · Bunpro exporter (Node 20 or newer).
// Writes my-bunpro.json with your studied vocabulary, stages and first-study dates.
// Your API key is read from BUNPRO_API_TOKEN or a hidden prompt, sent only to api.bunpro.jp,
// and never written to the file. Drop the file on the Kotoba Islands settings page.
import {writeFile, rename} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {fetchVocabulary, paced, reader} from "../site/bunpro-fetch.js";

export const snapshotFormat = "kotoba-islands/bunpro-snapshot";
const fields = ["source_item_id","word","reading","en","aliases","jlpt","raw_level","srs_stage","studied_on","status","kind"];
export function snapshotFile(source, now = new Date()) {
  return {format:snapshotFormat, version:1, exported_at:now.toISOString(), stageCounts:source.stageCounts,
    words:source.words.map(w => Object.fromEntries(fields.filter(k => w[k] !== undefined).map(k => [k, w[k]])))};
}

function hiddenPrompt(question) {
  const {stdin, stdout} = process;
  if (!stdin.isTTY) throw Error("Set BUNPRO_API_TOKEN, or run this in a terminal to be asked for the key.");
  stdout.write(question);
  stdin.setRawMode(true); stdin.resume(); stdin.setEncoding("utf8");
  return new Promise((done, fail) => {
    let value = "";
    stdin.on("data", function typed(chunk) {
      for (const char of chunk) {
        if (char === "\u0003") {stdin.setRawMode(false); stdout.write("\n"); fail(Error("Cancelled.")); return;}
        if (char === "\r" || char === "\n") {
          stdin.setRawMode(false); stdin.pause(); stdin.off("data", typed); stdout.write("\n");
          done(value.trim()); return;
        }
        if (char === "\u007f" || char === "\b") value = value.slice(0, -1);
        else value += char;
      }
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const target = resolve(process.argv[2] ?? "my-bunpro.json");
  const temporary = target + "." + process.pid + ".tmp";
  try {
    const key = process.env.BUNPRO_API_TOKEN?.trim() || await hiddenPrompt("Bunpro API key (Settings → API, input hidden): ");
    if (!key) throw Error("No key entered.");
    const read = paced(reader(key), {onWait: ms => console.log("Bunpro asked to wait " + Math.round(ms / 1000) + " s.")});
    const source = await fetchVocabulary(read, {onProgress: text => console.log(text)});
    await writeFile(temporary, JSON.stringify(snapshotFile(source)) + "\n", {mode: 0o600, flag: "wx"});
    await rename(temporary, target);
    console.log("Saved " + source.words.length + " words to " + target + ". Drop this file on the Kotoba Islands settings page.");
  } catch (error) {
    console.error(error.message); process.exitCode = 1;
    await import("node:fs/promises").then(fs => fs.rm(temporary, {force: true}));
  }
}
