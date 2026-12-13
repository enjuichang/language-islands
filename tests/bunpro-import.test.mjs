import test from "node:test";
import assert from "node:assert/strict";
import {fetchVocabulary,kanaReading} from "../scripts/bunpro-import.mjs";
import {cell,density,islands} from "../site/terrain.js";
import {describeIslands,spacedLabels} from "../site/bunpro-map.js";
const counts={beginner:2,adept:0,seasoned:0,expert:0,master:0};
function page(n,id) {
  return {pagy:{page:n,count:2,pages:2},reviews:{
    data:[{id:"review-"+n,attributes:{reviewable_type:"Vocab",reviewable_id:id,
      started_studying_at:n===1?"2025-03-09T02:00:00Z":null}}],
    included:[{id:String(id),attributes:{id,type_pascal:"Vocab",title:"家",furigana:n===1?"家（いえ）":"家（うち）",meaning:"house",level:"N5"}}],
  }};
}
test("a complete import reconciles stages, separates source IDs and preserves missing dates",async()=>{
  let overviewReads=0;
  const source=await fetchVocabulary(async path=>{
    if (path==="srs_level_overview") {overviewReads++;return {vocab:counts};}
    const n=Number(new URL(path,"http://example.test").searchParams.get("page"));
    return page(n,100+n);
  });
  assert.equal(overviewReads,2);
  assert.deepEqual(source.words.map(w=>[w.source_item_id,w.reading,w.studied_on]),[
    ["101","いえ","2025-03-08"],["102","うち",""]
  ]);
  assert.equal(kanaReading("交通系（こうつうけい）ＩＣ（アイシー）カード"),"こうつうけいアイシーカード");
});
test("duplicate IDs, a changed count or missing pages cannot produce a complete import",async()=>{
  const responses=[{vocab:counts},page(1,101),page(2,101)];
  await assert.rejects(fetchVocabulary(async()=>responses.shift()),/Overlapping/);
  const shifted=[{vocab:counts},page(1,101),page(2,102),{vocab:{...counts,beginner:3}}];
  await assert.rejects(fetchVocabulary(async()=>shifted.shift()),/overview changed/);
  const short=[{vocab:counts},page(1,101),{...page(2,102),reviews:{data:[],included:[]}}];
  await assert.rejects(fetchVocabulary(async()=>short.shift()),/Incomplete Bunpro/);
});
test("Bunpro topic labels only name actual land and share the same island as their words",()=>{
  const words=[{word:"雨",topic:"天気",x:3,y:3},{word:"雲",topic:"天気",x:3.03,y:3},{word:"雪",topic:"天気",x:3.02,y:3},{word:"駅",topic:"交通",x:10,y:2}];
  const field=density(words,.1),land=islands(field,1.8);
  const regions=describeIslands(words,land,field,[{ja:"天気",en:"Weather",zh:"天氣"}]);
  assert.equal(regions.length,1);assert.equal(regions[0].members,3);
  const [label]=spacedLabels(regions,900,500,1);
  assert.equal(label.ja,"天気");assert.equal(land.ids[cell(label)],regions[0].id);
  assert.equal(land.ids[cell(words[3])],0);
});
