import test from "node:test";
import assert from "node:assert/strict";
import {atDate} from "../site/collection.js";
import {cell,density,islands,coastChanges} from "../site/terrain.js";
import {spellingLayout,spellingRegions,spellingVersion} from "../site/orthography.js";
import {distributionMap,localDistribution,markerColor} from "../site/proficiency.js";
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

test("two neighborhoods share one island and respond independently to reviews and JLPT edits",()=>{
  const west={x:6.75,y:4.5,srs_stage:"beginner",jlpt:"N1"};
  const east={x:7.25,y:4.5,srs_stage:"master",jlpt:"N5"};
  const words=[west,{...west},east,{...east}],bw=.24;
  const field=density(words,bw),land=islands(field,1.8);
  const left=cell(west),right=cell(east);
  assert.equal(land.count,1);assert.equal(land.ids[left],land.ids[right]);
  const maps=rows=>["proficiency","jlpt"].map(mode=>distributionMap(rows,bw,false,mode));
  const [stage,level]=maps(words);
  assert.ok(stage.value[left]<1 && stage.value[right]>3);
  assert.equal(level.value[left],4);assert.equal(level.value[right],0);
  const updated=[{...west,srs_stage:"master"},...words.slice(1)];
  const [promoted,sameLevels]=maps(updated);
  assert.ok(promoted.value[left]>stage.value[left]);assert.deepEqual(sameLevels.value,level.value);
  updated[0]={...west,jlpt:"N5"};
  const [sameStages,retagged]=maps(updated);
  assert.deepEqual(sameStages.value,stage.value);assert.equal(retagged.value[left],0);
  assert.deepEqual(density(updated,bw),field);
});

test("local shares distinguish ties, uniform stages and independent missing metadata",()=>{
  const p={x:7,y:4.5},i=cell(p),unknown={...p,jlpt:"Unranked"};
  const words=[{...p,srs_stage:"beginner",jlpt:"N5"},{...p,srs_stage:"master",jlpt:"N1"},unknown];
  const read=(rows,mode)=>localDistribution(distributionMap(rows,.2,false,mode),i);
  const weights=note=>note.shares.map(item=>item.share);
  const stage=read(words,"proficiency"),jlpt=read(words,"jlpt");
  assert.equal(stage.label,"Local mean stage 2.0/4");assert.equal(jlpt.label,"Mixed");
  assert.deepEqual(weights(stage),[.5,0,0,0,.5]);assert.deepEqual(weights(jlpt),[.5,0,0,0,.5]);
  assert.deepEqual(jlpt.shares.map(item=>item.name),["N5","N4","N3","N2","N1"]);
  const uniform=read([{...p,srs_stage:"seasoned"}],"proficiency");
  assert.equal(uniform.label,stage.label);assert.deepEqual(weights(uniform),[0,0,1,0,0]);
  assert.equal(read([unknown],"proficiency").label,"No stage data");assert.equal(read([unknown],"jlpt").label,"Unranked");
  const partial=[{...p,jlpt:"N2"},{...p,srs_stage:"adept"}];
  assert.deepEqual(weights(read(partial,"jlpt")),[0,0,0,1,0]);
  assert.deepEqual(weights(read(partial,"proficiency")),[0,1,0,0,0]);
  const offshore={...p,x:9,jlpt:"N4"};
  assert.equal(islands(density([...words,offshore],.2),1.8).ids[cell(offshore)],0);
  assert.notEqual(markerColor(offshore,"jlpt"),markerColor(unknown,"jlpt"));
});

test("flat and rotated globe picks read the same thematic cell at overview and deep zoom",()=>{
  const word={x:7,y:4.5,srs_stage:"master",jlpt:"N2"};
  const words=[word,{...word,x:7.05},{...word,y:4.56,srs_stage:null,jlpt:"N1"}];
  const field=density(words,.3),mesh=globeMesh(field,1.8,1);
  const index=coastCell(field,1.8,word),viewport={w:800,h:600};
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};
  const canvas={width:800,height:600,getContext:()=>ctx};
  for (const mode of ["proficiency","jlpt"]) {
    const theme=distributionMap(words,.3,false,mode);
    for (const zoom of [1,12]) {
      const frame={...viewport,zoom,left:viewport.w*(1-zoom)/2,top:viewport.h*(1-zoom)/2};
      const globe=drawGlobe(canvas,mesh,{theme},{x:7.1,y:4.45},frame,viewport);
      const p=globe.point(word);assert.equal(p.visible,true);
      assert.equal(globe.cellAt(p),index);
      assert.deepEqual(localDistribution(theme,globe.cellAt(p)),localDistribution(theme,index));
    }
  }
});

test("an exact JLPT tie paints alternating stripes on land in the globe renderer",()=>{
  const p={x:7,y:4.5};
  const words=[{...p,jlpt:"N1"},{...p,jlpt:"N5"}];
  const field=density(words,.3),mesh=globeMesh(field,1,1);
  const theme=distributionMap(words,.3,false,"jlpt");
  const viewport={w:220,h:180},zoom=12;
  const frame={...viewport,zoom,left:viewport.w*(1-zoom)/2,top:viewport.h*(1-zoom)/2};
  let pixels;
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(image){pixels=image.data;}};
  const globe=drawGlobe({width:220,height:180,getContext:()=>ctx},mesh,{theme},p,frame,viewport);
  assert.equal(localDistribution(theme,globe.cellAt(p)).label,"Mixed");
  const row=Array.from({length:24},(_,i)=>pixels[4*(90*220+98+i)]);
  assert.ok(Math.max(...row)-Math.min(...row)>55,"the tie must remain visible inside a patch of constant difficulty");
});
