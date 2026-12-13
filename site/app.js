import {bufferSize, sizeCanvas, motionPixels, settledPixels, screenPoint, worldPoint, nearestWorldX, wrapWorldX} from "./viewport.js";
import {coastCell} from "./contours.js";
import {bindHistorySlider} from "./history-slider.js";
import {historyCalendar,calendarTicks} from "./history-calendar.js";
import {studyHistory} from "./history-events.js";
import {sample, reference, levels, topics} from "./reference.js";
import {key, fold, placed, searchable, datesFor, atDate, prepare, preview, parseTable, toCsv, undoBatch} from "./collection.js";
import {density, islands, coastChanges, reachesFootprint, cell, width as gridWidth, scale} from "./terrain.js";
import {paint, chartTerrain, position, camera} from "./map.js";
import {bunproBandwidth, describeIslands, spacedLabels, plotVocabulary, dotRadius, groupSubtopics, subtopicLabels, subtopicZoom, wordDetailZoom, wordLabels} from "./bunpro-map.js";
import {stages, rankOf, categories, markerColor, unknownColor, mixedColor, mixedStripe, distributionMap, localDistribution} from "./proficiency.js";
import {spellingLayout,spellingRegions,spellingVersion} from "./orthography.js";
import {continentalWords,meaningNeighbors,surfaceDistance} from "./continents.js";
import {nearestMeanings} from "./bunpro-catalog.js";
import {bindMyBunpro, loadSnapshot, mapFrom, summary} from "./my-bunpro.js";
import {globeMesh, drawGlobe} from "./relief.js";

const $ = id => document.getElementById(id);
function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}
function button(label, action, className) {
  const node = element("button",label,className);
  node.type = "button";
  node.onclick = action;
  return node;
}
function language(node, lang) { node.lang = lang; return node; }
function dateLabel(date) {
  return date ? new Intl.DateTimeFormat("en",{month:"short",day:"numeric",timeZone:"UTC"}).format(new Date(date+"T12:00:00Z")) : "Baseline";
}
const storageKey = "kotoba-islands/collection/v1";
function readCollection() {
  const source = localStorage.getItem(storageKey);
  if (!source) return [];
  const parsed = JSON.parse(source);
  if (parsed.version !== 1 || !Array.isArray(parsed.words) || parsed.words.some(w=>!w || typeof w.word !== "string")) {
    throw Error("Unrecognized collection format");
  }
  return parsed.words;
}
let personal=[], storageAvailable=true;
try { personal=readCollection(); }
catch { storageAvailable=false; $("notice").textContent="Your saved collection could not be read. The sample atlas is available."; }
// "bunpro" is Eric's published atlas; "bunpro-mine" is a visitor's own map built in this browser.
const isBunpro=type=>type==="bunpro" || type==="bunpro-mine";
const atlases=new Map(), atlas=()=>atlases.get(collection);
const defaultWaterline=type=>isBunpro(type)?2.60:1.80;
const sessionWaterlines=new Map();
let collection="sample", view="atlas", date="", dates=[], waterline=defaultWaterline(collection);
let active=[], field, land, visibleTopics=[], selected=null, selectedIsland=0;
let regions=[], indexLimit=80;
let themeMode=null, tilted=false, surface=null, flatChart=null;
const themeCache=new Map();
let theme=null;
let globe=null,shownFrame=null,shownViewport=null;
let cameraFrame=0,settleTimer=0,movingBudget=motionPixels;
const facing={x:7,y:4.1};
let replay=null, growth=null, fade=null;
let historySeries=null,coastWorker=null;
const historyDateFormat=new Intl.DateTimeFormat("en",{dateStyle:"medium",timeZone:"UTC"});
const historyDate=day=>day?historyDateFormat.format(new Date(day+"T12:00:00Z")):"Starting collection";
let geography="islands", continental=false, orthographic=false, selectedCell=-1, mappedWords=[], subtopics=[], selectedGroup=null;
let projected=new Map(),activeById=new Map();
let flatCenterX=7;
let globeOriented=false;
const chart=camera($("ocean"),$("plane"),scheduleCamera);
const legend=document.querySelector(".map-key");
const furnitureSize=new ResizeObserver(entries=>{
  for (const {target} of entries) {
    const name=target===legend?"--legend-height":"--history-player-height";
    $("ocean").style.setProperty(name,target.offsetHeight+"px");
  }
});
furnitureSize.observe(legend);furnitureSize.observe($("history-player"));

