import {levels, reference} from "./reference.js";

export const fields = ["word","reading","en","zh_Hant","jlpt","status","studied_on","kind"];
const text = value => String(value ?? "").trim();
export const fold = value => text(value).normalize("NFKC").toLowerCase()
  .replace(/[ァ-ヶ]/g, letter => String.fromCharCode(letter.charCodeAt(0) - 96));
export const key = word => JSON.stringify([fold(word.word), fold(word.reading), fold(word.en)]);
export const placed = word => Number.isFinite(word.x) && Number.isFinite(word.y);
export const searchable = (word, query) => [word.word, word.reading, word.en, word.zh_Hant].some(value => fold(value).includes(fold(query)));
export const datesFor = rows => ["", ...new Set(rows.filter(w => w.status === "studied" && placed(w)).map(w => w.studied_on).filter(Boolean).sort())];
export const atDate = (rows, date) => rows.filter(w => w.status === "studied" && placed(w) && (!w.studied_on || w.studied_on <= date));

export function parseTable(input) {
  const source = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const delimiter = source.split("\n", 1)[0].includes("\t") ? "\t" : ",";
  const rows = [];
  let values = [], value = "", quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"') {
      if (quoted && source[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (quoted) value += char;
    else if (char === delimiter) { values.push(value); value = ""; }
    else if (char === "\n") {
      values.push(value);
      if (values.some(v => v.trim())) rows.push(values);
      values = []; value = "";
    } else value += char;
  }
  if (quoted) throw Error("A quoted field is missing its closing quotation mark.");
  values.push(value);
  if (values.some(v => v.trim())) rows.push(values);
  if (!rows.length) return [];
  const names = rows[0].map(v => v.trim());
  if (!names.includes("word")) {
    if (rows.some(row => row.length !== 1)) throw Error("Include a word column in the first row.");
    return rows.map(([word]) => ({word}));
  }
  if (new Set(names).size !== names.length) throw Error("Each column needs a different name.");
  return rows.slice(1).map((row, i) => {
    if (row.length > names.length) throw Error("Too many columns in record " + (i + 2) + ".");
    return Object.fromEntries(names.map((name, j) => [name, text(row[j])]));
  });
}

function validDate(value) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(value + "T12:00:00Z");
  return Number.isFinite(+date) && date.toISOString().slice(0,10) === value;
}

export function prepare(input) {
  const raw = Object.fromEntries(fields.map(name => [name, text(input[name])]));
  const type = fold(raw.kind || input.reviewable_type || input.type || "vocabulary");
  const grammar = ["grammar","grammarpoint","grammar_point","particle","auxiliary","sentence"].includes(type)
    || /[〜～~。！？]/.test(raw.word) || ["は","を","が","ている","わけではない","にしても"].includes(raw.word);
  if (grammar) return {state:"excluded", reason:"Grammar or sentence"};
  if (!raw.word) return {state:"excluded", reason:"Missing word"};
  const candidates = reference.filter(w => [w.word, w.reading].some(form => fold(form) === fold(raw.word))
    && (!raw.reading || fold(w.reading) === fold(raw.reading))
    && (!raw.en || fold(w.en) === fold(raw.en)));
  const match = candidates.length === 1 ? candidates[0] : null;
  const word = {
    ...raw, word: match?.word || raw.word, reading: raw.reading || match?.reading || "",
    en: raw.en || match?.en || "", zh_Hant: raw.zh_Hant || match?.zh_Hant || "",
    status: fold(raw.status || "saved"), jlpt: levels.includes(raw.jlpt) ? raw.jlpt : (raw.jlpt ? "Unranked" : match?.jlpt ?? "Unranked"),
    raw_level: raw.jlpt, kind:type,
  };
  if (match) { word.x = match.x; word.y = match.y; }
  const issues = [];
  if (!["vocabulary","vocab","word","lexical"].includes(type)) issues.push("Confirm vocabulary type");
  if (!["saved","studied"].includes(word.status)) issues.push("Choose study status");
  if (word.studied_on && !validDate(word.studied_on)) issues.push("Check study date");
  if (candidates.length > 1) issues.push("Choose a meaning");
  if (!word.reading || !word.en || !word.zh_Hant) issues.push("Complete reading and both meanings");
  if (!match) issues.push("Awaiting reference placement");
  if (issues.length) {
    word.intended_status = word.status;
    word.status = "review";
    word.reason = issues.join(" · ");
  }
  return {state: issues.length ? "review" : "ready", word, reason:word.reason};
}

export function preview(inputs, existing) {
  const merged = new Map(existing.map(word => [key(word), word]));
  const outcomes = inputs.map(input => {
    const result = prepare(input);
    if (!result.word) return result;
    const id = key(result.word);
    const prior = merged.get(id);
    if (prior) {
      // An import can promote a saved word or supply an earlier credible date.
      const next = {...prior};
      if (result.state === "ready" && prior.status === "saved" && result.word.status === "studied") next.status = "studied";
      if (next.status === "studied" && result.word.status === "studied" && result.word.studied_on &&
        (!next.studied_on || result.word.studied_on < next.studied_on)) next.studied_on = result.word.studied_on;
      if (JSON.stringify(next) === JSON.stringify(prior)) return {...result, state:"duplicate"};
      merged.set(id, next);
      return {...result, state:"updated", word:next};
    }
    merged.set(id, result.word);
    return result;
  });
  return {outcomes, words:[...merged.values()]};
}

export function toCsv(words) {
  const encode = value => '"' + text(value).replaceAll('"', '""') + '"';
  return [fields.join(","), ...words.map(word => fields.map(name => {
    if (name === "status") return encode(word.intended_status || word.status);
    if (name === "jlpt") return encode(word.raw_level || word.jlpt);
    return encode(word[name] ?? (name === "kind" ? "vocabulary" : ""));
  }).join(","))].join("\r\n");
}

// Revert a batch only where its result is still the current record.
export function undoBatch(current, before, after) {
  const currentById = new Map(current.map(w => [key(w),w]));
  const beforeById = new Map(before.map(w => [key(w),w]));
  const afterById = new Map(after.map(w => [key(w),w]));
  for (const id of new Set([...beforeById.keys(), ...afterById.keys()])) {
    const old = beforeById.get(id), result = afterById.get(id);
    if (JSON.stringify(old) === JSON.stringify(result) ||
        JSON.stringify(currentById.get(id)) !== JSON.stringify(result)) continue;
    if (old) currentById.set(id,old);
    else currentById.delete(id);
  }
  return [...currentById.values()];
}
