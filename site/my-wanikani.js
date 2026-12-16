// "Your WaniKani map": a visitor's own WaniKani vocabulary, read in the browser with their
// personal access token. As with Bunpro, the token stays in memory unless the visitor opts in
// to Remember on the custom domain, and only the tokenless snapshot is saved.
import {t} from "./i18n.js";
import {paced} from "./bunpro-fetch.js";
import {normalize, snapshotChanges} from "./bunpro-catalog.js";
import {readLearnerSnapshot, placeByHeadword} from "./learner-snapshot.js";
import {fetchWaniKani, wanikaniReader} from "./wanikani-fetch.js";
import {loadCatalog, loadSaved, saveSaved, deleteSaved, rememberAllowed, summary, explain} from "./my-bunpro.js";

const keyStorage = "kotoba-islands/wanikani-key";
const saved = "wanikani";
export const loadWaniKani = () => loadSaved(saved);
export async function wanikaniMap(snapshot, atlas) {
  const catalog = await loadCatalog(atlas);
  return normalize(placeByHeadword(readLearnerSnapshot(snapshot, "wanikani"), catalog), catalog);
}
const progressText = info => t(info?.step === "subjects" ? "myWaniKani.progress.subjects" : "myWaniKani.progress.assignments",
  {page:info?.page ?? 1, pages:info?.pages ?? 1});

export function bindMyWaniKani({$, atlas, onMap, onRemove}) {
  const form = $("wanikani-form"), field = $("wanikani-key"), progress = $("wanikani-progress");
  const remember = $("wanikani-remember"), build = $("wanikani-build"), cancel = $("wanikani-cancel");
  let controller = null;
  $("wanikani-remember-row").hidden = !rememberAllowed();
  const rememberedKey = () => { try { return rememberAllowed() ? localStorage.getItem(keyStorage) : null; } catch { return null; } };
  function forgetKey() { try { localStorage.removeItem(keyStorage); } catch { /* Nothing stored. */ } }
  if (!rememberAllowed()) forgetKey();
  function actions(hasMap) {
    $("wanikani-actions").hidden = !hasMap;
    $("wanikani-forget").hidden = !rememberedKey();
    remember.checked = Boolean(rememberedKey());
  }

  form.onsubmit = async event => {
    event.preventDefault();
    const key = field.value.trim() || rememberedKey();
    if (!key) { progress.textContent = t("myWaniKani.needKey"); field.focus(); return; }
    field.value = "";
    if (rememberAllowed() && remember.checked) localStorage.setItem(keyStorage, key); else forgetKey();
    controller = new AbortController();
    const {signal} = controller;
    build.disabled = true; cancel.hidden = false;
    try {
      const read = paced(wanikaniReader(key, fetch, {signal}), {signal,
        onWait: ms => { progress.textContent = t("myWaniKani.slowDown", {seconds:Math.round(ms / 1000)}); }});
      const snapshot = readLearnerSnapshot(await fetchWaniKani(read, {signal, onProgress:(text, info) => { progress.textContent = progressText(info); }}), "wanikani");
      if (!snapshot.words.length) throw Object.assign(Error(), {i18n:["myWaniKani.error.empty", {}]});
      const map = await wanikaniMap(snapshot, atlas());
      if (!map.words.length) throw Object.assign(Error(), {i18n:["myBunpro.error.noneplaced", {}]});
      const before = await loadWaniKani();
      await saveSaved(saved, snapshot);
      const changes = before ? snapshotChanges(before, snapshot) : null;
      progress.textContent = changes ? t("myBunpro.changes", {summary:summary(map), ...changes}) : summary(map);
      actions(true);
      onMap(map);
    } catch (error) {
      progress.textContent = signal.aborted ? t("myBunpro.cancelled") : t("myBunpro.failed", {reason:explain(error)});
    } finally {
      controller = null; build.disabled = false; cancel.hidden = true;
    }
  };
  cancel.onclick = () => controller?.abort(Error("Cancelled."));
  $("wanikani-refresh").onclick = () => {
    if (rememberedKey()) { form.requestSubmit(); return; }
    progress.textContent = t("myWaniKani.refreshKey");
    field.focus();
  };
  $("wanikani-forget").onclick = () => { forgetKey(); actions(true); progress.textContent = t("myBunpro.forgotten"); };
  $("wanikani-remove").onclick = async () => {
    await deleteSaved(saved);
    forgetKey(); actions(false);
    progress.textContent = t("myWaniKani.removed");
    onRemove();
  };
  return {ready(hasMap, text = "") { actions(hasMap); progress.textContent = text; }};
}
