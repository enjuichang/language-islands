// "Your Bunpro map": a visitor's own vocabulary from a Bunpro key or an export file.
// The key stays in memory unless the visitor opts in to Remember on the custom domain.
// Only the keyless snapshot is saved, in IndexedDB.
import {bunproBase, fetchVocabulary, paced, reader} from "./bunpro-fetch.js";
import {t} from "./i18n.js";
import {readAtlas} from "./atlas-format.js";
import {emptyLog, readLog, recordStages, today} from "./stage-log.js";
import {readSnapshot, catalogFromAtlas, catalogFromCompact, normalize, snapshotChanges} from "./bunpro-catalog.js";

// Bunpro does not send CORS headers to this site (checked 2026-12-13), so a key works only
// through the localhost relay in `npm run dev`. Flip this if Bunpro allows the origin.
export const bunproAllowsBrowsers = false;
const customDomain = "language-islands.ericenjuicha.ng";
const keyStorage = "kotoba-islands/bunpro-key";
// Language folders such as /ja/ set data-root so shared files resolve from the site root.
const fromRoot = name => new URL(name, new URL(document.documentElement.dataset.root || "./", location.href));
export const local = () => ["127.0.0.1", "localhost"].includes(location.hostname);
export const keyBase = () => local() ? new URL("/bunpro/", location.origin).href : bunproAllowsBrowsers ? bunproBase : null;
// A github.io origin is shared by every Pages site of the account, so never store a key there.
export const rememberAllowed = () => location.hostname === customDomain;

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("kotoba-islands", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("bunpro");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function store(mode, action) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const request = action(db.transaction("bunpro", mode).objectStore("bunpro"));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}
// One store holds every service's snapshot: "snapshot" is Bunpro's, and other services use their name.
export const loadSaved = name => store("readonly", s => s.get(name)).catch(() => undefined);
export const saveSaved = (name, snapshot) => store("readwrite", s => s.put(snapshot, name));
export const deleteSaved = name => store("readwrite", s => s.delete(name));
export const loadSnapshot = () => loadSaved("snapshot");
const saveSnapshot = snapshot => saveSaved("snapshot", snapshot);
const deleteSnapshot = () => deleteSaved("snapshot");
// Each import's stages are logged beside the snapshot, so History can later show real stage change.
// Reading for display tolerates errors; reading before a write does not, so a failed read
// never replaces the stored history with a single import.
const readStageLog = () => store("readonly", s => s.get("stage-log")).then(readLog);
export const loadStageLog = () => readStageLog().catch(() => emptyLog());
async function logStages(snapshot) {
  const observed = /^\d{4}-\d{2}-\d{2}/.test(snapshot.saved_at) ? snapshot.saved_at.slice(0, 10) : today();
  const log = recordStages(await readStageLog(), snapshot.words, observed);
  await store("readwrite", s => s.put(log, "stage-log"));
}

let catalog = null;
// The whole-vocabulary layout when published, otherwise Eric's atlas as a partial catalog.
export async function loadCatalog(atlas) {
  if (catalog) return catalog;
  try {
    const [layout, neighbors] = await Promise.all(["bunpro-catalog.json", "bunpro-catalog-neighbors.json"].map(async url => {
      const response = await fetch(fromRoot(url));
      if (!response.ok) throw Error();
      return response.json();
    }));
    catalog = catalogFromCompact(layout, neighbors);
  } catch {
    if (!atlas) {
      const response = await fetch(fromRoot("bunpro-atlas.json"));
      if (!response.ok) throw Object.assign(Error(), {i18n:["myBunpro.error.layout", {}]});
      atlas = readAtlas(await response.json());
      if (!atlas) throw Object.assign(Error(), {i18n:["myBunpro.error.layout", {}]});
    }
    catalog = catalogFromAtlas(atlas);
  }
  return catalog;
}
export async function mapFrom(snapshot, atlas) {
  return normalize(snapshot, await loadCatalog(atlas));
}
export const summary = map => {
  const placed = map.words.length, waiting = map.awaiting.length;
  return t("myBunpro.summary", {n:placed + waiting, placed, waiting});
};
// A thrown error's message in the page language. Errors without a key keep their English text.
export const explain = error => error instanceof SyntaxError ? t("myBunpro.error.notJson") :
  error?.i18n ? t(...error.i18n) : error?.message || t("myBunpro.error.generic");
