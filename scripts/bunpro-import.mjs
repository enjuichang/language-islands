import {mkdir, writeFile, rename, rm} from "node:fs/promises";
import {fileURLToPath, pathToFileURL} from "node:url";
import {localToken} from "./bunpro-client.mjs";
import {fetchVocabulary, paced, reader} from "../site/bunpro-fetch.js";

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
    console.log("Reconciled "+source.words.length+" unique vocabulary entries.",source.stageCounts);
  } catch (err) {
    console.error(err.message);process.exitCode=1;
  } finally { await rm(fileURLToPath(temp),{force:true}); }
}
