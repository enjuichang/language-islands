import test from "node:test";
import assert from "node:assert/strict";
import {atDate} from "../site/collection.js";
import {cell,density,islands,coastChanges} from "../site/terrain.js";
import {spellingLayout,spellingRegions,spellingVersion} from "../site/orthography.js";
import {regionalStages} from "../site/proficiency.js";
import {rainfallField,surfaceClimate,climateNote,landscapes} from "../site/climate.js";
import {globeMesh,drawGlobe} from "../site/relief.js";
import {coastCell} from "../site/contours.js";

const fixture=[
  ["駅前","えきまえ"],["駅長","えきちょう"],["橋","はし"],["箸","はし"],
  ["キラキラ","きらきら"],["キラリ","きらり"],["きらり","きらり"],["食べる","たべる"],["調べる","しらべる"],
].map(([word,reading],i)=>({source_item_id:String(i+1),word,reading,status:"studied",srs_stage:"beginner",studied_on:i===1?"2026-12-02":""}));
const xy=w=>[w.x,w.y];
test("written neighbors preserve script, distinguish homophones, and keep one hill per vocabulary ID",()=>{
  const {words,snapshot}=spellingLayout(fixture);
  assert.equal(snapshot.version,spellingVersion);
  assert.deepEqual(words[0].spellingNeighbors,["2"]);
  assert.deepEqual(words[2].spellingNeighbors,[]);assert.deepEqual(words[3].spellingNeighbors,[]);
  assert.deepEqual(words[4].spellingNeighbors,["6"]);assert.deepEqual(words[6].spellingNeighbors,[]);
  const aliases=spellingLayout([...fixture,{...fixture[0],word:"驛前"}, {...fixture[1],source_item_id:"10",word:"驛員"}]);
  assert.equal(aliases.words.length,fixture.length+1);
  assert.deepEqual(aliases.words[0].aliases,["驛前"]);
  assert.ok(aliases.words[0].spellingNeighbors.includes("10"));
  const family=words.slice(0,2),f=density(family,.18),l=islands(f,1.8);
  const [region]=spellingRegions(family,l,f);
  assert.equal(region.ja,"駅");assert.deepEqual(new Set(region.examples),new Set(["駅前","駅長"]));
});

test("reference points survive input reordering, later additions, reviews and timeline replay",()=>{
  const base=spellingLayout(fixture);
  const promoted=spellingLayout([...fixture].reverse().map(w=>({...w,srs_stage:"master",en:"changed gloss"})));
  const coords=group=>new Map(group.words.map(w=>[w.spellingId,xy(w)]));
  assert.deepEqual(coords(base),coords(promoted));
  const f=density(base.words,.18),l=islands(f,1.8);
  const newField=density(promoted.words,.18);
  assert.deepEqual(f,newField);assert.deepEqual(l,islands(newField,1.8));
  const added=spellingLayout([...fixture,{word:"駅員",source_item_id:"99"}],JSON.parse(JSON.stringify(base.snapshot)));
  for (const [i,w] of base.words.entries()) assert.deepEqual(xy(added.words[i]),xy(w));
  assert.ok(Math.hypot(added.words.at(-1).x-base.words[0].x,added.words.at(-1).y-base.words[0].y)<.5);
  const absent=spellingLayout([{source_item_id:"99",word:"駅員"}],base.snapshot);
  assert.deepEqual(xy(absent.words[0]),xy(added.words.at(-1)));
  const before=islands(density(atDate(base.words,""),.18),1.8);
  const changes=coastChanges(l,before);
  assert.ok(changes.newLand.some(Boolean));assert.ok(l.area>before.area);
  assert.equal(changes.newLand[cell(base.words[1])],1);
});

