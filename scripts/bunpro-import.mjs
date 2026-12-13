import {mkdir, writeFile, rename, rm} from "node:fs/promises";
import {fileURLToPath, pathToFileURL} from "node:url";
import {setTimeout as wait} from "node:timers/promises";
import {localToken, reader, stages} from "./bunpro-client.mjs";

const clean = value => typeof value === "string" ? value.trim() : "";
const levelPattern = /^N[1-5]$/;
const studyDate = new Intl.DateTimeFormat("en-CA",{
  timeZone:"America/New_York", year:"numeric", month:"2-digit", day:"2-digit"
});
function effectiveDate(timestamp) {
  if (!timestamp) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(timestamp)) return timestamp;
  const time = Date.parse(timestamp);
  if (!Number.isFinite(time)) throw Error("Unrecognized first-study timestamp.");
  const parts = Object.fromEntries(studyDate.formatToParts(time).map(p=>[p.type,p.value]));
  return [parts.year,parts.month,parts.day].join("-");
}
export const kanaReading = value => clean(value).replace(/[\p{Script=Han}\p{Script=Latin}々ヶ〆]+[（(]([^（）()]+)[）)]/gu,"$1");
export function vocabularyRow(review, item, stage) {
  const id = review?.reviewable_id;
  if (review?.reviewable_type !== "Vocab" || !id || !item || item.type_pascal !== "Vocab" || String(item.id)!==String(id)) {
    throw Error("A vocabulary review could not be joined to its vocabulary item.");
  }
  const word=clean(item.title), en=clean(item.meaning), raw_level=clean(item.level);
  if (!word || !en) throw Error("A vocabulary record is missing its headword or meaning.");
  // Bunpro annotates kanji runs inline, e.g. 食（た）べる → たべる.
  const reading=kanaReading(item.furigana)
    || (/^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(word)?word:"");
  const alternate=item.alternate_spellings??item.aliases;
  const aliases=Array.isArray(alternate)?[...new Set(alternate.map(clean).filter(form=>form && form!==word))]:[];
  return {source:"bunpro",source_item_id:String(id),word,reading,en,zh_Hant:"",...(aliases.length?{aliases}:{}),
    raw_level,jlpt:levelPattern.test(raw_level)?raw_level:"Unranked",
    studied_on:effectiveDate(review.started_studying_at),srs_stage:stage,status:"studied",kind:"vocabulary"};
}
export async function fetchVocabulary(read) {
  const counts = (await read("srs_level_overview"))?.vocab;
  const words = new Map();
  for (const stage of stages) {
    const count = counts?.[stage];
    if (!Number.isSafeInteger(count) || count < 0) throw Error("Invalid Bunpro stage count.");
    let collected = 0, pages = count ? 1 : 0;
    for (let page = 1; page <= pages; page++) {
      const result = await read("srs_level_details?level="+stage+"&reviewable_type=Vocab&page="+page);
      const metadata = result?.pagy;
      if (metadata?.page !== page || metadata.count !== count || !Number.isSafeInteger(metadata.pages) ||
          metadata.pages < page || (page>1 && metadata.pages!==pages) ||
          !Array.isArray(result.reviews?.data) || !Array.isArray(result.reviews?.included)) {
        throw Error("Incomplete or changed Bunpro pagination for "+stage+".");
      }
      pages = metadata.pages;
      const included=new Map(result.reviews.included.filter(i=>i.attributes?.type_pascal==="Vocab").map(i=>[String(i.id),i.attributes]));
      for (const resource of result.reviews.data) {
        const review=resource.attributes;
        const row=vocabularyRow(review,included.get(String(review?.reviewable_id)),stage);
        if (words.has(row.source_item_id)) throw Error("Overlapping vocabulary IDs across the Bunpro pages. Retry a clean snapshot.");
        words.set(row.source_item_id,row); collected++;
      }
    }
    if (collected!==count) throw Error("Incomplete Bunpro vocabulary stage "+stage+".");
  }
  const finalCounts = (await read("srs_level_overview"))?.vocab;
  if (stages.some(s=>counts[s]!==finalCounts?.[s])) throw Error("The vocabulary overview changed during the import. Retry the snapshot.");
  return {version:1,stageCounts:Object.fromEntries(stages.map(s=>[s,counts[s]])),words:[...words.values()].sort((a,b)=>Number(a.source_item_id)-Number(b.source_item_id))};
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const folder = new URL("../.private/",import.meta.url);
  const temp = new URL("bunpro-source."+process.pid+".tmp",folder);
  try {
    const read=reader(await localToken());
    const source=await fetchVocabulary(async path=>{await wait(1100);return read(path);});
    await mkdir(folder,{recursive:true,mode:0o700});
    await writeFile(temp,JSON.stringify(source),{mode:0o600});
    await rename(temp,new URL("bunpro-source.json",folder));
    console.log("Reconciled "+source.words.length+" unique vocabulary entries.",source.stageCounts);
  } catch (err) {
    console.error(err.message);process.exitCode=1;
  } finally { await rm(fileURLToPath(temp),{force:true}); }
}
