import assert from "node:assert/strict";
import test from "node:test";
import {historyCalendar,calendarTicks} from "../site/history-calendar.js";

test("calendar spacing spans leap days and gaps only show studies through the hovered day",()=>{
  const c=historyCalendar(["","2024-02-28","2024-03-01","2024-11-10"]);
  assert.deepEqual(c.offsets.slice(0,3),[0,1,3]);
  assert.equal(c.dateAt(0),"");assert.equal(c.dateAt(2),"2024-02-29");
  assert.equal(c.snapshot(2),1);assert.equal(c.snapshot(3),2);
  assert.equal(c.snapshot(c.end-1),2);assert.equal(c.snapshot(c.end),3);
});

test("calendar labels stay legible at phone and desktop widths and include both ends",()=>{
  const c=historyCalendar(["","2024-11-15","2026-06-22"]);
  const labels=width=>calendarTicks(c,width).filter(t=>t.label);
  assert.ok(labels(1400).length>labels(290).length);
  for (const width of [290,800,1400]) {
    const ticks=labels(width);
    assert.equal(ticks[0].day,1);assert.equal(ticks.at(-1).day,c.end);
    assert.ok(ticks.slice(1,-1).every(t=>c.dateAt(t.day).endsWith("-01")));
    assert.ok(ticks.slice(1).every((t,i)=>(t.day-ticks[i].day)*width/c.end>55));
  }
  assert.deepEqual(calendarTicks(historyCalendar([""]),290),[]);
  assert.equal(calendarTicks(historyCalendar(["","2024-11-15"]),290).length,1);
});
