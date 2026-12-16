import {mkdir, readFile, writeFile, rename, rm} from "node:fs/promises";
import {fileURLToPath, pathToFileURL} from "node:url";
import {localToken} from "./bunpro-client.mjs";
import {fetchVocabulary, paced, reader} from "../site/bunpro-fetch.js";
import {readLog, recordStages, today} from "../site/stage-log.js";

// Appends this import's stages to .private/stage-log.json. Bunpro reports only the current
// stage, so the log is the only record of how stages change between imports.
export async function logStages(folder, words, observedOn = today()) {
  const target = new URL("stage-log.json", folder), temp = new URL("stage-log." + process.pid + ".tmp", folder);
  const before = readLog(JSON.parse(await readFile(target, "utf8").catch(() => "null")));
  await writeFile(temp, JSON.stringify(recordStages(before, words, observedOn)), {mode: 0o600});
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
    await writeFile(temp,JSON.stringify(source),{mode:0o600});
    await rename(temp,new URL("bunpro-source.json",folder));
    await logStages(folder,source.words);
    console.log("Reconciled "+source.words.length+" unique vocabulary entries.",source.stageCounts);
  } catch (err) {
    console.error(err.message);process.exitCode=1;
  } finally { await rm(fileURLToPath(temp),{force:true}); }
}
