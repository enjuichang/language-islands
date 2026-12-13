import test from "node:test";
import assert from "node:assert/strict";
import {sample, topics, levels} from "../site/reference.js";
import {atDate, datesFor} from "../site/collection.js";
import {cell, density, islands} from "../site/terrain.js";

test("each documented study step reproduces its area and island count",()=>{
  const areas=["18.380","20.130","21.939","25.544"];
  const dates=datesFor(sample);
  assert.equal(dates.length,4);
  dates.forEach((date,step)=>{
    const active=atDate(sample,date);
    const land=islands(density(active),1.8);
    assert.equal(active.length,16+step);
    assert.equal(land.area.toFixed(3),areas[step]);
    assert.equal(land.count,step===3?3:4);
    assert.equal(land.ids[cell(topics[0])]===land.ids[cell(topics[1])],step===3);
  });
});
test("the join contains eleven words and splits again at 2.30",()=>{
  const field=density(sample), normal=islands(field,1.8), higher=islands(field,2.3);
  const group=sample.filter(w=>normal.ids[cell(w)]===normal.ids[cell(topics[0])]);
  assert.equal(group.length,11);
  assert.deepEqual(levels.map(level=>group.filter(w=>w.jlpt===level).length),[6,1,0,1,0,3]);
  assert.notEqual(higher.ids[cell(topics[0])],higher.ids[cell(topics[1])]);
  assert.equal(higher.count,4);
});
test("a distant nineteenth word raises Hiking and leaves the Rail channel intact",()=>{
  const before=density(sample.slice(0,18));
  const after=density([...sample.slice(0,18),{x:4.1,y:6.3}]);
  const land=islands(after,1.8);
  assert.equal(land.count,4);
  assert.notEqual(land.ids[cell(topics[0])],land.ids[cell(topics[1])]);
  assert.ok(after.every((z,i)=>z>=before[i]));
});
test("waterline equality counts as land, touching corners stay separate",()=>{
  assert.equal(islands([1.8,0,0,1.8],1.8,2).count,2);
  const word={x:5,y:5}, one=density([word]);
  assert.equal(one[cell(word)],1); assert.equal(islands(one,1.8).count,0);
  assert.equal(islands(density([word,word]),1.8).count,1);
});
