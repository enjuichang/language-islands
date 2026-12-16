// "Your Anki map": a visitor's Anki words, read live from Anki desktop through AnkiConnect
// on 127.0.0.1, or from a Notes in Plain Text export dropped on the page. The visitor picks the
// deck and which fields hold the word, reading and meaning. Only the resulting snapshot is
// saved; the deck and field choice are kept as a preference for Refresh.
import {t} from "./i18n.js";
import {normalize, snapshotChanges} from "./bunpro-catalog.js";
import {readLearnerSnapshot, placeByHeadword} from "./learner-snapshot.js";
import {ankiConnect, connectAnki, deckFields, readAnkiDeck, parseAnkiText, textToWords, snapshotOf, guessFields, wordFrom} from "./anki-read.js";
import {loadCatalog, loadSaved, saveSaved, deleteSaved, summary, explain} from "./my-bunpro.js";

const saved = "anki", preferences = "kotoba-islands/anki-settings";
export const loadAnki = () => loadSaved(saved);
export async function ankiMap(snapshot, atlas) {
  const catalog = await loadCatalog(atlas);
  return normalize(placeByHeadword(readLearnerSnapshot(snapshot, "anki"), catalog), catalog);
}
const readPreferences = () => { try { return JSON.parse(localStorage.getItem(preferences)) ?? {}; } catch { return {}; } };
const writePreferences = value => { try { localStorage.setItem(preferences, JSON.stringify(value)); } catch { /* Refresh asks again. */ } };

