import assert from "node:assert/strict";
import test from "node:test";
import {studyHistory,firstCoastMilestones} from "../site/history-events.js";
import {datesFor} from "../site/collection.js";
import {density,islands,cell} from "../site/terrain.js";
import {sample} from "../site/reference.js";

test("activity counts first studies, carries the undated baseline, and marks thresholds on the crossing day",()=>{
  const rows=(n,studied_on)=>Array.from({length:n},()=>({x:1,y:1,status:"studied",studied_on}));
  const a="2026-05-12",b="2026-09-08",c="2026-09-09";
  const words=[...rows(61,""),...rows(200,b),...rows(1,a),...rows(800,c),
    {...rows(1,a)[0],status:"saved"},{status:"studied",studied_on:a}];
  const stops=studyHistory(words,datesFor(words));
  assert.deepEqual(stops.map(s=>[s.added,s.total]),[[0,61],[1,62],[200,262],[800,1062]]);
  assert.deepEqual(stops.map(s=>s.milestones),[[],[{key:"milestone.firstStudy"}],[{key:"milestone.words",n:100},{key:"milestone.words",n:250}],
    [{key:"milestone.words",n:500},{key:"milestone.words",n:1000},{key:"milestone.busiest"}]]);
  const subset=studyHistory(words.slice(0,61),["",a,b]);
  assert.ok(subset.every(s=>s.total===61 && !s.added && !s.milestones.length));
  assert.deepEqual(studyHistory([],[""]),[{date:"",added:0,total:0,milestones:[]}]);
});

test("the first sample island join is dated to the new bridge and respects the selected coastline and waterline",()=>{
  const dates=datesFor(sample),options={words:sample,dates,worldDates:dates,bandwidth:1,waterline:1.8,continental:false};
  const join=[{date:"2026-12-10",milestone:{key:"milestone.firstJoin"}}];
  assert.deepEqual(firstCoastMilestones(options),join);
  assert.deepEqual(firstCoastMilestones({...options,waterline:2.3}).filter(e=>e.milestone.key==="milestone.firstJoin"),[]);
  const land=islands(density(sample),1.8);
  const footprintAt=w=>Uint8Array.from(land.ids,id=>Number(id===land.ids[cell(w)]));
  assert.deepEqual(firstCoastMilestones({...options,footprint:footprintAt(sample[0])}),join);
  assert.deepEqual(firstCoastMilestones({...options,footprint:footprintAt(sample[12]),dates:["",dates.at(-1)]}),[]);
});

test("an emergence milestone records the first dated crossing of the waterline",()=>{
  const words=["","2026-01-02","2026-01-03"].map(studied_on=>({x:7,y:4,status:"studied",studied_on}));
  const dates=datesFor(words);
  assert.deepEqual(firstCoastMilestones({words,dates,worldDates:dates,bandwidth:.2,waterline:1.8,continental:false}),
    [{date:dates[1],milestone:{key:"milestone.firstEmergence"}}]);
});
