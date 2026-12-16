// Reads a learner's Bunpro vocabulary. Runs unchanged in Node (scripts/) and in the browser.
// The key is only ever placed in the Authorization header of requests to `base`.
export const bunproBase = "https://api.bunpro.jp/api/frontend/user_stats/";
export const stages = ["beginner","adept","seasoned","expert","master"];
export const pacing = 1100;
// Errors keep an English message for the scripts, and carry a message key for the site.
export const failure = (message, key, params = {}) => Object.assign(Error(message), {i18n:[key, params]});

// Any service's HTTP 429. `paced()` waits out `retryAfter` (seconds or an HTTP date) and retries.
export class RateLimit extends Error {
  constructor(message, retryAfter, i18n) {
    super(message);
    this.retryAfter = retryAfter;
    this.i18n = i18n;
  }
}
export class BunproRateLimit extends RateLimit {
  constructor(retryAfter) {
    super("Bunpro rate-limited the check. Retry after the indicated waiting period: " + (retryAfter || "unspecified"),
      retryAfter, ["myBunpro.error.rateLimited", {}]);
  }
}

export function reader(token, request = fetch, {settingsToken = true, base = bunproBase, signal} = {}) {
  const authorization = settingsToken ? `Token token="${token}"` : `Bearer ${token}`;
  return async function read(path) {
    const url = new URL(path, base);
    if (settingsToken) url.searchParams.set("dangerously_authenticate_using_api_token", "true");
    const timeout = AbortSignal.timeout(15000);
    const response = await request(url, {
      method:"GET", redirect:"error", credentials:"omit", referrerPolicy:"no-referrer",
      signal:signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers:{Accept:"application/json", Authorization:authorization},
    });
    if (!response.ok) {
      if (response.status === 429) throw new BunproRateLimit(response.headers.get("retry-after"));
      throw failure("Bunpro returned HTTP " + response.status + ". Check the access method and permissions.", "myBunpro.error.http", {status:String(response.status)});
    }
    try { return await response.json(); }
    catch { throw failure("Bunpro returned an unreadable response.", "myBunpro.error.unreadable"); }
  };
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(() => {signal?.removeEventListener("abort", stop); resolve();}, ms);
    function stop() {clearTimeout(timer); reject(signal.reason);}
    signal?.addEventListener("abort", stop, {once:true});
  });
}
export function retryDelay(value, now = Date.now()) {
  if (!value) return 30000;
  const seconds = Number(value);
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - now;
  return Math.min(120000, Math.max(1000, Number.isFinite(ms) ? ms : 30000));
}
// Waits between requests and pauses on HTTP 429 (a RateLimit) with Retry-After, up to `retries` times per request.
export function paced(read, {delay = pacing, signal, retries = 3, onWait, wait = sleep} = {}) {
  return async function pacedRead(path) {
    for (let attempt = 0; ; attempt++) {
      await wait(delay, signal);
      try { return await read(path); }
      catch (error) {
        if (!(error instanceof RateLimit) || attempt >= retries) throw error;
        const ms = retryDelay(error.retryAfter);
        onWait?.(ms);
        await wait(ms, signal);
      }
    }
  };
}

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
const stageName = stage => stage[0].toUpperCase() + stage.slice(1);
export async function fetchVocabulary(read, {onProgress, signal} = {}) {
  const check = () => { if (signal?.aborted) throw signal.reason ?? Error("Cancelled."); };
  onProgress?.("Reading the stage overview", {step:"overview"});
  const counts = (await read("srs_level_overview"))?.vocab;
  const words = new Map();
  for (const stage of stages) {
    const count = counts?.[stage];
    if (!Number.isSafeInteger(count) || count < 0) throw Error("Invalid Bunpro stage count.");
    let collected = 0, pages = count ? 1 : 0;
    for (let page = 1; page <= pages; page++) {
      check();
      onProgress?.("Reading " + stageName(stage) + " · page " + page + " of " + pages, {step:"page", stage, page, pages});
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
  check();
  onProgress?.("Checking that nothing changed during the read", {step:"verify"});
  const finalCounts = (await read("srs_level_overview"))?.vocab;
  if (stages.some(s=>counts[s]!==finalCounts?.[s])) throw Error("The vocabulary overview changed during the import. Retry the snapshot.");
  return {version:1,stageCounts:Object.fromEntries(stages.map(s=>[s,counts[s]])),words:[...words.values()].sort((a,b)=>Number(a.source_item_id)-Number(b.source_item_id))};
}