const ridge=[0,0,0,1.2,1.2,1.6,2.4,3.6,5,7,5,3.6,2.4,1.6,1.2,1.2,0,0,0];
test("the ocean budget yields a reversible rain shadow, a flatter plain and recharge at sea",()=>{
  const h=rainfallField(ridge,1,ridge.length);
  const reverse=rainfallField(ridge,1,ridge.length,-1);
  const flat=rainfallField(ridge.map(v=>v?1.2:0),1,ridge.length);
  assert.equal(h.relief[5],h.relief[13]);
  assert.ok(h.rain[5]>2*h.rain[13] && reverse.rain[13]>2*reverse.rain[5]);
  assert.deepEqual([...reverse.rain].reverse(),[...h.rain]);
  assert.ok(flat.rain[5]/flat.rain[13]<1.5);
  for (let i=3;i<=15;i++) assert.ok(Math.abs(h.rain[i]+h.remaining[i]-h.remaining[i-1])<1e-6);
  const ridgeLand=ridge.slice(3,16);
  const crossing=n=>[0,...ridgeLand,...Array(n).fill(0),...ridgeLand,0];
  const secondIsland=n=>{const f=crossing(n);return rainfallField(f,1,f.length).rain[1+ridgeLand.length+n];};
  assert.ok(secondIsland(80)>1.35*secondIsland(2));
  assert.ok(secondIsland(80)>.99*h.rain[3]);
  const tall=[...ridge,50];assert.deepEqual([...rainfallField(tall,1,tall.length).relief].slice(0,ridge.length),[...h.relief]);
});

test("mastery warms every rated cell while rainfall and exposure stay fixed, including cold and hot deserts",()=>{
  const l=islands(ridge,1,ridge.length),h=rainfallField(ridge,1,ridge.length);
  const climate=(mean,count)=>surfaceClimate(h,{mean:ridge.map(()=>mean),count:ridge.map(()=>count)},l);
  const cold=climate(0,3),mild=climate(2,3),hot=climate(4,3),unknown=climate(-1,0);
  assert.strictEqual(hot.rain,cold.rain);assert.strictEqual(hot.exposure,cold.exposure);
  for (let i=0;i<ridge.length;i++) if (l.ids[i]) assert.ok(hot.temperature[i]>cold.temperature[i]);
  assert.ok(hot.temperature[9]<hot.temperature[3]);
  const biome=(c,i)=>landscapes[c.biome[i]].name;
  assert.equal(biome(cold,15),"Cold desert");assert.equal(biome(hot,15),"Hot desert");
  assert.equal(biome(hot,3),"Tropical rainforest");assert.equal(biome(mild,5),"Temperate rainforest");
  assert.equal(biome(cold,5),"Snowy upland");assert.ok(Number.isNaN(unknown.temperature[5]));
  assert.match(climateNote(unknown,15),/rain shadow · arid · temperature unrated/);
  assert.match(climateNote(hot,15),/Hot desert · rain shadow.+mean stage 4.0\/4 · 3 rated words/);
});

test("flat and rotated globe picks report the same canonical climate at overview and deep zoom",()=>{
  const word={x:7,y:4.5,srs_stage:"master"};
  const words=[word,{...word,x:7.05},{...word,y:4.56,srs_stage:null}];
  const field=density(words,.3),land=islands(field,1.8),mesh=globeMesh(field,1.8,1);
  const hydro=rainfallField(field,1.8),model=surfaceClimate(hydro,regionalStages(words,land),land);
  const index=coastCell(field,1.8,word),viewport={w:800,h:600};
  assert.equal(index,cell(word));assert.equal(model.count[index],2);
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};
  const canvas={width:800,height:600,getContext:()=>ctx};
  for (const zoom of [1,12]) {
    const frame={...viewport,zoom,left:viewport.w*(1-zoom)/2,top:viewport.h*(1-zoom)/2};
    const globe=drawGlobe(canvas,mesh,{climate:model},{x:7.1,y:4.45},frame,viewport);
    const p=globe.point(word);assert.equal(p.visible,true);
    assert.equal(globe.cellAt(p),index);
    assert.equal(climateNote(model,globe.cellAt(p)),climateNote(model,index));
  }
  const none=surfaceClimate(hydro,regionalStages(words.map(w=>({...w,srs_stage:null})),land),land);
  assert.equal(none.count[index],0);assert.ok(Number.isNaN(none.temperature[index]));
});