function scheduleCamera() {
  clearFade();
  clearTimeout(settleTimer);
  if (!cameraFrame) cameraFrame=requestAnimationFrame(()=>{
    cameraFrame=0;
    if (!land || view!=="atlas") return;
    const start=performance.now();
    renderProjection(true);renderMarks();
    if (tilted && shownViewport) {
      const elapsed=performance.now()-start;
      const used=$("relief").width*$("relief").height;
      if (elapsed>28) movingBudget=Math.max(40_000,Math.min(movingBudget,Math.floor(used*20/elapsed)));
    }
  });
  settleTimer=setTimeout(()=>{
    if (tilted && land && view==="atlas") {renderProjection();renderMarks();}
  },130);
}
function pointOf(place) {
  if (surface) return projected.get(place) ?? surface.point(place);
  const x=nearestWorldX(place.x,flatCenterX);
  return x===place.x?place:{x,y:place.y};
}
const slopeScale=()=>isBunpro(collection) ? (continental ? 0.20 : 0.55) : 1;
const sourceRows = () => isBunpro(collection) ? atlas().words : collection==="sample" ? sample : personal;
const rows = () => continental || orthographic ? mappedWords : sourceRows();
// Words outside the catalog have no meaning position yet, but spelling positions are computed here.
const awaiting = () => atlas()?.awaiting ?? [];
const spellingRows = () => [...sourceRows(),...awaiting().map(w=>({...w,status:"studied"}))];
const indexRows = () => orthographic ? rows() : [...rows(),...awaiting()];
const bandwidth = () => isBunpro(collection) ? (continental ? .14 : bunproBandwidth) : orthographic ? .18 : continental ? .37 : 1;
function persist(words) {
  if (!storageAvailable) throw Error("Local storage is unavailable.");
  localStorage.setItem(storageKey,JSON.stringify({version:1,words}));
  personal=words;
}
// Serialize read/merge/write across tabs on HTTPS and localhost.
async function changeCollection(update) {
  const commit=()=>{
    const before=readCollection();
    const result=update(before);
    persist(result.words);
    return {...result, before};
  };
  return navigator.locks ? navigator.locks.request(storageKey,commit) : commit();
}
function showChange(message, batch) {
  $("notice").textContent=message;
  if (JSON.stringify(batch.before)===JSON.stringify(batch.words)) return;
  $("notice").append(" ",button("Undo",async()=>{
    try {
      await changeCollection(current=>({words:undoBatch(current,batch.before,batch.words)}));
      setCollection("personal");$("notice").textContent="Reverted unchanged entries from that action.";
    } catch (err) {$("notice").textContent=err.message;}
  },"edit-link"));
}
const spellingCaches=new Map();
function loadSpelling(rows) {
  const cacheKey="kotoba-islands/"+spellingVersion+"/"+collection;
  let saved=spellingCaches.get(collection);
  try {saved=JSON.parse(localStorage.getItem(cacheKey))??saved;} catch { /* Use the in-memory reference. */ }
  const layout=spellingLayout(rows,saved);
  spellingCaches.set(collection,layout.snapshot);
  try {localStorage.setItem(cacheKey,JSON.stringify(layout.snapshot));}
  catch {$("notice").textContent="Spelling positions are available for this session. Browser storage could not save them.";}
  return layout.words;
}
function setCollection(type, latest=true, nextGeography=null) {
  const continuingHistory=nextGeography!==null?replay:null;
  pauseReplay();
  replay=continuingHistory?{scope:null,returnDate:continuingHistory.returnDate,timer:0}:null;
  const same=collection===type;
  if (!same) {
    sessionWaterlines.set(collection,waterline);
    waterline=sessionWaterlines.get(type)??defaultWaterline(type);
  }
  const legacyKey="kotoba-islands/geography/"+type;
  const prefKey=type==="bunpro"?legacyKey+"/v2":legacyKey;
  let preference;
  try {
    preference=localStorage.getItem(prefKey);
    if (type==="bunpro" && !preference) preference=localStorage.getItem(legacyKey)==="islands"?"islands":"continents";
  } catch { /* Use the collection default. */ }
  geography=nextGeography??preference??(same?geography:isBunpro(type)?"continents":"islands");
  if (!["islands","continents",spellingVersion].includes(geography)) geography="islands";
  if (nextGeography) try {localStorage.setItem(prefKey,geography);} catch { /* Selection is local to this session. */ }
  continental=geography==="continents";orthographic=geography===spellingVersion;
  if (!same || nextGeography) globeOriented=false;
  collection=type; $("collection").value=type;
  mappedWords=orthographic?loadSpelling(spellingRows()):[];
  $("geography").value=geography;
  $("ocean").classList.toggle("bunpro-map",isBunpro(type));
  $("word-ink").hidden=!isBunpro(type);
  const hasStages=sourceRows().some(word=>rankOf(word)>=0);
  $("stage-timing").hidden=!hasStages;
  $("color-mode").value=replay?"history":themeMode??"terrain";
  $("inspector").hidden=true;
  chart.setMaximum(isBunpro(type)?12:3.5);
  indexLimit=80;
  dates=datesFor(orthographic?mappedWords:sourceRows());
  if (latest || !dates.includes(date)) date=dates.at(-1);
  selected=null;selectedIsland=0;$("query").value="";$("level-filter").value="";$("map-level").value="";
  chart.reset();refreshField();
}
function refreshField(preferNewest=true) {
  if (replay?.scope && !replay.scope.dates.includes(date)) replay.scope=null;
  if (continental && !replay?.scope) mappedWords=continentalWords(sourceRows(),atDate(sourceRows(),date));
  active=atDate(rows(),date);
  activeById=new Map(active.map(word=>[word.source_item_id,word]));
  if (!orthographic) subtopics=groupSubtopics(active,isBunpro(collection)?atlas().topics:topics);
  if (preferNewest || !active.includes(selected)) {
    selected=isBunpro(collection) ? (active.find(w=>w.studied_on===date) || active.at(-1)) : active.at(-1);
  }
  field=density(active,bandwidth(),undefined,continental);
  themeCache.clear();
  refreshTerrain();
}
function refreshTerrain() {
  if (replay?.scope && waterline!==replay.scope.waterline) {
    replay.scope=null;refreshField();return;
  }
  land=islands(field,waterline,gridWidth,continental);
  globe=null;selectedCell=-1;
  const namedRegions=isBunpro(collection) || continental || orthographic;
  regions=orthographic?spellingRegions(active,land,field):namedRegions?describeIslands(active,land,field,isBunpro(collection)?atlas().topics:topics):[];
  if (orthographic) subtopics=regions;
  visibleTopics=namedRegions?[]:topics.filter(topic=>land.ids[cell(topic)] && active.some(word=>land.ids[cell(word)]===land.ids[cell(topic)]
     && Math.hypot(word.x-topic.x,word.y-topic.y)<1.9));
  selectedIsland=0;
  selectedGroup=null;
  const previousDate=dates[dates.indexOf(date)-1];
  const previous=previousDate===undefined?null:islands(density(atDate(rows(),previousDate),bandwidth(),undefined,continental),waterline,gridWidth,continental);
  const worldChanges=coastChanges(land,previous);
  growth=replay?.scope ? coastChanges(land,previous,replay.scope.footprint) : worldChanges;
  renderPlayer();renderSurface();renderMarks();renderDetail();renderTimeline(worldChanges);
  const topicCount=continental?new Set(active.map(w=>w.continent)).size+" continents · ":orthographic?"spelling map · ":isBunpro(collection)?"":visibleTopics.length+(visibleTopics.length===1?" topic · ":" topics · ");
  $("map-totals").textContent=active.length.toLocaleString()+(active.length===1?" word · ":" words · ")+topicCount+land.count+(land.count===1?" island":" islands");
  $("area").textContent=isBunpro(collection) ? active.filter(w=>land.ids[cell(w)]).length.toLocaleString()+" words on land" : land.area.toFixed(2)+" h² of land";
  $("water").value=waterline;
  $("water-value").textContent=waterline.toFixed(2);
  $("empty-map").hidden=active.length!==0 || Boolean(replay);
  if (view==="index") renderIndex();
}
function legendSwatch(name,color,striped=false) {
  const item=element("span",name,"swatch");
  item.style.setProperty("--swatch",striped?"repeating-linear-gradient(135deg,"+color+" 0 3px,"+mixedStripe+" 3px 5px)":color);
  return item;
}
function renderSurface() {
  if (themeMode && !themeCache.has(themeMode)) {
    themeCache.set(themeMode,distributionMap(active,bandwidth(),continental,themeMode));
  }
  theme=themeCache.get(themeMode);
  flatChart=null;
  $("terrain-key").hidden=Boolean(theme || replay);$("theme-key").hidden=!theme;$("history-key").hidden=!replay;
  if (theme) {
    const stage=themeMode==="proficiency",scale=$("theme-scale");
    $("theme-title").textContent=stage?"Local mean stage":"Most common nearby JLPT level";
    scale.classList.toggle("stage-ramp",stage);
    scale.replaceChildren(...categories(themeMode).map(({name,color})=>legendSwatch(name,color)));
    const special=$("theme-special");
    special.replaceChildren(legendSwatch(stage?"No stage data":"Unranked",unknownColor));
    if (!stage) special.append(legendSwatch("Mixed",mixedColor,true));
    $("historical-stage").hidden=!stage || !isBunpro(collection) || date===dates.at(-1);
  }
  renderProjection();
}
function renderProjection(moving=false) {
  clearFade();
  const ocean=$("ocean"),viewport={w:ocean.clientWidth,h:ocean.clientHeight};
  const frame=chart.frame;
  if (!viewport.w || !viewport.h || !frame.w || !frame.h || view!=="atlas") return;
  if (!moving) {
    cancelAnimationFrame(cameraFrame);cameraFrame=0;clearTimeout(settleTimer);
  }
  const dpr=window.devicePixelRatio||1;
  const size=bufferSize(viewport,dpr);
  sizeCanvas($("word-ink"),size);
  surface=null;
  const newLand=replay && historySeries?.onStudyDate?growth.newLand:null;
  if (tilted) {
    if (continental && !globeOriented && selected?.continent) {
      faceWorldPoint(selected.continent);
      globeOriented=true;
    }
    globe??=globeMesh(field,waterline,slopeScale(),continental);
    const canvas=$("relief");
    sizeCanvas(canvas,bufferSize(viewport,dpr,moving?movingBudget:settledPixels));
    surface=drawGlobe(canvas,globe,{theme,newLand},facing,frame,viewport);
  } else {
    flatCenterX=worldPoint({x:viewport.w/2,y:0},frame).x;
    flatChart??=chartTerrain(field,land,waterline,visibleTopics,slopeScale(),theme,newLand,continental);
    sizeCanvas($("terrain"),size);paint($("terrain"),flatChart,frame,viewport);
  }
  chart.present();
  shownFrame=frame;shownViewport=viewport;
  projected=surface?new Map(active.map(w=>[w,surface.point(w)])):new Map();
  $("terrain").hidden=tilted;$("relief").hidden=!tilted;
  $("ocean").classList.toggle("relief-map",tilted);
  $("flat-view").setAttribute("aria-pressed",String(!tilted));
  $("relief-view").setAttribute("aria-pressed",String(tilted));
  $("turn-left").hidden=$("turn-right").hidden=!tilted;
}
function rotateGlobe(dx,dy) {
  if (!tilted) return;
  facing.x=((facing.x-dx*14/(2*Math.PI))%14+14)%14;
  facing.y=Math.max(0,Math.min(9,facing.y-dy*9/Math.PI));
  scheduleCamera();
}
function faceWorldPoint(point) {
  facing.x=point.x;facing.y=point.y;
}
function changeProjection(useRelief) {
  if (!field || useRelief===tilted) return;
  const frame=shownFrame??chart.frame,{zoom}=frame,ocean=$("ocean");
  const center=worldPoint({x:ocean.clientWidth/2,y:ocean.clientHeight/2},frame);
  const index=surface?.cellAt(center);
  let anchor=surface ? (index>=0?{x:(index%gridWidth)/scale,y:Math.floor(index/gridWidth)/scale}:null) : center;
  if (!$("inspector").hidden && !selectedGroup) {
    if (selectedIsland && selectedCell>=0) anchor={x:(selectedCell%gridWidth)/scale,y:Math.floor(selectedCell/gridWidth)/scale};
    else if (!selectedIsland && selected) anchor=selected;
  }
  tilted=useRelief;
  const panned=Math.abs(center.x-7)>.00001 || Math.abs(center.y-4.5)>.00001;
  if (tilted && anchor && (zoom>1 || panned)) {faceWorldPoint(anchor);globeOriented=true;}
  chart.setOrbit(tilted?rotateGlobe:null);
  if (zoom>1 && anchor) chart.center(tilted?{x:7,y:4.5}:anchor,zoom);
  renderProjection();
  renderMarks();
}
function members(id) { return active.filter(w=>land.ids[cell(w)]===id); }
function islandName(id) {
  if (!id) return "Open water";
  if (isBunpro(collection) || continental || orthographic) return regions.find(region=>region.id===id)?.ja || "Island";
  const names=visibleTopics.filter(t=>land.ids[cell(t)]===id).map(t=>t.ja);
  return names.join("・") || members(id).slice(0,2).map(w=>w.word).join("・") || "Island";
}
function selectWord(word, center=false) {
  pauseReplay();
  selected=word;selectedIsland=0;selectedGroup=null;$("inspector").hidden=false;renderDetail();
  const turn=tilted && (center || pointOf(word).visible===false);
  if (turn) faceWorldPoint(word);
  if (center) chart.center(tilted?{x:7,y:4.5}:word,Math.max(chart.zoom,isBunpro(collection)?4:wordDetailZoom));
  if (center || turn) renderProjection();
  renderMarks();
}
function selectIsland(id,index=-1) {
  if (!id) return;
  pauseReplay();
  selectedCell=land.ids[index]===id?index:-1;selectedIsland=id;selectedGroup=null;$("inspector").hidden=false;renderDetail();renderMarks();
}
function exploreSpelling(id,anchor) {
  if (tilted) faceWorldPoint(anchor);
  chart.center(tilted?{x:7,y:4.5}:anchor,Math.max(wordDetailZoom,chart.zoom));
  renderProjection();selectIsland(id,cell(anchor));
}
function selectContinent(continent) {
  pauseReplay();selectedIsland=0;selectedGroup={continent};$("inspector").hidden=false;
  renderDetail();renderMarks();
}
function selectSubtopic(subtopic,anchor=subtopic.anchors[0]) {
  pauseReplay();selectedIsland=0;selectedGroup={subtopic};$("inspector").hidden=false;
  if (tilted) faceWorldPoint(anchor);
  chart.center(tilted?{x:7,y:4.5}:anchor,Math.max(wordDetailZoom,chart.zoom));
  renderProjection();
  renderDetail();renderMarks();
}
function renderMarks() {
  const marks=$("marks");
  marks.replaceChildren();
  const local=isBunpro(collection);
  if (!shownFrame || view!=="atlas") return;
  const {w,h,zoom}=shownFrame;
  const islandLabels=local || orthographic;
  const labels=zoom>=subtopicZoom || continental?[]:islandLabels?spacedLabels(regions,w,h,zoom,pointOf,orthographic?1:3):visibleTopics;
  const focus=$("inspector").hidden || selectedIsland || selectedGroup ? null : selected;
  if (local) plotVocabulary($("word-ink"),active,focus,$("map-level").value,shownFrame,shownViewport,pointOf,themeMode);
  if (continental && zoom<subtopicZoom) {
    for (const continent of new Set(active.map(w=>w.continent))) {
      const point=pointOf(continent);
      if (point.visible===false) continue;
      const tag=button("",event=>{
        selectContinent(continent);
        if (!event.detail) $("close-notes").focus();
      },"place continent-place");
      tag.append(language(element("strong",continent.ja),"ja"),element("small",continent.en));
      tag.setAttribute("aria-label","Explore "+continent.en+" continent");
      position(tag,point.x,point.y);marks.append(tag);
      if (!tilted && zoom===1) {
        const margin=7*tag.offsetWidth/(w*zoom);
        position(tag,Math.max(flatCenterX-7+margin,Math.min(flatCenterX+7-margin,point.x)),point.y);
      }
    }
  }
  for (const topic of labels) {
    const point=pointOf(topic);
    if (point.visible===false) continue;
    const tag=button("",event=>{
      if (orthographic) exploreSpelling(topic.id,topic);else selectIsland(land.ids[cell(topic)],cell(topic));
      if (!event.detail) $("close-notes").focus();
    },"place");
    tag.append(language(element("strong",topic.ja),"ja"),element("small",topic.en));
    tag.title=[topic.en,topic.zh].filter(Boolean).join(" · ");
    tag.setAttribute("aria-label","Explore "+(orthographic?topic.ja+" spelling":topic.en)+" island");
    position(tag,point.x,surface?point.y:topic.labelY);
    if (local) tag.style.marginTop=(16/chart.zoom)+"px";
    marks.append(tag);
  }
  for (const word of local ? (focus?[focus]:[]) : active) {
    const point=pointOf(word);
    if (point.visible===false) continue;
    const id=land.ids[cell(word)];
    const pin=button("",event=>{
      selectWord(word);
      if (!event.detail) $("close-notes").focus();
    },"pin"+(!id?" wet":""));
    pin.classList.toggle("active",word===focus);
    if (themeMode) pin.style.setProperty("--pin-color",markerColor(word,themeMode));
    pin.classList.toggle("dimmed",Boolean($("map-level").value && word.jlpt!==$("map-level").value && word!==selected));
    pin.dataset.title=word.word;
    pin.title=[word.word,word.reading,word.en,word.zh_Hant,word.jlpt,themeMode==="proficiency" && stages[rankOf(word)]?.name].filter(Boolean).join(" · ");
    pin.setAttribute("aria-label",pin.title);
    position(pin,point.x,point.y);marks.append(pin);
  }
  renderZoomLabels();
}
const measureContext=document.createElement("canvas").getContext("2d");
measureContext.font='600 14px "Hiragino Sans", sans-serif';
function renderZoomLabels() {
  const layer=$("word-labels");layer.replaceChildren();
  if (!shownFrame || shownFrame.zoom<subtopicZoom || view!=="atlas") return;
  const rect=$("ocean").getBoundingClientRect(),occupied=[];
  for (const node of $("ocean").querySelectorAll(".map-furniture,.pin.active")) {
    if (!node.getClientRects().length) continue;
    const b=node.getBoundingClientRect(),pin=node.classList.contains("pin");
    const extra=pin?measureContext.measureText(node.dataset.title).width/2+8:0;
    occupied.push({l:b.left-rect.left-extra,r:b.right-rect.left+extra,t:b.top-rect.top-(pin?27:0),b:b.bottom-rect.top});
  }
  const level=$("map-level").value;
  const viewport={w:rect.width,h:rect.height};
  const preferred=orthographic?regions.find(r=>r.id===selectedIsland):selectedGroup?.subtopic;
  const groups=subtopicLabels(subtopics,pointOf,shownFrame,viewport,occupied,level,group=>
    Math.max(measureContext.measureText(group.ja).width,measureContext.measureText(group.en).width*.87),preferred);
  for (const {group,anchor,l,r,t} of groups) {
    const node=button("",event=>{
      if (orthographic) exploreSpelling(group.id,anchor);
      else selectSubtopic(group,anchor);
      if (!event.detail) $("close-notes").focus();
    },"subtopic-label");
    node.append(language(element("strong",group.ja),"ja"));
    if (group.en) node.append(element("small",group.en));
    node.setAttribute("aria-label",orthographic?"Explore "+group.ja+" spelling island":"Explore "+(group.en || group.ja)+" subtopic");
    if (group===preferred) node.setAttribute("aria-current","location");
    node.title=[group.continent?.en,group.ja,group.en,group.zh].filter(Boolean).join(" · ");
    node.style.left=l+"px";node.style.top=t+"px";node.style.width=(r-l)+"px";
    layer.append(node);
  }
  const words=active.filter(w=>(w!==selected || $("inspector").hidden || selectedIsland || selectedGroup) && (!level || w.jlpt===level));
  const labels=wordLabels(words,pointOf,shownFrame,viewport,occupied,s=>measureContext.measureText(s).width,groups.length>0);
  for (const {word,l,r,t} of labels) {
    const node=language(button(word.word,event=>{
      selectWord(word);
      if (!event.detail) $("close-notes").focus();
    },"word-label"),"ja");
    node.style.left=l+"px";node.style.top=t+"px";node.style.width=(r-l)+"px";
    if (themeMode) node.style.setProperty("--label-edge",markerColor(word,themeMode));
    node.title=[word.word,word.reading,word.en,themeMode==="jlpt"?word.jlpt:word.srs_stage].filter(Boolean).join(" · ");
    layer.append(node);
  }
}
$("ocean").addEventListener("click",event=>{
  if (event.target!==$("ocean") && event.target!==$("plane") && event.target!==$("marks")) return;
  if (!shownFrame) return;
  const rect=$("ocean").getBoundingClientRect();
  const screen={x:event.clientX-rect.left,y:event.clientY-rect.top};
  const point=worldPoint(screen,shownFrame);
  if (isBunpro(collection)) {
    let nearest=null,best=Math.max(event.pointerType==="touch"?9:4,dotRadius(shownFrame,Boolean(themeMode))+1);
    for (const word of active) {
      const p=pointOf(word);
      if (p.visible===false) continue;
      const dot=screenPoint(p,shownFrame);
      const distance=Math.hypot(dot.x-screen.x,dot.y-screen.y);
      if (distance<=best) {best=distance;nearest=word;}
    }
    if (nearest) {selectWord(nearest);return;}
  }
  const index=surface?surface.cellAt(point):coastCell(field,waterline,{x:wrapWorldX(point.x),y:point.y});
  selectIsland(land.ids[index],index);

});
function tags(words,center=false) {
  const holder=element("div",undefined,"tags");
  for (const word of words) holder.append(language(button(word.word,()=>selectWord(word,center)),"ja"));
  return holder;
}
function renderDetail() {
  const host=$("word-detail");host.replaceChildren();
  function localNote(index,location="") {
    if (!theme || index<0 || !land.ids[index]) return;
    const {label,shares}=localDistribution(theme,index);
    const block=element("section",undefined,"distribution-note");
    if (location) block.append(element("small",location));
    block.append(element("strong",label));
    if (shares.length) {
      block.append(element("small","Distance-weighted shares"));
      const list=element("dl",undefined,"shares");
      for (const [k,{name,share}] of shares.entries()) {
        const fraction=share*100;
        const term=element("dt");term.append(legendSwatch(name,categories(themeMode)[k].color));list.append(term);
        list.append(element("dd",fraction>0 && fraction<.1?"<0.1%":Number(fraction.toFixed(1))+"%"));
      }
      block.append(list);
    }
    host.append(block);
  }
  function groupNote(words,anchor) {
    if (!theme) return;
    let closest=null,best=Infinity;
    for (const word of words) {
      if (!land.ids[cell(word)]) continue;
      const distance=continental?surfaceDistance(word,anchor):Math.hypot(word.x-anchor.x,word.y-anchor.y);
      if (distance<best) {closest=word;best=distance;}
    }
    if (closest) localNote(cell(closest),"Near "+closest.word);
  }
  function stageDate() {
    if (themeMode==="proficiency" && isBunpro(collection)) host.append(element("small","Stages from the latest Bunpro import.","bunpro-meta"));
  }
  if (selectedGroup?.subtopic) {
    const {ja,en,zh,continent,words}=selectedGroup.subtopic;
    host.append(element("span","Subtopic","kicker"),language(element("h3",ja,"headword"),"ja"),
      element("p",[en,words.length+" studied "+(words.length===1?"word":"words")].filter(Boolean).join(" · "),"kana"));
    if (zh) host.append(language(element("p",zh,"kana"),"zh-Hant"));
    if (continent) host.append(button(continent.en+" continent",()=>selectContinent(continent),"edit-link"));
    groupNote(words,selectedGroup.subtopic.anchors[0]);stageDate();
    const list=tags(words,true);list.classList.add("island-words");host.append(list);
    return;
  }
  if (selectedGroup?.continent) {
    const {continent}=selectedGroup;
    const words=active.filter(w=>w.continent===continent);
    host.append(element("span","Continent","kicker"),language(element("h3",continent.ja,"headword"),"ja"),
      element("p",continent.en+" · "+words.length+" words","kana"));
    groupNote(words,continent);stageDate();
    const topicList=element("div",undefined,"tags");
    for (const group of subtopics.filter(group=>group.continent===continent)) {
      topicList.append(button((group.en || group.ja)+" · "+group.words.length,()=>selectSubtopic(group)));
    }
    host.append(element("p","Subtopics","kicker"),topicList);
    const counts=new Map();
    for (const word of words) {
      const id=land.ids[cell(word)];
      if (id) counts.set(id,(counts.get(id)||0)+1);
    }
    const list=element("div",undefined,"tags island-words");
    for (const [id,count] of [...counts].sort((a,b)=>b[1]-a[1])) list.append(button(islandName(id)+" · "+count,()=>selectIsland(id)));
    if (counts.size) host.append(element("p","Islands","kicker"),list);
    return;
  }
  if (selectedIsland) {
    const words=members(selectedIsland);
    host.append(element("span","Connected land","kicker"),language(element("h3",islandName(selectedIsland),"headword"),"ja"),
      element("p",words.length+" studied words","kana"));
    if (orthographic) {
      const region=regions.find(r=>r.id===selectedIsland);
      if (region) host.append(language(element("p",region.examples.join(" · "),"kana"),"ja"));
    }
    // Label clicks use their summit; a shoreline click keeps the exact picked cell.
    const index=selectedCell>=0?selectedCell:words.length?cell(words[0]):-1;
    localNote(index);
    stageDate();
    host.append(button("Replay this island",()=>focusIslandHistory(selectedIsland),"replay-island"));
    const list=tags(words,orthographic);list.classList.add("island-words");host.append(list);
    return;
  }
  if (!selected) {
    host.append(element("h3","No word selected"),element("p","Select a word on the map to read its entry.","empty"));return;
  }
  const word=selected, id=land.ids[cell(word)];
  const head=element("div",undefined,"detail-head");
  head.append(element("span","Selected word","kicker"),element("span",word.jlpt || "Unranked","chip"));
  const gloss=element("dl",undefined,"gloss");
  gloss.append(element("dt","English"),element("dd",word.en),language(element("dt","繁體中文"),"zh-Hant"),language(element("dd",word.zh_Hant),"zh-Hant"));
  host.append(head,language(element("h3",word.word,"headword"),"ja"),language(element("p",word.reading,"kana"),"ja"),gloss);
  if (isBunpro(collection)) {
    const stage=stages[rankOf(word)]?.name ?? "Stage unavailable";
    host.append(element("p","Bunpro · "+stage+" · "+(word.studied_on?"First studied "+word.studied_on:"Starting collection"),"bunpro-meta"));
  }
  if (themeMode==="proficiency" && !isBunpro(collection)) host.append(element("p",stages[rankOf(word)]?.name??"No stage data","bunpro-meta"));
  if (id) localNote(cell(word));
  stageDate();
  if (orthographic && word.aliases?.length) host.append(language(element("p","Also written "+word.aliases.join(" · "),"kana"),"ja"));
  if (orthographic && word.spellingNeighbors.length) {
    const order=new Map(word.spellingNeighbors.map((id,i)=>[id,i]));
    const near=active.filter(w=>order.has(w.spellingId)).sort((a,b)=>order.get(a.spellingId)-order.get(b.spellingId));
    if (near.length) host.append(element("span","Similar spellings","kicker"),tags(near.slice(0,4),true));
  }
  if (word.continent) host.append(button(word.continent.en+" continent",()=>selectContinent(word.continent),"edit-link"));
  if (continental && isBunpro(collection)) {
    const neighbors=collection==="bunpro-mine"?nearestMeanings(word,activeById):meaningNeighbors(word,activeById);
    if (neighbors.length) {
      const section=element("section",undefined,"related meaning-neighbors");
      section.append(element("span","Closest meanings","kicker"));
      if (word.semantic) section.append(element("p","Cosine distance · smaller is closer"));
      const list=element("ol");
      for (const {word:other,distance} of neighbors) {
        const item=element("li"),jump=button("",()=>selectWord(other,true));
        jump.append(language(element("strong",other.word),"ja"),element("span",other.en));
        if (Number.isFinite(distance)) jump.append(element("small",distance.toFixed(3)));
        item.append(jump);list.append(item);
      }
      section.append(list);host.append(section);
    }
  }
  const near=element("div",undefined,"related");
  near.append(element("span",id?"On this island":"Below waterline","kicker"));
  if (id) {
    const group=members(id);
    near.append(element("p",islandName(id)+" · "+group.length+" words"));
    const distance=continental?w=>surfaceDistance(w,word):w=>Math.hypot(w.x-word.x,w.y-word.y);
    const neighbors=group.filter(w=>w!==word).sort((a,b)=>distance(a)-distance(b));
    if (!continental && !orthographic && word.neighbors) {
      const semanticOrder=new Map(word.neighbors.map((id,i)=>[id,i]));
      neighbors.sort((a,b)=>(semanticOrder.get(a.source_item_id)??Infinity)-(semanticOrder.get(b.source_item_id)??Infinity));
    }
    const options=tags(neighbors.slice(0,3));
    if (group.length>4) options.append(button("+"+(group.length-4),()=>selectIsland(id)));
    near.append(options);
  } else near.append(element("p","This word is visible before land emerges."));
  host.append(near);
  if (collection==="personal") host.append(button("Edit entry",()=>wordForm(word),"edit-link"));
}
function renderTimeline(changes) {
  const host=$("timeline");host.replaceChildren();
  if (dates.length>8) {
    const value=dates.indexOf(date);
    const scrub=element("input",undefined,"date-range");
    scrub.type="range";scrub.min=0;scrub.max=dates.length-1;scrub.value=value;
    scrub.setAttribute("aria-label","Study snapshot");scrub.setAttribute("aria-valuetext",date||"Starting collection");
    scrub.oninput=()=>{$("date-info").textContent=dates[Number(scrub.value)]||"Starting collection";};
    scrub.onchange=()=>{date=dates[Number(scrub.value)];refreshField();host.querySelector("input")?.focus();};
    const step=(label,delta)=>{
      const control=button(label,()=>{date=dates[value+delta];refreshField();});
      control.disabled=value+delta<0 || value+delta===dates.length;
      return control;
    };
    host.append(step("Earlier",-1),scrub,step("Later",1));
  } else for (const point of dates) {
    const node=button(dateLabel(point),()=>{
      date=point;selectedIsland=0;refreshField();
    });
    node.setAttribute("aria-pressed",String(date===point));if (point) node.title=point;host.append(node);
  }
  $("date-info").textContent=date || "Starting collection";
  const priorDate=dates[dates.indexOf(date)-1];
  const added=priorDate===undefined?active:active.filter(w=>w.studied_on===date);
  let change=date ? (added.length>3?added.length+" words including ":"")+added.map(w=>w.word).slice(0,3).join("・")+" studied" : active.length+" words in the starting collection";
  if (changes.joins.length) change+=" · "+islandName(changes.joins[0])+" joined";
  $("change").textContent=change+".";
}