export function bindMyAnki({$, atlas, onMap, onRemove}) {
  const form = $("anki-form"), progress = $("anki-progress"), deck = $("anki-deck");
  const roles = {word:$("anki-word"), reading:$("anki-reading"), meaning:$("anki-meaning")};
  // The source being mapped: AnkiConnect with its sample cards, or a parsed export.
  let source = null, controller = null, invoke = null, deckRequest = 0;
  const mapping = () => Object.fromEntries(Object.entries(roles).map(([role, select]) => [role, select.value]));
  const say = text => { progress.textContent = text; };
  function actions(hasMap) { $("anki-actions").hidden = !hasMap; }

  function fillFields(options, chosen) {
    for (const [role, select] of Object.entries(roles)) {
      select.replaceChildren(...(role === "word" ? [] : [new Option(t("myAnki.none"), "")]),
        ...options.map(({value, label}) => new Option(label, value)));
      select.value = options.some(o => o.value === chosen[role]) ? chosen[role] : role === "word" ? options[0]?.value ?? "" : "";
    }
    preview();
  }
  function preview() {
    const rows = source?.kind === "live" ? source.sample : source?.parsed.rows.map(row => Object.fromEntries(row.map((v, i) => [String(i), v]))) ?? [];
    const example = rows.map(fields => wordFrom(fields, mapping())).find(w => w.word);
    $("anki-preview").textContent = example ? t("myAnki.preview", {word:[example.word, example.reading, example.en].filter(Boolean).join(" · ")}) : "";
  }
  for (const select of Object.values(roles)) select.onchange = preview;

  async function showDeck(name) {
    say(t("myAnki.readingDeck", {deck:name}));
    const request = ++deckRequest;
    const {count, names, sample} = await deckFields(invoke, name);
    // Another deck was chosen while this one was read.
    if (request !== deckRequest) return;
    source = {kind:"live", deck:name, sample, invoke};
    const prior = readPreferences();
    fillFields(names.map(n => ({value:n, label:n})), prior.deck === name && prior.mapping ? prior.mapping : guessFields(names));
    form.hidden = false;
    say(count ? t("myAnki.deckCount", {n:count}) : t("myAnki.deckEmpty"));
  }

  $("anki-connect").onclick = async () => {
    say(t("myAnki.connecting"));
    try {
      invoke = ankiConnect(fetch, {key:$("anki-key").value.trim()});
      const {requireApiKey} = await connectAnki(invoke);
      if (requireApiKey && !$("anki-key").value.trim()) {
        $("anki-key-row").hidden = false; $("anki-key").focus();
        say(t("myAnki.needKey")); return;
      }
      const decks = ((await invoke("deckNames")) ?? []).sort((a, b) => a.localeCompare(b));
      if (!decks.length) { say(t("myAnki.noDecks")); return; }
      const prior = readPreferences().deck;
      deck.replaceChildren(...decks.map(name => new Option(name, name)));
      deck.value = decks.includes(prior) ? prior : decks[0];
      $("anki-deck-row").hidden = false;
      await showDeck(deck.value);
    } catch (error) { say(t("myAnki.failed", {reason:explain(error)})); }
  };
  deck.onchange = () => showDeck(deck.value).catch(error => say(t("myAnki.failed", {reason:explain(error)})));

  async function readFile(file) {
    if (!file) return;
    say(t("myBunpro.reading", {name:file.name}));
    try {
      const parsed = parseAnkiText(await file.text());
      source = {kind:"file", parsed};
      const usable = parsed.columns.filter(c => !c.role);
      const label = c => t("myAnki.column", {n:c.index + 1, sample:c.name || c.sample || "…"});
      const named = guessFields(usable.map(c => c.name));
      const byName = name => String(usable.find(c => c.name && c.name === name)?.index ?? "");
      fillFields(usable.map(c => ({value:String(c.index), label:label(c)})),
        usable.some(c => c.name) ? {word:byName(named.word), reading:byName(named.reading), meaning:byName(named.meaning)} :
          {word:String(usable[0]?.index ?? ""), reading:"", meaning:String(usable[1]?.index ?? "")});
      $("anki-deck-row").hidden = true; form.hidden = false;
      say(t("myAnki.fileRows", {n:parsed.rows.length}));
    } catch (error) { say(t("myAnki.failed", {reason:explain(error)})); }
  }
  $("anki-file").onchange = () => { readFile($("anki-file").files[0]); $("anki-file").value = ""; };
  const zone = $("anki-drop");
  zone.ondragover = event => { event.preventDefault(); zone.classList.add("dragging"); };
  zone.ondragleave = () => zone.classList.remove("dragging");
  zone.ondrop = event => { event.preventDefault(); zone.classList.remove("dragging"); readFile(event.dataTransfer.files[0]); };

  form.onsubmit = async event => {
    event.preventDefault();
    // The source is fixed for this build, even if the visitor picks another deck or file meanwhile.
    const from = source;
    if (!from || !roles.word.value) { say(t("myAnki.chooseWord")); return; }
    controller = new AbortController();
    const {signal} = controller;
    $("anki-build").disabled = true; $("anki-cancel").hidden = from.kind !== "live";
    try {
      const choice = mapping();
      const stats = {};
      const raw = from.kind === "live" ?
        await readAnkiDeck(from.invoke, {deck:from.deck, mapping:choice, signal, onProgress:info => say(t("myAnki.progress", {page:info.page, pages:info.pages}))}) :
        snapshotOf(textToWords(from.parsed, choice, stats));
      const skipped = raw.skipped ?? stats.skipped ?? 0;
      const snapshot = readLearnerSnapshot(raw, "anki");
      if (!snapshot.words.length) throw Object.assign(Error(), {i18n:["myAnki.error.noWords", {}]});
      const map = await ankiMap(snapshot, atlas());
      if (!map.words.length) throw Object.assign(Error(), {i18n:["myBunpro.error.noneplaced", {}]});
      const before = await loadAnki();
      await saveSaved(saved, snapshot);
      writePreferences(from.kind === "live" ? {from:"live", deck:from.deck, mapping:choice} : {from:"file"});
      const changes = before ? snapshotChanges(before, snapshot) : null;
      const result = changes ? t("myBunpro.changes", {summary:summary(map), ...changes}) : summary(map);
      say(skipped ? t("myAnki.skipped", {result, n:skipped}) : result);
      actions(true);
      onMap(map);
    } catch (error) {
      say(signal.aborted ? t("myBunpro.cancelled") : t("myBunpro.failed", {reason:explain(error)}));
    } finally {
      controller = null; $("anki-build").disabled = false; $("anki-cancel").hidden = true;
    }
  };
  $("anki-cancel").onclick = () => controller?.abort(Error("Cancelled."));
  $("anki-refresh").onclick = async () => {
    const prior = readPreferences();
    if (prior.from !== "live") { say(t("myAnki.refreshFile")); $("anki-file").focus(); return; }
    await $("anki-connect").onclick();
    if (source?.kind === "live" && source.deck === prior.deck) form.requestSubmit();
  };
  $("anki-remove").onclick = async () => {
    await deleteSaved(saved);
    try { localStorage.removeItem(preferences); } catch { /* Nothing stored. */ }
    actions(false); form.hidden = true; source = null;
    say(t("myAnki.removed"));
    onRemove();
  };
  return {ready(hasMap, text = "") { actions(hasMap); say(text); }};
}
