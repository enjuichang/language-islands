import {localToken, reader, stages} from "./bunpro-client.mjs";
import {pathToFileURL} from "node:url";

// A bounded access probe. No personal payload is persisted or returned to the web UI.
export async function checkAccess(token, request = fetch, {settingsToken = false} = {}) {
  const read = reader(token, request, {settingsToken});
  const overview = (await read("srs_level_overview"))?.vocab;
  if (!overview || stages.some(stage => !Number.isSafeInteger(overview[stage]) || overview[stage] < 0)) {
    throw Error("The vocabulary overview shape needs verification.");
  }
  const stage = stages.findLast(s => overview[s] > 0);
  if (!stage) return {stageCounts:Object.fromEntries(stages.map(s => [s,0])), sample:"No entries in the five checked stages."};
  const page = await read("srs_level_details?level=" + stage + "&reviewable_type=Vocab&page=1");
  const records = page?.reviews?.data;
  if (!Array.isArray(records) || page?.pagy?.page !== 1 || !Number.isInteger(page.pagy.pages)) throw Error("The vocabulary page shape needs verification.");
  const vocab = records.map(record => record?.attributes).filter(item => item?.reviewable_type === "Vocab" && item.reviewable_id);
  return {
    scope:"First page only", stage, stageCounts:Object.fromEntries(stages.map(s => [s,overview[s]])),
    pagesInStage:page.pagy.pages, pageRows:records.length, uniqueVocabularyIds:new Set(vocab.map(item => item.reviewable_id)).size,
    hasStudyTimestamp:vocab.some(item => Boolean(item.started_studying_at)),
    hasFutureReview:vocab.some(item => Date.parse(item.next_review) > Date.now()),
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const token = await localToken();
    const report = await checkAccess(token, fetch, {settingsToken: !process.argv.includes("--bearer")});
    console.log(JSON.stringify(report,null,2));
  } catch (error) {
    console.error(error.message); process.exitCode = 1;
  }
}
