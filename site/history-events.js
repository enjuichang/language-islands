import {atDate} from "./collection.js";
import {continentalWords} from "./continents.js";
import {density, islands, coastChanges, width} from "./terrain.js";

// Milestones are message keys with parameters, so the page can show them in any language.
export function studyHistory(words,dates) {
  const counts=new Map();
  for (const word of atDate(words,dates.at(-1))) {
    const day=word.studied_on || "";
    counts.set(day,(counts.get(day)??0)+1);
  }
  let total=0,first=true;
  const stops=dates.map(date=>{
    const count=counts.get(date)??0,prior=total,milestones=[];
    total+=count;
    if (date && count) {
      if (first) {milestones.push({key:"milestone.firstStudy"});first=false;}
      const thresholds=[10,25,50,100,250];
      for (let n=Math.max(500,500*Math.ceil((prior+1)/500));n<=total;n+=500) thresholds.push(n);
      for (const n of thresholds) {
        if (prior<n && n<=total) milestones.push({key:"milestone.words",n});
      }
    }
    return {date,added:date?count:0,total,milestones};
  });
  const busiest=stops.reduce((best,s)=>s.added>best.added?s:best,stops[0]);
  if (busiest.added>1) busiest.milestones.push({key:"milestone.busiest"});
  return stops;
}

// Compare both shores at the selected date's coordinates, as the map does.
export function firstCoastMilestones({words,dates,worldDates,bandwidth,waterline,continental,footprint}) {
  const events=[];
  let foundEmergence=false,foundJoin=false;
  const landAt=(layout,date)=>islands(density(atDate(layout,date),bandwidth,undefined,continental),waterline,width,continental);
  for (const date of dates.slice(1)) {
    const prior=worldDates[worldDates.indexOf(date)-1];
    const layout=continental && !footprint?continentalWords(words,atDate(words,date)):words;
    const changes=coastChanges(landAt(layout,date),landAt(layout,prior),footprint);
    if (!foundEmergence && changes.emerged) {
      events.push({date,milestone:{key:"milestone.firstEmergence"}});foundEmergence=true;
    }
    if (!foundJoin && changes.joins.length) {
      events.push({date,milestone:{key:"milestone.firstJoin"}});foundJoin=true;
    }
    if (foundEmergence && foundJoin) break;
  }
  return events;
}
