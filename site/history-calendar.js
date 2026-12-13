import {formatShortDay, formatMonth, formatYear} from "./i18n.js";
const dayMs=86400000;
const stamp=date=>Date.parse(date+"T00:00:00Z");
// Formatters follow the active language each time ticks are drawn.
const shortDay={format:formatShortDay}, shortMonth={format:formatMonth};

// Zero is reserved for the undated starting collection.
export function historyCalendar(dates) {
  const origin=dates.length>1?stamp(dates[1])-dayMs:0;
  const offsets=dates.map(date=>date?(stamp(date)-origin)/dayMs:0);
  function snapshot(day) {
    let low=0,high=offsets.length;
    while (low+1<high) {
      const mid=Math.floor((low+high)/2);
      if (offsets[mid]<=day) low=mid;else high=mid;
    }
    return low;
  }
  return {origin,offsets,end:offsets.at(-1),snapshot,
    dateAt:day=>day?new Date(origin+day*dayMs).toISOString().slice(0,10):""};
}

// Month and year ticks fall on real calendar boundaries, including leap years.
export function calendarTicks({origin,end},width) {
  if (!end || width<=0) return [];
  const ticks=new Map();
  function add(day,label="") {
    if (!ticks.has(day) || label) ticks.set(day,{day,label});
  }
  const daysPerLabel=end*78/width;
  const steps=[1,2,3,5,7,14];
  const dayStep=steps.find(n=>n>=daysPerLabel);
  const monthStep=[1,2,3,6,12,24,60].find(n=>n*30.44>=daysPerLabel)??Math.ceil(daysPerLabel/365.25)*12;
  const interval=dayStep??monthStep*30.44;
  const minor=Math.max(1,Math.ceil(Math.max(interval/8,end*6/width)));
  for (let day=1;day<=end;day+=minor) add(day);
  if (dayStep) {
    for (let day=1;day<=end;day+=dayStep) add(day,shortDay.format(origin+day*dayMs));
  } else {
    const start=new Date(origin+dayMs);
    let month=start.getUTCFullYear()*12+start.getUTCMonth();
    month=Math.ceil(month/monthStep)*monthStep;
    for (;;month+=monthStep) {
      const ms=Date.UTC(Math.floor(month/12),month%12,1),day=(ms-origin)/dayMs;
      if (day>end) break;
      if (day>=1) add(day,monthStep>=12?formatYear(ms):shortMonth.format(ms));
    }
  }
  // Always label the endpoints. Reserve enough space for their inward-facing text.
  for (const tick of ticks.values()) {
    if (Math.min(tick.day-1,end-tick.day)*width/end<74) tick.label="";
  }
  const format=end>80?shortMonth:shortDay;
  add(1,format.format(origin+dayMs));
  if (end>1 && (end-1)*width/end>98) add(end,format.format(origin+end*dayMs));
  return [...ticks.values()].sort((a,b)=>a.day-b.day);
}