const stageKeys = {beginner:"stage.beginner", adept:"stage.adept", seasoned:"stage.seasoned", expert:"stage.expert", master:"stage.master"};
function progressText(info) {
  if (info?.step === "page") return t("myBunpro.progress.page", {stage:t(stageKeys[info.stage]), page:info.page, pages:info.pages});
  if (info?.step === "verify") return t("myBunpro.progress.verify");
  return t("myBunpro.progress.overview");
}

export function bindMyBunpro({$, atlas, onMap, onRemove}) {
  const form = $("bunpro-key-form"), field = $("bunpro-key"), progress = $("bunpro-progress");
  const remember = $("bunpro-remember"), build = $("bunpro-build"), cancel = $("bunpro-cancel");
  const base = keyBase();
  let controller = null;
  form.hidden = !base;
  $("bunpro-exporter").hidden = Boolean(base);
  $("bunpro-remember-row").hidden = !rememberAllowed();
  const rememberedKey = () => { try { return rememberAllowed() ? localStorage.getItem(keyStorage) : null; } catch { return null; } };
  function forgetKey() { try { localStorage.removeItem(keyStorage); } catch { /* Nothing stored. */ } }
  if (!rememberAllowed()) forgetKey();
  function actions(saved) {
    $("bunpro-actions").hidden = !saved;
    $("bunpro-forget").hidden = !rememberedKey();
    remember.checked = Boolean(rememberedKey());
  }

  async function accept(source, origin) {
    const snapshot = readSnapshot(source);
    const before = await loadSnapshot();
    const map = await mapFrom(snapshot, atlas());
    if (!map.words.length) throw Object.assign(Error(), {i18n:["myBunpro.error.noneplaced", {}]});
    await saveSnapshot(snapshot);
    // The log is a bonus: an import still succeeds when it can't be written.
    await logStages(snapshot).catch(() => {});
    const changes = before ? snapshotChanges(before, snapshot) : null;
    progress.textContent = changes ? t("myBunpro.changes", {summary:summary(map), added:changes.added, changed:changes.changed, removed:changes.removed}) : summary(map);
    actions(true);
    onMap(map, origin);
  }

  form.onsubmit = async event => {
    event.preventDefault();
    const key = field.value.trim() || rememberedKey();
    if (!key) { progress.textContent = t("myBunpro.needKey"); field.focus(); return; }
    field.value = "";
    if (rememberAllowed() && remember.checked) localStorage.setItem(keyStorage, key); else forgetKey();
    controller = new AbortController();
    build.disabled = true; cancel.hidden = false;
    try {
      const read = paced(reader(key, fetch, {base, signal: controller.signal}), {signal: controller.signal,
        onWait: ms => { progress.textContent = t("myBunpro.slowDown", {seconds:Math.round(ms / 1000)}); }});
      const source = await fetchVocabulary(read, {signal: controller.signal, onProgress: (text, info) => { progress.textContent = progressText(info); }});
      await accept(source, "key");
    } catch (error) {
      progress.textContent = controller.signal.aborted ? t("myBunpro.cancelled") : t("myBunpro.failed", {reason:explain(error)});
    } finally {
      controller = null; build.disabled = false; cancel.hidden = true;
    }
  };
  cancel.onclick = () => controller?.abort(Error("Cancelled."));

  async function readFile(file) {
    if (!file) return;
    progress.textContent = t("myBunpro.reading", {name:file.name});
    try { await accept(JSON.parse(await file.text()), "file"); }
    catch (error) { progress.textContent = t("myBunpro.failed", {reason:explain(error)}); }
  }
  $("bunpro-file").onchange = () => { readFile($("bunpro-file").files[0]); $("bunpro-file").value = ""; };
  const zone = $("bunpro-drop");
  zone.ondragover = event => { event.preventDefault(); zone.classList.add("dragging"); };
  zone.ondragleave = () => zone.classList.remove("dragging");
  zone.ondrop = event => { event.preventDefault(); zone.classList.remove("dragging"); readFile(event.dataTransfer.files[0]); };

  $("bunpro-refresh").onclick = () => {
    if (base && rememberedKey()) { form.requestSubmit(); return; }
    progress.textContent = base ? t("myBunpro.refreshKey") : t("myBunpro.refreshFile");
    (base ? field : $("bunpro-file")).focus();
  };
  $("bunpro-forget").onclick = () => { forgetKey(); actions(true); progress.textContent = t("myBunpro.forgotten"); };
  $("bunpro-remove").onclick = async () => {
    await deleteSnapshot();
    await store("readwrite", s => s.delete("stage-log")).catch(() => {});
    forgetKey(); actions(false);
    progress.textContent = t("myBunpro.removed");
    onRemove();
  };
  return {ready(saved, text = "") { actions(saved); progress.textContent = text; }};
}