function clearFade() {
  fade?.cancel();fade=null;$("previous-surface").hidden=true;
}
function captureSurface() {
  clearFade();
  const overlay=$("previous-surface"),source=tilted?$("relief"):$("terrain");
  sizeCanvas(overlay,{w:source.width,h:source.height});
  const ctx=overlay.getContext("2d");
  ctx.clearRect(0,0,overlay.width,overlay.height);ctx.drawImage(source,0,0);
}
function pauseReplay() {
  cancelHistoryHover();
  if (!replay) return;
  clearTimeout(replay.timer);replay.timer=0;
  updatePlayButton();
}
function replayDates() {return replay.scope?.dates??dates;}
function lastHistoryIndex() {return replayDates().length-1;}
function updatePlayButton() {
  const atEnd=date===replayDates().at(-1);
  $("history-play").textContent=replay.timer?"Pause":atEnd && lastHistoryIndex()>0?"Replay":"Play";
}
function drawHistoryMarks() {
  const {stops,calendar}=historySeries,marks=$("history-marks"),menu=$("history-milestones");
  const maximum=stops.reduce((n,stop)=>Math.max(n,stop.added),1);
  historySeries.dots=[];
  marks.replaceChildren();menu.replaceChildren(new Option("Milestones",""));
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
      menu.add(new Option(historyDate(stop.date)+" · "+stop.milestones.join(" · "),i));
    }
    marks.append(mark);
  }
  menu.disabled=menu.options.length===1;
}
function drawHistoryTicks() {
  if (!historySeries) return;
  const host=$("history-ticks"),calendar=historySeries.calendar;
  if (!calendar.end) {host.replaceChildren(element("span","No dated studies","no-history-dates"));return;}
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
new ResizeObserver(()=>{if (historySeries) {drawHistoryTicks();positionHistoryCursor();}}).observe($("history-chart"));
function positionHistoryCursor() {
  const {cursor,calendar}=historySeries,ratio=cursor/Math.max(1,calendar.end),chart=$("history-chart");
  $("history-cursor").hidden=!cursor;
  $("history-cursor").style.left=100*ratio+"%";
  $("history-player").style.setProperty("--callout-x",(chart.offsetLeft+ratio*chart.clientWidth)+"px");
}
function loadHistorySeries() {
  const stopsAt=replayDates();
  if (historySeries?.dates===stopsAt && historySeries.waterline===waterline) return;
  coastWorker?.terminate();coastWorker=null;
  const footprint=replay.scope?.footprint;
  const words=(footprint || orthographic)?rows():sourceRows();
  const members=footprint?words.filter(w=>footprint[cell(w)]):words;
  const stops=studyHistory(members,stopsAt);
  const calendar=historyCalendar(stopsAt);
  const series={dates:stopsAt,stops,waterline,calendar,cursor:calendar.offsets[stopsAt.indexOf(date)]};
  historySeries=series;
  drawHistoryMarks();drawHistoryTicks();
  if (stops.length===1) return;
  const worker=new Worker(new URL("./history-worker.js",import.meta.url),{type:"module"});
  coastWorker=worker;
  worker.onmessage=({data})=>{
    if (series!==historySeries) return;
    worker.terminate();coastWorker=null;
    if (!data.length) return;
    for (const event of data) stops[stopsAt.indexOf(event.date)].milestones.push(event.label);
    drawHistoryMarks();showHistoryActivity(stopsAt.indexOf(date));
  };
  worker.postMessage({words,dates:stopsAt,worldDates:dates,bandwidth:bandwidth(),waterline,continental,footprint});
}
function showHistoryActivity(index) {
  const {stops,cursor,calendar}=historySeries,{added,total,milestones}=stops[index];
  const onStudyDate=cursor===calendar.offsets[index];
  historySeries.onStudyDate=onStudyDate;
  const amount=(n,s)=>n.toLocaleString()+" "+s+(n===1?"":"s");
  $("history-marks").querySelector(".current")?.classList.remove("current");
  if (onStudyDate) $("history-marks").children[index].classList.add("current");
  $("history-date").textContent=$("history-callout-date").textContent=historyDate(calendar.dateAt(cursor));
  $("history-totals").textContent=amount(total,"word")+" · "+amount(growth.count,"island");
  const events=date?[amount(added,"new word")]:[lastHistoryIndex()?"Words without a first-study date":"No dated studies in this history"];
  if (growth.emerged) events.push(amount(growth.emerged,"island")+" emerged");
  if (growth.joins.length) events.push(amount(growth.joins.length,"join"));
  $("history-change").textContent=onStudyDate?events.concat(milestones).join(" · "):"0 new words on this day";
  $("history-scrub").max=calendar.end;$("history-scrub").value=cursor;
  $("history-scrub").setAttribute("aria-valuetext",$("history-date").textContent);
  $("history-start").setAttribute("aria-pressed",String(!cursor));
  positionHistoryCursor();
}
function renderPlayer() {
  cancelHistoryHover();
  $("history-player").hidden=!replay;
  $("ocean").classList.toggle("history-map",Boolean(replay));
  if (!replay) {
    coastWorker?.terminate();coastWorker=null;historySeries=null;
    return;
  }
  loadHistorySeries();
  const {scope}=replay, index=replayDates().indexOf(date),end=lastHistoryIndex();
  $("history-scope").textContent=scope?scope.name+" · Island history":"World history";
  $("whole-history").hidden=!scope;
  if (historySeries.calendar.snapshot(historySeries.cursor)!==index) historySeries.cursor=historySeries.calendar.offsets[index];
  showHistoryActivity(index);
  $("history-prev").disabled=index===0;$("history-next").disabled=index===end;
  $("history-play").disabled=$("history-scrub").disabled=$("history-speed").disabled=!end;
  updatePlayButton();
}
function enterHistory(scope=null,startDate="") {
  const returnDate=replay?.returnDate??date;
  pauseReplay();replay={scope,returnDate,timer:0};themeMode=null;
  $("color-mode").value="history";$("inspector").hidden=true;
  date=startDate;refreshField();
}
function focusIslandHistory(id) {
  const footprint=Uint8Array.from(land.ids,component=>Number(component===id));
  const localDates=datesFor(active.filter(word=>reachesFootprint(word,footprint,bandwidth(),continental)));
  if (localDates.at(-1)!==date) localDates.push(date);
  const scope={footprint,dates:localDates,waterline,name:islandName(id)};
  let islandCenterX=7;
  if (tilted || continental) {
    let cos=0,sin=0,sumY=0,count=0;
    footprint.forEach((inside,i)=>{
      if (!inside || i%gridWidth===gridWidth-1) return;
      const angle=((i%gridWidth)/scale-7)*Math.PI/7;
      cos+=Math.cos(angle);sin+=Math.sin(angle);sumY+=Math.floor(i/gridWidth)/scale;count++;
    });
    islandCenterX=7+7*Math.atan2(sin,cos)/Math.PI;
    if (tilted) {faceWorldPoint({x:islandCenterX,y:sumY/count});renderProjection();}
  }
  let left=Infinity,right=-Infinity,top=9,bottom=0;
  for (let i=0;i<footprint.length;i++) {
    if (!footprint[i]) continue;
    const world={x:(i%gridWidth)/scale,y:Math.floor(i/gridWidth)/scale};
    if (continental && !tilted) world.x=nearestWorldX(world.x,islandCenterX);
    const p=surface?surface.point(world):world;
    left=Math.min(left,p.x);right=Math.max(right,p.x);top=Math.min(top,p.y);bottom=Math.max(bottom,p.y);
  }
  const zoom=Math.min(isBunpro(collection)?8:3.5,10/Math.max(.1,right-left),5.2/Math.max(.1,bottom-top));
  chart.center({x:(left+right)/2,y:(top+bottom)/2},Math.max(1,zoom));
  enterHistory(scope);
}
function showHistoryDate(index,animate=false,day=historySeries.calendar.offsets[index]) {
  if (!replay || index<0 || index>lastHistoryIndex()) return;
  const transition=animate && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (transition) captureSurface();
  historySeries.cursor=day;
  date=replayDates()[index];$("inspector").hidden=true;refreshField();
  if (transition) {
    const overlay=$("previous-surface");overlay.hidden=false;
    fade=overlay.animate([{opacity:1},{opacity:0}],{duration:360/Number($("history-speed").value),easing:"ease-out"});
    fade.onfinish=()=>{overlay.hidden=true;fade=null;};
  }
}
function scheduleDate() {
  if (date===replayDates().at(-1)) {pauseReplay();return;}
  replay.timer=setTimeout(()=>{
    showHistoryDate(replayDates().indexOf(date)+1,true);
    scheduleDate();
  },1250/Number($("history-speed").value));
  updatePlayButton();
}
$("history-play").onclick=()=>{
  cancelHistoryHover();
  if (replay.timer) {pauseReplay();return;}
  if (date===replayDates().at(-1)) showHistoryDate(0);
  scheduleDate();
};
function seekDate(index) {
  if (replay && index>=0 && index<=lastHistoryIndex()) seekCalendarDay(historySeries.calendar.offsets[index]);
}
function seekCalendarDay(day) {
  pauseReplay();clearFade();
  const series=historySeries;
  if (!series || series.cursor===day) return;
  const index=series.calendar.snapshot(day);
  if (replayDates()[index]!==date) {showHistoryDate(index,false,day);return;}
  const wasStudyDate=series.onStudyDate;
  series.cursor=day;showHistoryActivity(index);
  if (wasStudyDate!==series.onStudyDate) {flatChart=null;renderProjection();renderMarks();}
}
$("history-start").onclick=()=>seekDate(0);
$("history-prev").onclick=()=>seekDate(replayDates().indexOf(date)-Number(historySeries.onStudyDate));
$("history-next").onclick=()=>seekDate(replayDates().indexOf(date)+1);
$("history-milestones").onchange=event=>{
  if (event.target.value==="") return;
  seekDate(Number(event.target.value));event.target.value="";
};
const cancelHistoryHover=bindHistorySlider($("history-scrub"),()=>{
  if (replay?.timer) pauseReplay();
  if (fade) clearFade();
},seekCalendarDay,(event,day,rect)=>{
  // A dot and the calendar ticks beneath it share a date. Between dots,
  // the lower ruler always allows exact day-by-day selection.
  if (Math.abs(event.clientY-rect.top-13)>8) return Math.max(1,day);
  const {dots,calendar}=historySeries,thumb=parseFloat(getComputedStyle($("history-scrub")).getPropertyValue("--history-thumb"));
  let best=Infinity,hit=null;
  for (const dot of dots) {
    const x=rect.left+thumb/2+dot.day/calendar.end*(rect.width-thumb);
    const distance=Math.hypot(event.clientX-x,event.clientY-rect.top-13);
    if (distance>dot.radius || (hit?.milestone && !dot.milestone)) continue;
    if (distance<best || (dot.milestone && !hit?.milestone)) {best=distance;hit=dot;}
  }
  return hit?.day??Math.max(1,day);
});
$("history-speed").onchange=()=>{cancelHistoryHover();if (replay.timer) {pauseReplay();scheduleDate();}};
// A new interaction takes precedence over a hover frame that has yet to paint.
$("ocean").addEventListener("pointerdown",cancelHistoryHover,true);
$("ocean").addEventListener("keydown",cancelHistoryHover,true);
$("whole-history").onclick=()=>{pauseReplay();replay.scope=null;chart.reset();refreshField();};
document.addEventListener("visibilitychange",()=>{if (document.hidden) pauseReplay();});

function go(next, push=true) {
  if (next!=="atlas") pauseReplay();
  view=next;
  $("atlas").hidden=next!=="atlas";$("index-view").hidden=next!=="index";
  $("settings-view").hidden=next!=="settings";
  for (const [id,page] of [["nav-map","atlas"],["nav-words","index"],["nav-settings","settings"]]) {
    if (next===page) $(id).setAttribute("aria-current","page");
    else $(id).removeAttribute("aria-current");
  }
  const hash=next==="index"?"#vocabulary":"#"+next;
  if (push && location.hash!==hash) history.pushState(null,"",hash);
  document.title=({index:"Vocabulary",settings:"Settings",atlas:"Atlas"})[next]+" · Kotoba Islands";
  window.scrollTo(0,0);
  if (next==="index") renderIndex();
  if (next==="atlas" && land) {renderProjection();renderMarks();}
}
function route() {go(location.hash==="#settings"?"settings":location.hash==="#vocabulary"?"index":"atlas",false);}
window.addEventListener("hashchange",route);
function openRecord(word) {
  if (word.reason==="Awaiting placement") {
    setCollection(collection,false,spellingVersion);
    $("notice").textContent=word.word+" is awaiting a meaning position. It appears on Orthographic islands.";
    word=rows().find(w=>w.source_item_id===word.source_item_id)??word;
  }
  if (word.status!=="studied" || !placed(word)) {wordForm(word);return;}
  if (word.studied_on && word.studied_on>date) {
    date=word.studied_on;
    if (replay?.scope && !replay.scope.dates.includes(date)) replay.scope=null;
    refreshField();
    word=rows().find(w=>word.source_item_id?w.source_item_id===word.source_item_id:key(w)===key(word))??word;
  }
  go("atlas");selectWord(word,true);
}
function renderIndex() {
  const level=$("level-filter").value, query=$("query").value;
  const results=indexRows().filter(w=>(searchable(w,query) || w.aliases?.some(alias=>fold(alias).includes(fold(query)))) && (!level || level===w.jlpt));
  $("result-count").textContent=results.length+" of "+indexRows().length+" entries";
  const list=$("word-list");list.replaceChildren();
  for (const word of results.slice(0,indexLimit)) {
    const row=button("",()=>openRecord(word),"word-row");
    row.append(language(element("span",word.word,"jp"),"ja"),language(element("span",word.reading,"reading"),"ja"),
      element("span",word.en || word.reason,"meaning"),language(element("span",word.zh_Hant,"translation"),"zh-Hant"),
      element("span",word.status==="studied"?word.jlpt:word.status==="saved"?"Saved":"Needs review","chip"));
    list.append(row);
  }
  if (results.length>indexLimit) list.append(button("Show more words",()=>{indexLimit+=100;renderIndex();}));
  if (!results.length) list.append(element("p",rows().length?"No matching words.":"Add a word or import a vocabulary list to start your collection.","empty"));
}
$("collection").onchange=()=>setCollection($("collection").value);
$("geography").onchange=()=>setCollection(collection,false,$("geography").value);
$("water").oninput=()=>{waterline=Number($("water").value);refreshTerrain();};
$("reset").onclick=()=>{waterline=defaultWaterline(collection);refreshTerrain();};
$("nav-map").onclick=$("return-map").onclick=()=>go("atlas");
$("open-map-history").onclick=()=>{enterHistory(null,date);go("atlas");$("history-scrub").focus();};
$("nav-settings").onclick=()=>go("settings");
$("nav-words").onclick=()=>go("index");
$("flat-view").onclick=()=>changeProjection(false);
$("relief-view").onclick=()=>changeProjection(true);
$("turn-left").onclick=()=>rotateGlobe(Math.PI/6,0);
$("turn-right").onclick=()=>rotateGlobe(-Math.PI/6,0);
$("ocean").addEventListener("keydown",event=>{
  if (event.target!==$("ocean")) return;
  const turns={ArrowLeft:[1,0],ArrowRight:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
  const turn=turns[event.key];
  if (!turn) return;
  event.preventDefault();
  if (tilted) rotateGlobe(turn[0]*Math.PI/8,turn[1]*Math.PI/8);
  else chart.panBy(turn[0]*80,turn[1]*80);
});
$("color-mode").onchange=()=>{
  if ($("color-mode").value==="history") {enterHistory();return;}
  const restore=replay?.returnDate;
  pauseReplay();
  replay=null;
  themeMode=$("color-mode").value==="terrain"?null:$("color-mode").value;
  if (restore!==undefined) {
    date=restore;$("inspector").hidden=true;refreshField();
  } else {renderSurface();renderDetail();renderMarks();}
};
function closeNotes() {
  $("inspector").hidden=true;selectedIsland=0;selectedGroup=null;renderMarks();
  $("zoom-in").focus();
}
$("close-notes").onclick=closeNotes;
$("query").oninput=$("level-filter").onchange=renderIndex;
for (const level of levels) {
  $("level-filter").add(new Option(level,level));
  $("map-level").add(new Option(level,level));
}
$("map-level").onchange=renderMarks;
function modal(title) {
  pauseReplay();
  $("modal-title").textContent=title;$("modal-body").replaceChildren();
  if (!$("modal").open) $("modal").showModal();
  return $("modal-body");
}
$("modal").setAttribute("aria-labelledby","modal-title");
$("close-modal").onclick=()=>$("modal").close();
$("guide").onclick=()=>{
  const host=modal("Reading the atlas");
  for (const p of [
    "Each studied word adds a hill at its meaning. Nearby words raise the same ground. A land bridge appears when the ground between two hills reaches the waterline.",
    "Step through the sample timeline to see 駅そば connect Rail and Meals. Raise the waterline to 2.30 to see them separate again. Select a marker for its meanings or a place name for all words on that island.",
    "The 2D chart wraps around the world at every zoom. Scroll sideways or use Shift + wheel to travel west or east for as many laps as you like. You can also drag the chart or focus it and use the arrow keys. Fit world returns to the starting view.",
    "Zoom in once to see named subtopics such as Food or Family. Select a subtopic to explore its studied words, or keep zooming for more Japanese headwords.",
    "In History, hover along the calendar at the bottom of the map, or tap or drag on a touchscreen. Each dot marks a study day. Larger dots mean more new words. Gold-ringed dots mark milestones such as reaching 100 words or the first island join. Between study days, the map shows the vocabulary you had by that date. Choose Replay this island in field notes to follow one coastline.",
    "Semantic continents group Bunpro words by their English definitions. Related groups pull closer across the globe. Select a word for its eight closest meanings and their cosine distances, including matches on other continents. Map distances approximate those relationships.",
    "Choose Orthographic islands in Settings to group words by written kanji and kana sequences. Select an island to see its shared spelling and examples.",
    "Proficiency colors nearby Beginner words blue and Master words red. Select land for the local mean stage and the share at each stage. Past dates use stages from the latest Bunpro import.",
    "Switch to JLPT difficulty at the same spot. The most common nearby level colors the land from light N5 to dark N1. Stripes mark a tie. A word marker shows its own level.",
    "The sample uses 19 words with illustrated positions and topic names. My collection stays in this browser. Words outside the small reference vocabulary wait in review until their position is available.",
    "JLPT chips are study estimates. Land area is measured in squared kernel bandwidths (h²).",
  ]) host.append(element("p",p));
};
function formField(name, title, type="text") {
  const label=element("label",title);
  const input=element("input");input.name=name;input.type=type;input.autocomplete="off";
  label.append(input);return label;
}
function dropdown(name,title,options) {
  const label=element("label",title),select=element("select");select.name=name;
  for (const option of options) select.add(new Option(option,option));
  label.append(select);return label;
}
function wordForm(original=null) {
  if (original && collection==="personal") original=personal.find(w=>key(w)===key(original))??original;
  const host=modal(original?"Review word":"Add a word");
  host.append(element("p","Save to My collection on this device."));
  const form=element("form"), choices=element("div",undefined,"choices"), hint=element("small");
  const headword=formField("word","Japanese word or kana");headword.lastChild.required=true;
  form.append(headword,choices,formField("reading","Reading"),formField("en","English meaning"),formField("zh_Hant","Traditional Chinese"));
  const pair=element("div",undefined,"pair");
  pair.append(dropdown("jlpt","JLPT level",["Unranked",...levels.slice(0,5)]),dropdown("status","Study status",["studied","saved"]));
  form.append(pair,formField("studied_on","Study date (optional)","date"),hint);
  if (!original) form.elements.studied_on.value=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
  function fill(word) {
    for (const name of ["word","reading","en","zh_Hant","jlpt"]) form.elements[name].value=word[name] || "";
    choices.replaceChildren();updateHint();
  }
  function updateHint() {
    const raw=Object.fromEntries(new FormData(form));
    const result=prepare(raw);
    hint.textContent=!raw.word?"Look up a word in the reference vocabulary, or enter its meanings below.":
      result.state==="ready" ? "Reference position available. "+(raw.studied_on?"":"A blank date puts studied words in the starting collection.") :
      result.reason || "Needs review";
  }
  headword.lastChild.oninput=()=>{
    choices.replaceChildren();
    const value=fold(form.elements.word.value);
    if (value) for (const w of reference.filter(w=>[w.word,w.reading].some(f=>fold(f).startsWith(value))).slice(0,7)) {
      choices.append(button(w.word+" · "+w.en,()=>fill(w)));
    }
  };
  form.oninput=updateHint;
  const actions=element("div",undefined,"form-actions"), save=element("button","Save word","primary");
  save.type="submit";actions.append(save);form.append(actions);host.append(form);
  if (original) {
    const remove=button("Remove word",async()=>{
      try {
        const batch=await changeCollection(existing=>{
          const current=existing.find(w=>key(w)===key(original));
          if (JSON.stringify(current)!==JSON.stringify(original)) throw Error("The entry changed. Open it again before removing it.");
          return {words:existing.filter(w=>key(w)!==key(original))};
        });
        $("modal").close();setCollection("personal");showChange(original.word+" removed.",batch);
      } catch (err) {hint.textContent=err.message;}
    });
    actions.append(remove);
    fill(original);form.elements.status.value=original.intended_status || original.status;
    form.elements.studied_on.value=original.studied_on || "";
  }
  updateHint();
  form.onsubmit=async e=>{
    e.preventDefault();
    const raw=Object.fromEntries(new FormData(form));
    const prepared=prepare(raw);
    if (!prepared.word) {hint.textContent=prepared.reason;return;}
    try {
      const result=await changeCollection(existing=>{
        if (!original) return preview([raw],existing);
        const old=existing.find(w=>key(w)===key(original));
        if (!old || JSON.stringify(old)!==JSON.stringify(original)) throw Error("This entry changed in another tab. Reopen it before saving.");
        return preview([raw],existing.filter(w=>key(w)!==key(original)));
      });
      $("modal").close();
      setCollection("personal");const stored=rows().find(w=>key(w)===key(prepared.word));
      if (stored.status==="studied" && placed(stored)) {go("atlas");selectWord(stored);}
      else go("index");
      showChange(result.outcomes[0].state==="duplicate"?"This word is already in My collection.":
        stored.status==="review"?stored.word+" saved for review. "+stored.reason+".":stored.word+" saved to My collection.",result);
    } catch (err) {hint.textContent=err.message;}
  };
  form.elements.word.focus();
}
$("add").onclick=$("empty-add").onclick=()=>wordForm();

$("import-open").onclick=()=>{
  const host=modal("Import vocabulary");
  host.append(element("p","Import a CSV, TSV or pasted word list into My collection. Undated studied words enter the starting collection."));
  const label=element("label","File"), file=element("input");
  file.type="file";file.accept=".csv,.tsv,.txt,text/plain,text/csv";label.append(file);
  const pasteLabel=element("label","Or paste words"), area=element("textarea");
  area.placeholder="word,reading,en,zh_Hant,jlpt,status,studied_on";pasteLabel.append(area);
  const status=element("p"), details=element("div"), actions=element("div",undefined,"form-actions");
  let inputs=null, previewVersion=null;
  function invalidate() {inputs=null;commit.disabled=true;status.textContent="";details.replaceChildren();}
  const inspect=button("Preview",()=>{
    invalidate();
    try {
      inputs=parseTable(area.value);
      const existing=readCollection();
      previewVersion=JSON.stringify(existing);
      const {outcomes}=preview(inputs,existing);
      const names={ready:"ready",updated:"updated",duplicate:"already here",review:"need review",excluded:"excluded"};
      status.textContent=Object.entries(names).map(([k,v])=>[outcomes.filter(o=>o.state===k).length,v]).filter(([n])=>n).map(pair=>pair.join(" ")).join(" · ") || "No rows found.";
      outcomes.forEach((o,i)=>{if (o.reason) details.append(element("small","Record "+(i+1)+" · "+o.reason));});
      commit.disabled=!outcomes.some(o=>["ready","updated","review"].includes(o.state));
    } catch (err) {status.textContent=err.message;}
  }), commit=button("Import",async()=>{
    if (!inputs) return;
    try {
      const result=await changeCollection(existing=>{
        if (JSON.stringify(existing)!==previewVersion) {
          invalidate();throw Error("The collection has changed. Preview this import again.");
        }
        return preview(inputs,existing);
      });
      $("modal").close();setCollection("personal");go("index");
      showChange("Import complete. My collection contains "+personal.length+" entries.",result);
    } catch (err) {status.textContent=err.message;}
  },"primary");commit.disabled=true;
  area.oninput=invalidate;
  file.onchange=async()=>{invalidate();if(file.files[0]) area.value=await file.files[0].text();};
  actions.append(inspect,commit);host.append(label,pasteLabel,element("small","Blank status defaults to saved. Use studied to include eligible words on the map."),status,details,actions);
};
$("export").onclick=()=>{
  const url=URL.createObjectURL(new Blob([toCsv(rows())],{type:"text/csv;charset=utf-8"}));
  const link=element("a");link.href=url;link.download="kotoba-"+collection+".csv";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
document.addEventListener("keydown",e=>{
  if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || $("modal").open || e.target.closest("input,select,textarea,[contenteditable]")) return;
  if (e.key.toLowerCase()==="a") {e.preventDefault();wordForm();}
  if (e.key==="/") {e.preventDefault();go("index");$("query").focus();}
  if (e.key==="Escape" && view==="atlas" && !$("inspector").hidden) closeNotes();
});
window.addEventListener("storage",e=>{
  if (e.key!==storageKey && e.key!==null) return;
  try {personal=readCollection();if (collection==="personal") setCollection("personal",false);}
  catch {$("notice").textContent="Unable to read updated collection.";}
});
function showMyMap(map) {
  const had=atlases.has("bunpro-mine");
  atlases.set("bunpro-mine",map);
  if (!had) $("collection").add(new Option("My Bunpro map","bunpro-mine"),0);
}
const myBunpro=bindMyBunpro({$,atlas:()=>atlases.get("bunpro"),
  onMap(map) {
    showMyMap(map);
    try {localStorage.removeItem("kotoba-islands/"+spellingVersion+"/bunpro-mine");} catch { /* Recomputed in memory. */ }
    spellingCaches.delete("bunpro-mine");
    sessionWaterlines.delete("bunpro-mine");
    setCollection("bunpro-mine");go("atlas");
  },
  onRemove() {
    atlases.delete("bunpro-mine");
    for (const option of [...$("collection").options]) if (option.value==="bunpro-mine") option.remove();
    for (const name of ["kotoba-islands/geography/bunpro-mine","kotoba-islands/"+spellingVersion+"/bunpro-mine"]) {
      try {localStorage.removeItem(name);} catch { /* Nothing stored. */ }
    }
    spellingCaches.delete("bunpro-mine");sessionWaterlines.delete("bunpro-mine");
    if (collection==="bunpro-mine") setCollection(atlases.has("bunpro")?"bunpro":personal.length?"personal":"sample");
  }});
async function start() {
  const urls=["./bunpro-atlas.json"];
  if (["127.0.0.1","localhost"].includes(location.hostname)) urls.unshift("./local/bunpro.json");
  for (const url of urls) {
    try {
      const response=await fetch(url,{cache:"no-cache"});
      if (!response.ok) continue;
      const stored=await response.json();
      if (stored.version!==1 || !Array.isArray(stored.words) || !Array.isArray(stored.topics) ||
          stored.words.some(w=>!placed(w) || !w.source_item_id)) continue;
      atlases.set("bunpro",stored);
      $("collection").add(new Option(url==="./local/bunpro.json"?"My Bunpro atlas":"Eric’s Bunpro atlas","bunpro"),0);
      break;
    } catch { /* Try the public snapshot if the local copy is unavailable. */ }
  }
  if (!atlases.has("bunpro")) $("notice").textContent="The Bunpro atlas could not be loaded. Other collections are available.";
  // A visitor's own map, saved on this device, becomes the default.
  const snapshot=await loadSnapshot();
  if (snapshot) {
    try {
      const map=await mapFrom(snapshot,atlases.get("bunpro"));
      if (map.words.length) showMyMap(map);
    } catch { $("notice").textContent="Your saved Bunpro map could not be placed. Other collections are available."; }
  }
  myBunpro.ready(Boolean(snapshot),atlases.has("bunpro-mine")?summary(atlases.get("bunpro-mine"))+" · saved on this device":"");
  setCollection(atlases.has("bunpro-mine")?"bunpro-mine":atlases.has("bunpro")?"bunpro":personal.length?"personal":"sample");
  if (new URLSearchParams(location.search).get("mode")==="history") enterHistory(null,date);
  route();
}
start();
