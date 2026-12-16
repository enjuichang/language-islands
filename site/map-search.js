// Search on the map: words fly the camera to their field notes, and places open theirs.
import {$, element, button, language} from "./dom.js";
import {t} from "./i18n.js";
import {fold, placed} from "./collection.js";

// 0 for an exact match, 1 for a prefix, 2 for a substring, 3 for none.
export function rank(fields,query) {
  let best=3;
  for (const value of fields) {
    const text=fold(value);
    if (!text || !text.includes(query)) continue;
    best=Math.min(best,text===query?0:text.startsWith(query)?1:2);
  }
  return best;
}
export function mapMatches(raw,map) {
  const {rows,active,continental,orthographic,regions,subtopics,visibleTopics,isBunpro}=map;
  const query=fold(raw.trim());
  if (!query) return [];
  const words=[];
  for (const word of rows) {
    if (word.status!=="studied" || !placed(word)) continue;
    const score=rank([word.word,word.reading,word.en,word.zh_Hant,...(word.aliases??[])],query);
    if (score<3) words.push({score,word});
  }
  words.sort((a,b)=>a.score-b.score || a.word.word.length-b.word.word.length);
  const places=[],seen=new Set();
  const addPlace=(place,kind,open)=>{
    const score=rank([place.ja,place.en,place.zh],query);
    if (score<3 && !seen.has(place.ja+"|"+kind)) {seen.add(place.ja+"|"+kind);places.push({score,place,kind,open});}
  };
  if (continental) for (const continent of new Set(active.map(w=>w.continent).filter(Boolean))) {
    addPlace(continent,"continent",()=>map.openContinent(continent));
  }
  if (orthographic) for (const region of regions) addPlace(region,"spelling",()=>map.openSpelling(region));
  else for (const group of subtopics) if (group.anchors?.length) addPlace(group,"subtopic",()=>map.openSubtopic(group));
  if (!continental && !orthographic) for (const place of isBunpro?regions:visibleTopics) {
    addPlace(place,"island",()=>map.openIsland(place));
  }
  places.sort((a,b)=>a.score-b.score);
  return [...places.slice(0,3),...words.slice(0,8)];
}

export function bindMapSearch(app) {
  const placeKinds={continent:"search.kind.continent",subtopic:"search.kind.subtopic",island:"search.kind.island",spelling:"search.kind.spelling"};
  function renderMapSearch() {
    const input=$("map-search"),host=$("map-search-results");
    const matches=mapMatches(input.value,app.context());
    host.replaceChildren();
    const open=Boolean(input.value.trim());
    host.hidden=!open;input.setAttribute("aria-expanded",String(open));
    if (!open) return;
    if (!matches.length) {host.append(element("p",t("search.none"),"empty"));return;}
    for (const match of matches) {
      const choice=button("",()=>{
        closeMapSearch();
        if (match.word) app.openRecord(match.word);else match.open();
        $("close-notes").focus();
      },"search-result");
      if (match.word) {
        const lead=app.leadGloss(match.word);
        choice.append(language(element("strong",match.word.word),"ja"),language(element("span",match.word.reading,"reading"),"ja"),app.tagged(element("span",lead.text,"meaning"),lead.lang));
      } else {
        const sub=app.subtitle(match.place,match.kind==="spelling"?"ja":undefined);
        choice.append(language(element("strong",match.place.ja),"ja"));
        if (sub) choice.append(sub);
        choice.append(element("span",t(placeKinds[match.kind]),"kind"));
      }
      host.append(choice);
    }
  }
  function closeMapSearch(clear=true) {
    if (clear) $("map-search").value="";
    $("map-search-results").hidden=true;$("map-search").setAttribute("aria-expanded","false");
  }
  $("map-search").addEventListener("input",renderMapSearch);
  $("map-search").addEventListener("keydown",event=>{
    // Enter and Escape belong to the input method while a conversion is open.
    if (event.isComposing || event.keyCode===229) return;
    const first=$("map-search-results").querySelector("button");
    if (event.key==="Enter" && first) {event.preventDefault();first.click();}
    else if (event.key==="ArrowDown" && first) {event.preventDefault();first.focus();}
    else if (event.key==="Escape") {event.stopPropagation();closeMapSearch();$("ocean").focus();}
  });
  $("map-search-results").addEventListener("keydown",event=>{
    const choices=[...$("map-search-results").querySelectorAll("button")],index=choices.indexOf(document.activeElement);
    if (event.key==="ArrowDown" || event.key==="ArrowUp") {
      event.preventDefault();
      const next=index+(event.key==="ArrowDown"?1:-1);
      (next<0?$("map-search"):choices[Math.min(next,choices.length-1)]).focus();
    } else if (event.key==="Escape") {event.stopPropagation();closeMapSearch(false);$("map-search").focus();}
  });
  document.addEventListener("pointerdown",event=>{
    if (!event.target.closest(".map-search")) closeMapSearch(false);
  });
}
