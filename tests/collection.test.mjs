import {readFile} from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
import {preview,prepare,parseTable,toCsv,datesFor,atDate,searchable} from "../site/collection.js";
import {sample} from "../site/reference.js";
const csv=await readFile(new URL("../docs/Sample-Words.csv",import.meta.url),"utf8");
test("sample CSV round trips with identical positions, dates and unit weights",()=>{
  const records=parseTable(csv), batch=preview(records,[]);
  assert.equal(batch.words.length,19);
  assert.deepEqual(batch.words.map(w=>[w.x,w.y]),sample.map(w=>[w.x,w.y]));
  assert.equal(preview(records,batch.words).outcomes.filter(o=>o.state==="duplicate").length,19);
  assert.deepEqual(preview(parseTable(toCsv(batch.words)),[]).words,batch.words);
  assert.equal(atDate(batch.words,datesFor(batch.words)[0]).length,16);
  assert.ok(searchable(batch.words[16],"鐵路便當"));assert.ok(searchable(batch.words[16],"エキベン"));
});
test("saved, grammar, homophones, pending placements and invalid dates add no land",()=>{
  const {words,outcomes}=preview([{word:"駅"},{word:"駅",kind:"GrammarPoint"},{word:"はし"},{word:"魚",en:"fish",reading:"さかな",zh_Hant:"魚",status:"studied"},{word:"食べる",status:"studied",studied_on:"2026-02-30"}],[]);
  assert.deepEqual(outcomes.map(o=>o.state),["ready","excluded","review","review","review"]);
  assert.equal(atDate(words,"2028-01-01").length,0);
  assert.equal(prepare({word:"はし",en:"bridge"}).word.word,"橋");
  assert.equal(prepare({word:"箸"}).word.zh_Hant,"筷子");
  assert.equal(prepare({word:"雨",jlpt:"N7"}).word.raw_level,"N7");
  assert.equal(prepare({word:"雨",jlpt:"N7"}).word.jlpt,"Unranked");
});
test("reimport preserves a correction, retains an earlier date and never demotes",()=>{
  const mine=prepare({word:"駅弁",zh_Hant:"車站便當",status:"studied",studied_on:"2026-03-12"}).word;
  const {words}=preview([{word:"駅弁",zh_Hant:"鐵路便當",status:"saved"},{word:"駅弁",status:"studied",studied_on:"2026-03-02"}],[mine]);
  assert.equal(words.length,1);assert.equal(words[0].zh_Hant,"車站便當");
  assert.equal(words[0].studied_on,"2026-03-02");assert.equal(words[0].status,"studied");
});
test("the intake parser supports TSV, pasted headwords and escaped multiline CSV",()=>{
  assert.deepEqual(parseTable('word,en\n雨,"rain, ""heavy""\nshower"'),[{word:"雨",en:'rain, "heavy"\nshower'}]);
  assert.deepEqual(parseTable("word\treading\r\n駅\tえき"),[{word:"駅",reading:"えき"}]);
  assert.deepEqual(parseTable("駅\n雨"),[{word:"駅"},{word:"雨"}]);
  assert.throws(()=>parseTable('word,en\n雨,"rain'),/quoted/);
});
test("undoing an import preserves another tab's later entry and correction", async()=>{
  const {undoBatch}=await import("../site/collection.js");
  const before=[prepare({word:"雨",status:"saved"}).word];
  const after=preview([{word:"雨",status:"studied"},{word:"風",status:"studied"}],before).words;
  const corrected={...after[1],zh_Hant:"風勢"};
  const independent=prepare({word:"切符"}).word;
  assert.deepEqual(undoBatch([after[0],corrected,independent],before,after),[before[0],corrected,independent]);
});
