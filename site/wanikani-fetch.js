// Reads a learner's WaniKani vocabulary through the official API v2, which allows browsers
// to call it directly (CORS is on). The token is only ever placed in the Authorization
// header of requests to api.wanikani.com, and pagination links are followed only there.
import {RateLimit, failure, stages} from "./bunpro-fetch.js";
import {learnerFormat} from "./learner-snapshot.js";

export const wanikaniBase = "https://api.wanikani.com/v2/";
const revision = "20170710";

export class WaniKaniRateLimit extends RateLimit {
  constructor(retryAfter) {
    super("WaniKani rate-limited the read. Retry after " + (retryAfter || "a minute") + ".", retryAfter, ["myWaniKani.error.rateLimited", {}]);
  }
}

// WaniKani reports when its one-minute window resets, as epoch seconds.
export function resetDelay(reset, now = Date.now()) {
  const at = Number(reset);
  return Number.isFinite(at) && at > 0 ? String(Math.max(1, Math.ceil(at - now / 1000))) : null;
}

export function wanikaniReader(token, request = fetch, {base = wanikaniBase, signal} = {}) {
  const origin = new URL(base).origin;
  return async function read(path) {
    const url = new URL(path, base);
    // next_url comes from the response. Never send the token anywhere else.
    if (url.origin !== origin) throw failure("WaniKani pointed to another site, so the read stopped.", "myWaniKani.error.unreadable");
    const timeout = AbortSignal.timeout(20000);
    let response;
    try {
      response = await request(url, {
        method:"GET", redirect:"error", credentials:"omit", referrerPolicy:"no-referrer",
        signal:signal ? AbortSignal.any([signal, timeout]) : timeout,
        headers:{Accept:"application/json", Authorization:"Bearer " + token, "Wanikani-Revision":revision},
      });
    } catch (error) {
      if (signal?.aborted || error?.name === "TimeoutError" || error?.name === "AbortError") throw error;
      throw failure("WaniKani could not be reached from this browser.", "myWaniKani.error.network");
    }
    if (!response.ok) {
      if (response.status === 429) {
        throw new WaniKaniRateLimit(response.headers.get("retry-after") || resetDelay(response.headers.get("ratelimit-reset")));
      }
      if (response.status === 401) throw failure("WaniKani did not accept the token.", "myWaniKani.error.token");
      throw failure("WaniKani returned HTTP " + response.status + ".", "myWaniKani.error.http", {status:String(response.status)});
    }
    try { return await response.json(); }
    catch { throw failure("WaniKani returned an unreadable response.", "myWaniKani.error.unreadable"); }
  };
}

// Apprentice 1–4, Guru 5–6, Master 7, Enlightened 8, Burned 9, on the five stages the map colors.
export function wanikaniStage(srs) {
  if (!Number.isInteger(srs) || srs < 1 || srs > 9) return null;
  return srs <= 4 ? stages[0] : srs <= 6 ? stages[1] : stages[srs - 5];
}

// A date in the visitor's own time zone, since that is the day they remember studying.
export function localDay(timestamp, timeZone) {
  const time = Date.parse(timestamp ?? "");
  if (!Number.isFinite(time)) return "";
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {timeZone, year:"numeric", month:"2-digit", day:"2-digit"})
    .formatToParts(time).map(p => [p.type, p.value]));
  return [parts.year, parts.month, parts.day].join("-");
}

const clean = value => typeof value === "string" ? value.trim() : "";
export function wanikaniRow(subject, assignment, timeZone) {
  // A subject can be missing if WaniKani changed it between the two reads. Skip that one word.
  if (!subject) return null;
  const data = subject.data ?? {};
  const word = clean(data.characters);
  const meanings = (data.meanings ?? []).filter(m => m?.accepted_answer !== false)
    .sort((a, b) => Number(Boolean(b.primary)) - Number(Boolean(a.primary))).map(m => clean(m.meaning)).filter(Boolean);
  const reading = subject.object === "kana_vocabulary" ? word :
    clean((data.readings ?? []).find(r => r?.primary)?.reading ?? data.readings?.[0]?.reading);
  const stage = wanikaniStage(assignment?.data?.srs_stage);
  if (!word || !meanings.length || !stage) return null;
  return {source_item_id:"wk:" + subject.id, word, reading, en:meanings.slice(0, 3).join(", "), srs_stage:stage,
    studied_on:localDay(assignment.data.started_at, timeZone)};
}

// Follows a collection's pages. `step` names the progress line for the site.
async function collect(read, path, step, {onProgress, signal}) {
  const items = [];
  let next = path, page = 0, pages = 1;
  while (next) {
    if (signal?.aborted) throw signal.reason ?? Error("Cancelled.");
    page++;
    onProgress?.("Reading WaniKani " + step + " · page " + page + " of " + Math.max(page, pages), {step, page, pages:Math.max(page, pages)});
    const result = await read(next);
    if (result?.object !== "collection" || !Array.isArray(result.data)) throw failure("WaniKani returned an unexpected page.", "myWaniKani.error.unreadable");
    items.push(...result.data);
    const perPage = Number(result.pages?.per_page);
    if (Number.isSafeInteger(result.total_count) && perPage > 0) pages = Math.max(1, Math.ceil(result.total_count / perPage));
    next = result.pages?.next_url || null;
  }
  return items;
}

const vocabularyTypes = "vocabulary,kana_vocabulary";
export async function fetchWaniKani(read, {onProgress, signal, timeZone} = {}) {
  const assignments = await collect(read, "assignments?subject_types=" + vocabularyTypes + "&started=true", "assignments", {onProgress, signal});
  const subjects = await collect(read, "subjects?types=" + vocabularyTypes, "subjects", {onProgress, signal});
  const byId = new Map(subjects.map(s => [s.id, s]));
  const words = [];
  for (const assignment of assignments) {
    const row = wanikaniRow(byId.get(assignment?.data?.subject_id), assignment, timeZone);
    if (row) words.push(row);
  }
  return {format:learnerFormat, version:1, source:"wanikani", exported_at:new Date().toISOString(), words};
}
