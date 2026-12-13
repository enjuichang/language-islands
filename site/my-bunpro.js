// "Your Bunpro map": a visitor's own vocabulary from a Bunpro key or an export file.
// The key stays in memory unless the visitor opts in to Remember on the custom domain.
// Only the keyless snapshot is saved, in IndexedDB.
import {bunproBase, fetchVocabulary, paced, reader} from "./bunpro-fetch.js";
import {readSnapshot, catalogFromAtlas, catalogFromCompact, normalize, snapshotChanges} from "./bunpro-catalog.js";

// Bunpro does not send CORS headers to this site (checked 2026-12-13), so a key works only
// through the localhost relay in `npm run dev`. Flip this if Bunpro allows the origin.
export const bunproAllowsBrowsers = false;
const customDomain = "language-islands.ericenjuicha.ng";
const keyStorage = "kotoba-islands/bunpro-key";
const local = () => ["127.0.0.1", "localhost"].includes(location.hostname);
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
export const loadSnapshot = () => store("readonly", s => s.get("snapshot")).catch(() => undefined);
const saveSnapshot = snapshot => store("readwrite", s => s.put(snapshot, "snapshot"));
const deleteSnapshot = () => store("readwrite", s => s.delete("snapshot"));

let catalog = null;
// The whole-vocabulary layout when published, otherwise Eric's atlas as a partial catalog.
export async function loadCatalog(atlas) {
  if (catalog) return catalog;
  try {
    const [layout, neighbors] = await Promise.all(["./bunpro-catalog.json", "./bunpro-catalog-neighbors.json"].map(async url => {
      const response = await fetch(url);
      if (!response.ok) throw Error();
      return response.json();
    }));
    catalog = catalogFromCompact(layout, neighbors);
  } catch {
    if (!atlas) {
      const response = await fetch("./bunpro-atlas.json");
      if (!response.ok) throw Error("The map layout could not be loaded.");
      atlas = await response.json();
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
  return (placed + waiting).toLocaleString() + " words · " + placed.toLocaleString() + " placed · " +
    waiting.toLocaleString() + " awaiting placement";
};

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
    if (!map.words.length) throw Error("None of these words have a map position yet, so the last map was kept.");
    await saveSnapshot(snapshot);
    const changes = before ? snapshotChanges(before, snapshot) : null;
    progress.textContent = summary(map) + (changes ? " · " + changes.added + " new, " + changes.changed + " changed, " + changes.removed + " removed" : "");
    actions(true);
    onMap(map, origin);
  }

  form.onsubmit = async event => {
    event.preventDefault();
    const key = field.value.trim() || rememberedKey();
    if (!key) { progress.textContent = "Paste your Bunpro API key first."; field.focus(); return; }
    field.value = "";
    if (rememberAllowed() && remember.checked) localStorage.setItem(keyStorage, key); else forgetKey();
    controller = new AbortController();
    build.disabled = true; cancel.hidden = false;
    try {
      const read = paced(reader(key, fetch, {base, signal: controller.signal}), {signal: controller.signal,
        onWait: ms => { progress.textContent = "Bunpro asked us to slow down. Resuming in " + Math.round(ms / 1000) + " s."; }});
      const source = await fetchVocabulary(read, {signal: controller.signal, onProgress: text => { progress.textContent = text + "…"; }});
      await accept(source, "key");
    } catch (error) {
      progress.textContent = controller.signal.aborted ? "Cancelled. Your last map is unchanged." :
        error.message + " Your last map is unchanged.";
    } finally {
      controller = null; build.disabled = false; cancel.hidden = true;
    }
  };
  cancel.onclick = () => controller?.abort(Error("Cancelled."));

  async function readFile(file) {
    if (!file) return;
    progress.textContent = "Reading " + file.name + "…";
    try { await accept(JSON.parse(await file.text()), "file"); }
    catch (error) { progress.textContent = (error instanceof SyntaxError ? "That file is not JSON." : error.message) + " Your last map is unchanged."; }
  }
  $("bunpro-file").onchange = () => { readFile($("bunpro-file").files[0]); $("bunpro-file").value = ""; };
  const zone = $("bunpro-drop");
  zone.ondragover = event => { event.preventDefault(); zone.classList.add("dragging"); };
  zone.ondragleave = () => zone.classList.remove("dragging");
  zone.ondrop = event => { event.preventDefault(); zone.classList.remove("dragging"); readFile(event.dataTransfer.files[0]); };

  $("bunpro-refresh").onclick = () => {
    if (base && rememberedKey()) { form.requestSubmit(); return; }
    progress.textContent = base ? "Paste your key again to refresh." : "Run the exporter again and drop the new file to refresh.";
    (base ? field : $("bunpro-file")).focus();
  };
  $("bunpro-forget").onclick = () => { forgetKey(); actions(true); progress.textContent = "Key forgotten on this device. Your map is still saved."; };
  $("bunpro-remove").onclick = async () => {
    await deleteSnapshot();
    forgetKey(); actions(false);
    progress.textContent = "Your Bunpro map was removed from this device.";
    onRemove();
  };
  return {ready(saved, text = "") { actions(saved); progress.textContent = text; }};
}
