import {mkdir, readFile, writeFile, rename, rm} from "node:fs/promises";
import {fileURLToPath, pathToFileURL} from "node:url";
import {localToken} from "./bunpro-client.mjs";
import {fetchVocabulary, paced, reader} from "../site/bunpro-fetch.js";
import {readLog, recordStages, today} from "../site/stage-log.js";

// Reads .private/stage-log.json. Only a missing file starts a new log; any other read or
// parse error throws, so the history is never overwritten with a single import.
export async function readStageLog(folder) {
  const text = await readFile(new URL("stage-log.json", folder), "utf8").catch(error => { if (error.code === "ENOENT") return "null"; throw error; });
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw Error("stage-log.json is not valid JSON; fix or move it before importing again."); }
  return readLog(parsed);
}

// Appends this import's stages to the log. Bunpro reports only the current stage, so the log
// is the only record of how stages change between imports.
export async function logStages(folder, words, observedOn = today(), before) {
  const target = new URL("stage-log.json", folder), temp = new URL("stage-log." + process.pid + ".tmp", folder);
  const log = recordStages(before ?? await readStageLog(folder), words, observedOn);
  await writeFile(temp, JSON.stringify(log), {mode: 0o600});
  await rename(temp, target);
}

export {fetchVocabulary, kanaReading, vocabularyRow} from "../site/bunpro-fetch.js";

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const folder = new URL("../.private/",import.meta.url);
  const temp = new URL("bunpro-source."+process.pid+".tmp",folder);
  try {
    const read=paced(reader(await localToken()),{onWait:ms=>console.log("Bunpro asked to wait "+Math.round(ms/1000)+" s.")});
    const source=await fetchVocabulary(read,{onProgress:text=>console.log(text)});
    await mkdir(folder,{recursive:true,mode:0o700});
    // The log is checked before the source is replaced, so a bad log fails the whole import.
    const log=await readStageLog(folder);
    await writeFile(temp,JSON.stringify(source),{mode:0o600});
    await rename(temp,new URL("bunpro-source.json",folder));
    await logStages(folder,source.words,today(),log);
    console.log("Reconciled "+source.words.length+" unique vocabulary entries.",source.stageCounts);
  } catch (err) {
    console.error(err.message);process.exitCode=1;
  } finally { await rm(fileURLToPath(temp),{force:true}); }
}
