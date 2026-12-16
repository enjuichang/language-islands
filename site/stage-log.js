// The stage log: Bunpro reports only each word's current SRS stage, so every import records
// what it saw. Past stages cannot be recovered, which is why the log starts before anything
// reads it. Pure, so it runs in the browser (visitors' maps) and in Node (the local import).
//
//   {version: 1, words: {"1050": [["2026-12-16", "adept"], ["2027-02-01", "seasoned"]]}}
//
// Each word keeps one entry per change of stage, oldest first.
export const emptyLog=()=>({version:1,words:{}});
const day=/^\d{4}-\d{2}-\d{2}$/;

// A log this version can't fully read is refused rather than rewritten, so no history is lost.
export function readLog(value) {
  if (value && typeof value==="object" && value.version!==undefined && value.version!==1) throw Error("The stage log has an unknown version ("+value.version+").");
  if (!value || value.version!==1 || typeof value.words!=="object" || Array.isArray(value.words)) return emptyLog();
  const words={};
  for (const [id,entries] of Object.entries(value.words)) {
    // An entry this version can't read stops here instead of being dropped on the next write.
    if (!Array.isArray(entries) || !entries.every(entry=>Array.isArray(entry) && day.test(entry[0]) && typeof entry[1]==="string")) throw Error("The stage log has an entry it can't read, for word "+id+".");
    if (entries.length) words[id]=[...entries].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
  }
  return {version:1,words};
}

// Records each word's stage on observedOn. An unchanged stage adds nothing; a second import
// on the same day replaces that day's entry. Returns a new log.
export function recordStages(log,words,observedOn) {
  if (!day.test(observedOn)) throw Error("The observation date must be YYYY-MM-DD.");
  const next={version:1,words:{...log.words}};
  for (const word of words) {
    const id=String(word.source_item_id ?? ""),stage=word.srs_stage;
    if (!id || typeof stage!=="string" || !stage) continue;
    const entries=[...(next.words[id] ?? [])].filter(([when])=>when<=observedOn);
    const later=(next.words[id] ?? []).filter(([when])=>when>observedOn);
    if (entries.at(-1)?.[0]===observedOn) entries.pop();
    if (entries.at(-1)?.[1]!==stage) entries.push([observedOn,stage]);
    // An older observation can land before entries already logged: drop any that now repeat
    // the stage before them, so each entry still marks a change.
    next.words[id]=[...entries,...later].filter((entry,i,all)=>i===0 || all[i-1][1]!==entry[1]);
  }
  return next;
}

// The stage seen most recently on or before date, or null before the first observation.
export function stageAt(log,id,date) {
  let stage=null;
  for (const [when,seen] of log.words[String(id)] ?? []) {
    if (when>date) break;
    stage=seen;
  }
  return stage;
}

export const today=(now=new Date())=>now.toISOString().slice(0,10);
