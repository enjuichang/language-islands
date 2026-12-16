import test from "node:test";
import assert from "node:assert/strict";
import {emptyLog, readLog, recordStages, stageAt, today} from "../site/stage-log.js";

test("the log keeps one entry per change of stage, and a same-day import replaces that day", () => {
  let log = recordStages(emptyLog(), [{source_item_id: "1", srs_stage: "beginner"}, {source_item_id: 2, srs_stage: "adept"}], "2026-12-01");
  log = recordStages(log, [{source_item_id: "1", srs_stage: "beginner"}, {source_item_id: "2", srs_stage: "seasoned"}], "2026-12-10");
  log = recordStages(log, [{source_item_id: "1", srs_stage: "adept"}], "2026-12-20");
  log = recordStages(log, [{source_item_id: "1", srs_stage: "seasoned"}], "2026-12-20");
  assert.deepEqual(log.words, {"1": [["2026-12-01", "beginner"], ["2026-12-20", "seasoned"]],
    "2": [["2026-12-01", "adept"], ["2026-12-10", "seasoned"]]});
  assert.throws(() => recordStages(log, [], "Dec 1"));
});

test("a stage is known only from its first observation onward", () => {
  const log = readLog({version: 1, words: {"7": [["2026-12-10", "adept"], ["2026-12-01", "beginner"]]}});
  assert.deepEqual(log.words["7"], [["2026-12-01", "beginner"], ["2026-12-10", "adept"]]);
  assert.equal(stageAt(log, 7, "2026-11-30"), null);
  assert.equal(stageAt(log, "7", "2026-12-05"), "beginner");
  assert.equal(stageAt(log, "7", "2027-01-01"), "adept");
  assert.equal(stageAt(log, "8", "2027-01-01"), null);
  assert.throws(() => readLog({version: 2}), /unknown version/);
  assert.deepEqual(readLog(null), emptyLog());
  assert.throws(() => readLog({version: 1, words: {"1": [["2026-12-01T00:00:00Z", "adept"]]}}), /can't read/);
  assert.equal(today(new Date("2026-12-16T23:59:00Z")), "2026-12-16");
});

test("the local import appends to .private/stage-log.json", async () => {
  const {mkdtemp, readFile, rm} = await import("node:fs/promises");
  const {tmpdir} = await import("node:os");
  const {join} = await import("node:path");
  const {pathToFileURL} = await import("node:url");
  const {logStages} = await import("../scripts/bunpro-import.mjs");
  const dir = await mkdtemp(join(tmpdir(), "kotoba-log-"));
  try {
    const folder = pathToFileURL(dir + "/");
    await logStages(folder, [{source_item_id: "1", srs_stage: "beginner"}], "2026-12-01");
    await logStages(folder, [{source_item_id: "1", srs_stage: "adept"}], "2026-12-08");
    const log = JSON.parse(await readFile(join(dir, "stage-log.json"), "utf8"));
    assert.deepEqual(log.words["1"], [["2026-12-01", "beginner"], ["2026-12-08", "adept"]]);
    const {writeFile} = await import("node:fs/promises");
    await writeFile(join(dir, "stage-log.json"), "{broken");
    await assert.rejects(logStages(folder, [{source_item_id: "1", srs_stage: "seasoned"}], "2026-12-09"), /not valid JSON/);
    assert.equal(await readFile(join(dir, "stage-log.json"), "utf8"), "{broken");
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
});

test("an older observation never leaves two entries in a row with the same stage", () => {
  const log = {version: 1, words: {"1050": [["2026-12-10", "adept"]]}};
  const next = recordStages(log, [{source_item_id: 1050, srs_stage: "adept"}], "2026-12-05");
  assert.deepEqual(next.words["1050"], [["2026-12-05", "adept"]]);
  const mixed = recordStages(log, [{source_item_id: 1050, srs_stage: "beginner"}], "2026-12-05");
  assert.deepEqual(mixed.words["1050"], [["2026-12-05", "beginner"], ["2026-12-10", "adept"]]);
});
