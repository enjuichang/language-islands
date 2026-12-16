// The History ruler: study-day dots, milestones, calendar ticks and the date cursor.
import {$, element} from "./dom.js";
import {t} from "./i18n.js";
import {calendarTicks} from "./history-calendar.js";

export function drawHistoryMarks(historySeries,{historyDate,milestoneText}) {
  const {stops,calendar}=historySeries,marks=$("history-marks"),menu=$("history-milestones");
  const maximum=stops.reduce((n,stop)=>Math.max(n,stop.added),1);
  historySeries.dots=[];
  marks.replaceChildren();menu.replaceChildren(new Option(t("history.milestones"),""));
  for (const [i,stop] of stops.entries()) {
    const mark=element("span",undefined,"history-stop");
    mark.style.left=100*calendar.offsets[i]/Math.max(1,calendar.end)+"%";
    const milestone=stop.milestones.length>0;
    if (stop.added) mark.dataset.count=stop.added;
    if (stop.added || milestone) {
      const size=stop.added?4+7*Math.sqrt(stop.added/maximum):7;
      mark.style.setProperty("--size",size+"px");
      historySeries.dots.push({day:calendar.offsets[i],radius:size/2+(milestone?2:0),milestone});
    }
    if (stop.milestones.length) {
      mark.classList.add("milestone");
      menu.add(new Option(historyDate(stop.date)+" · "+stop.milestones.map(milestoneText).join(" · "),i));
    }
    marks.append(mark);
  }
  menu.disabled=menu.options.length===1;
}
export function drawHistoryTicks(historySeries) {
  if (!historySeries) return;
  const host=$("history-ticks"),calendar=historySeries.calendar;
  if (!calendar.end) {host.replaceChildren(element("span",t("history.noDates"),"no-history-dates"));return;}
  const fragment=document.createDocumentFragment();
  for (const {day,label} of calendarTicks(calendar,host.clientWidth)) {
    const tick=element("span",undefined,"history-tick");
    tick.style.left=100*day/calendar.end+"%";
    if (label) {
      tick.append(element("b",label));
      if (day===calendar.end) tick.classList.add("end");
      else if (day===1) tick.classList.add("first");
    }
    fragment.append(tick);
  }
  host.replaceChildren(fragment);
}
export function positionHistoryCursor(historySeries) {
  const {cursor,calendar}=historySeries,ratio=cursor/Math.max(1,calendar.end),chart=$("history-chart");
  $("history-cursor").hidden=!cursor;
  $("history-cursor").style.left=100*ratio+"%";
  $("history-player").style.setProperty("--callout-x",(chart.offsetLeft+ratio*chart.clientWidth)+"px");
}
