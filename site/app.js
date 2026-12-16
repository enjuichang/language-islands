import {$, element, button, language} from "./dom.js";
import {bufferSize, sizeCanvas, motionPixels, settledPixels, screenPoint, worldPoint, nearestWorldX, wrapWorldX} from "./viewport.js";
import {coastCell} from "./contours.js";
import {bindHistorySlider} from "./history-slider.js";
import {historyCalendar} from "./history-calendar.js";
import {studyHistory} from "./history-events.js";
import {sample, levels, topics} from "./reference.js";
import {readAtlas} from "./atlas-format.js";
import {bindWordForms} from "./word-forms.js";
import {bindVocabularyIndex} from "./vocabulary-index.js";
import {bindMapSearch} from "./map-search.js";
import {speakButton, onVoicesChanged} from "./speech.js";
import {bindCoach} from "./coach.js";
import {weakSpots} from "./weak-spots.js";
import {drawHistoryMarks as drawRulerMarks, drawHistoryTicks as drawRulerTicks, positionHistoryCursor as positionRulerCursor} from "./history-player.js";
import {mapImage, globeSea, drawMap, mapCanvas} from "./save-image.js";
import {readShareState, writeShareState, wordId, findWord} from "./share-state.js";
import {key, placed, datesFor, atDate, undoBatch} from "./collection.js";
import {density, islands, coastChanges, reachesFootprint, cell, width as gridWidth, scale} from "./terrain.js";
import {paint, chartTerrain, position, camera, setNight, seaColor} from "./map.js";
import {bunproBandwidth, describeIslands, spacedLabels, plotVocabulary, dotRadius, groupSubtopics, subtopicLabels, subtopicZoom, wordDetailZoom, wordLabels} from "./bunpro-map.js";
import {stages, rankOf, categories, markerColor, unknownColor, mixedColor, mixedStripe, newLandColor, distributionMap, localDistribution} from "./proficiency.js";
import {spellingLayout,spellingRegions,spellingVersion} from "./orthography.js";
import {continentalWords,meaningNeighbors,surfaceDistance} from "./continents.js";
import {nearestMeanings} from "./bunpro-catalog.js";
import {bindMyBunpro, loadSnapshot, mapFrom, summary} from "./my-bunpro.js";
import {bindMyWaniKani, loadWaniKani, wanikaniMap} from "./my-wanikani.js";
import {bindMyAnki, loadAnki, ankiMap} from "./my-anki.js";
import {globeMesh, drawGlobe} from "./relief.js";
import {readMapMode, openHistory, closeHistory, chooseColor, legendState} from "./map-mode.js";
import {t, locale, locales, setLocale, onLocaleChange, chooseLocale, applyStatic, storageKey as localeKey, pageLanguage, pseudoLocale, formatNumber, formatFixed, formatPercent, formatDate, formatShortDay, glossOrder, placeSubtitle} from "./i18n.js";

function dateLabel(date) {
  return date ? formatShortDay(new Date(date+"T12:00:00Z")) : t("timeline.baseline");
}
// Glosses carry their own language so CJK glyphs render in the right forms.
const glossLanguage={en:"en",zh_Hant:"zh-Hant"};
const glossesOf=word=>glossOrder().map(field=>({field,text:field==="zh_Hant"?word.zh_Hant || word.en:word.en,lang:field==="zh_Hant" && !word.zh_Hant?"en":glossLanguage[field]}));
const leadGloss=word=>glossesOf(word)[0];
// English is a gloss language too, so it is tagged inside a non-English page.
const tagged=(node,lang)=>language(node,lang===pageLanguage()?"":lang);
function subtitle(place,lang) {
  const sub=placeSubtitle(place);
  return sub?tagged(element("small",sub.text),lang??sub.lang):null;
}
const placeName=place=>{const sub=placeSubtitle(place);return sub?.text || place.ja;};
const stageName=word=>stages[rankOf(word)]?t(stages[rankOf(word)].key):null;
const levelName=level=>level==="Unranked"?t("level.unranked"):level;
// The site root holds the data files. Localized pages live one folder below it.
const siteRoot=new URL(document.documentElement.dataset.root || "./",location.href);
// Stored review reasons stay in English. They are translated for display.
const reasonKeys={"Grammar or sentence":"reason.grammar","Missing word":"reason.missing","Confirm vocabulary type":"reason.type",
  "Choose study status":"reason.status","Check study date":"reason.date","Choose a meaning":"reason.meaning",
  "Complete reading and both meanings":"reason.complete","Awaiting reference placement":"reason.placement",
  "Awaiting placement":"reason.awaiting"};
const reviewReason=reason=>reason?reason.split(" · ").map(part=>reasonKeys[part]?t(reasonKeys[part]):part).join(" · "):"";
const milestoneText=milestone=>t(milestone.key,milestone);
const pageKeys={index:"nav.vocabulary",settings:"nav.settings",atlas:"nav.atlas"};

// Language: URL path, ?lang=, saved choice, browser languages, then English.
let savedLocale=null;
try {savedLocale=localStorage.getItem(localeKey);} catch { /* Use the browser languages. */ }
setLocale(chooseLocale({pathname:location.pathname,search:location.search,saved:savedLocale,languages:navigator.languages ?? [navigator.language]}));
applyStatic();
syncLocaleControls();
syncLocaleUrl();
function syncLocaleControls() {
  for (const select of document.querySelectorAll(".language-select")) select.value=locale===pseudoLocale?"en":locale;
}
// The language folder becomes part of the address so shared links open in the same language.
function syncLocaleUrl() {
  if (locale===pseudoLocale) return;
  const url=new URL(locales.find(entry=>entry.code===locale).path,siteRoot);
  const params=new URLSearchParams(location.search);params.delete("lang");
  url.search=params.toString();url.hash=location.hash;
  if (url.href!==location.href) history.replaceState(history.state,"",url);
}
function switchLocale(code) {
  try {localStorage.setItem(localeKey,code);} catch { /* The choice lasts for this page. */ }
  setLocale(code);
}
for (const select of document.querySelectorAll(".language-select")) select.onchange=()=>switchLocale(select.value);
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
catch { storageAvailable=false; $("notice").textContent=t("notice.unreadable"); }
// "bunpro" is Eric's published atlas. The "-mine" collections are a visitor's own maps, built in
// this browser from their Bunpro, WaniKani or Anki words and placed on the same layout.
const myMaps={"bunpro-mine":"collection.myBunproMap","wanikani-mine":"collection.myWaniKaniMap","anki-mine":"collection.myAnkiMap"};
const isMine=type=>type in myMaps;
const isBunpro=type=>type==="bunpro" || isMine(type);
const atlases=new Map(), atlas=()=>atlases.get(collection);
const defaultWaterline=type=>isBunpro(type)?2.60:1.80;
const sessionWaterlines=new Map();
let collection="sample", view="atlas", date="", dates=[], waterline=defaultWaterline(collection);
let active=[], field, land, visibleTopics=[], selected=null, selectedIsland=0;
let regions=[];
let themeMode=null, tilted=false, surface=null, flatChart=null;
const themeCache=new Map();
let theme=null;
let globe=null,shownFrame=null,shownViewport=null;
let cameraFrame=0,settleTimer=0,movingBudget=motionPixels;
const facing={x:7,y:4.1};
let replay=null, growth=null, fade=null, stageCaveat="unseen";
let historySeries=null,coastWorker=null;
const historyDate=day=>day?formatDate(day):t("history.startingCollection");
let worldChanges=null;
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
  if (!storageAvailable) throw Error(t("error.storage"));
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
  $("notice").append(" ",button(t("notice.undo"),async()=>{
    try {
      await changeCollection(current=>({words:undoBatch(current,batch.before,batch.words)}));
      setCollection("personal");$("notice").textContent=t("notice.reverted");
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
  catch {$("notice").textContent=t("notice.spelling");}
  return layout.words;
}
function setCollection(type, latest=true, nextGeography=null, remember=true) {
  const continuingHistory=nextGeography!==null?replay:null;
  pauseReplay();
  replay=continuingHistory?{scope:null,returnDate:continuingHistory.returnDate,timer:0}:null;
  const same=collection===type;
  compare.surface=null;
  if (recording) recording.cancelled=true;
  if (!replay) compare.date=null;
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
  if (nextGeography && remember) try {localStorage.setItem(prefKey,geography);} catch { /* Selection is local to this session. */ }
  continental=geography==="continents";orthographic=geography===spellingVersion;
  if (!same || nextGeography) globeOriented=false;
  collection=type; $("collection").value=type;
  mappedWords=orthographic?loadSpelling(spellingRows()):[];
  $("geography").value=geography;
  $("ocean").classList.toggle("bunpro-map",isBunpro(type));
  $("word-ink").hidden=!isBunpro(type);
  const hasStages=sourceRows().some(word=>rankOf(word)>=0);
  $("stage-timing").hidden=!hasStages;
  syncMapControls();
  $("inspector").hidden=true;
  chart.setMaximum(isBunpro(type)?12:3.5);
  vocabularyIndex.reset();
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
  themeCache.clear();
  if (themeMode) {
    const map=distributionMap(active,bandwidth(),continental,themeMode,true);
    themeCache.set(themeMode,map);field=map.field;
  } else field=density(active,bandwidth(),undefined,continental);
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
  worldChanges=coastChanges(land,previous);
  growth=replay?.scope ? coastChanges(land,previous,replay.scope.footprint) : worldChanges;
  renderPlayer();renderSurface();renderMarks();renderDetail();renderTimeline(worldChanges);
  renderTotals();
  $("water").value=waterline;
  $("empty-map").hidden=active.length!==0 || Boolean(replay);
  if (view==="index") renderIndex();
}
function updateTitle() {document.title=t("title.page",{page:t(pageKeys[view])});}
// Switching language re-renders text in place. Camera, selection, date and History stay.
onLocaleChange(()=>{
  applyStatic();syncLocaleControls();syncLocaleUrl();updateTitle();
  for (const select of [$("level-filter"),$("map-level")]) for (const option of select.options) if (option.value) option.text=levelName(option.value);
  if (!land) return;
  renderTotals();renderSurface();renderMarks();renderDetail();renderTimeline(worldChanges);
  if (replay && historySeries) {drawHistoryMarks();drawHistoryTicks();renderPlayer();}
  if (view==="index") renderIndex();
});
function renderTotals() {
  const parts=[t("totals.words",{n:active.length})];
  if (continental) parts.push(t("totals.continents",{n:new Set(active.map(w=>w.continent)).size}));
  else if (orthographic) parts.push(t("totals.spelling"));
  else if (!isBunpro(collection)) parts.push(t("totals.topics",{n:visibleTopics.length}));
  parts.push(t("totals.islands",{n:land.count}));
  $("map-totals").textContent=parts.join(" · ");
  $("area").textContent=isBunpro(collection) ? t("totals.wordsOnLand",{n:active.filter(w=>land.ids[cell(w)]).length}) : t("totals.area",{area:formatFixed(land.area,2)});
  $("water-value").textContent=formatFixed(waterline,2);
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
  const keys=legendState(theme?themeMode:null,Boolean(replay));
  $("terrain-key").hidden=!keys.terrain;$("theme-key").hidden=!keys.theme;$("history-key").hidden=!keys.history;
  if (theme) {
    const stage=themeMode==="proficiency",scale=$("theme-scale");
    $("theme-title").textContent=stage?t("legend.meanStage"):t("legend.commonLevel");
    scale.classList.toggle("stage-ramp",stage);
    scale.replaceChildren(...categories(themeMode).map(({label,color})=>legendSwatch(label(),color)));
    const special=$("theme-special");
    special.replaceChildren(legendSwatch(stage?t("stage.none"):t("level.unranked"),unknownColor));
    if (!stage) special.append(legendSwatch(t("level.mixed"),mixedColor,true));
    if (keys.newLandSwatch) {
      const fresh=legendSwatch(t("legend.newLand"),newLandColor);
      fresh.classList.add("new-land");fresh.classList.toggle("hatched",keys.hatched);
      special.append(fresh);
    }
    $("historical-stage").hidden=!stage || !isBunpro(collection) || date===dates.at(-1);
    $("weak-spots").hidden=!stage || !active.some(word=>rankOf(word)>=0);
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
    if (comparing()) {
      const earlier=compareSurface(),layer=$("compare-surface");
      earlier.globe??=globeMesh(earlier.field,waterline,slopeScale(),continental);
      sizeCanvas(layer,{w:canvas.width,h:canvas.height});
      drawGlobe(layer,earlier.globe,{theme:earlier.theme,newLand:null},facing,frame,viewport);
    }
  } else {
    flatCenterX=worldPoint({x:viewport.w/2,y:0},frame).x;
    flatChart??=chartTerrain(field,land,waterline,visibleTopics,slopeScale(),theme,newLand,continental);
    sizeCanvas($("terrain"),size);paint($("terrain"),flatChart,frame,viewport);
    if (comparing()) {
      const earlier=compareSurface(),layer=$("compare-surface");
      earlier.flat??=chartTerrain(earlier.field,earlier.land,waterline,[],slopeScale(),earlier.theme,null,continental);
      sizeCanvas(layer,size);paint(layer,earlier.flat,frame,viewport);
    }
  }
  showCompare();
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
  // The zoom Fit world gives counts as unzoomed, even when a tall screen fits the flat map above 1.
  const fitted=Math.abs(zoom-chart.fitZoom())<.001;
  tilted=useRelief;
  const panned=Math.abs(center.x-7)>.00001 || Math.abs(center.y-4.5)>.00001;
  if (tilted && anchor && (!fitted || panned)) {faceWorldPoint(anchor);globeOriented=true;}
  chart.setOrbit(tilted?rotateGlobe:null);
  if (fitted) chart.reset();
  else if (anchor) chart.center(tilted?{x:7,y:4.5}:anchor,zoom);
  renderProjection();
  renderMarks();
}
function members(id) { return active.filter(w=>land.ids[cell(w)]===id); }
function islandName(id) {
  if (!id) return t("island.openWater");
  if (isBunpro(collection) || continental || orthographic) return regions.find(region=>region.id===id)?.ja || t("island.generic");
  const names=visibleTopics.filter(topic=>land.ids[cell(topic)]===id).map(topic=>topic.ja);
  return names.join("・") || members(id).slice(0,2).map(w=>w.word).join("・") || t("island.generic");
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
  syncShareUrl();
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
      tag.append(language(element("strong",continent.ja),"ja"));
      const sub=subtitle(continent);if (sub) tag.append(sub);
      tag.setAttribute("aria-label",t("explore.continent",{name:placeName(continent)}));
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
    tag.append(language(element("strong",topic.ja),"ja"));
    const sub=subtitle(topic,orthographic?"ja":undefined);if (sub) tag.append(sub);
    tag.title=(locale==="zh-Hant"?[topic.zh,topic.en]:[topic.en,topic.zh]).filter(Boolean).join(" · ");
    tag.setAttribute("aria-label",orthographic?t("explore.spelling",{name:topic.ja}):t("explore.island",{name:placeName(topic)}));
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
    pin.title=[word.word,word.reading,...glossOrder().map(field=>word[field]),word.jlpt && levelName(word.jlpt),themeMode==="proficiency" && stageName(word)].filter(Boolean).join(" · ");
    pin.setAttribute("aria-label",pin.title);
    position(pin,point.x,point.y);marks.append(pin);
  }
  renderZoomLabels();
}
// The address follows the view, so a reload or a shared link opens the same place.
// replaceState is throttled by browsers, so camera moves settle before it is written.
let shareTimer=0,shareDefaults=null;
function syncShareUrl() {
  if (!shareDefaults) return;
  clearTimeout(shareTimer);
  shareTimer=setTimeout(()=>{
    // The camera can only be read while the atlas is showing; other pages keep the last address.
    if (view!=="atlas" || !$("ocean").clientWidth) return;
    const ocean=$("ocean"),flat=shownFrame && !tilted?worldPoint({x:ocean.clientWidth/2,y:ocean.clientHeight/2},shownFrame):null;
    const wordShown=!$("inspector").hidden && !selectedIsland && !selectedGroup && selected;
    // The globe's facing is its center. A flat map at Fit world, centered, is the default view.
    const center=tilted?{x:facing.x,y:facing.y}:flat && {x:wrapWorldX(flat.x),y:flat.y};
    const fitted=!tilted && Math.abs(chart.zoom-chart.fitZoom())<.001 && center && Math.abs(center.x-7)<.01 && Math.abs(center.y-4.5)<.01;
    const search=writeShareState(location.search,{atlas:collection,geography,color:themeMode,history:Boolean(replay),
      date:date===dates.at(-1)?null:date,word:wordShown?wordId(selected):null,zoom:fitted?1:chart.zoom,
      center,globe:tilted},
      {atlas:shareDefaults.atlas,geography:isBunpro(collection)?"continents":"islands"});
    if (search!==location.search) history.replaceState(history.state,"",location.pathname+search+location.hash);
  },300);
}
const measureContext=document.createElement("canvas").getContext("2d");
// Label collision boxes use the font stack of the language being measured.
const measureFonts={
  ja:'600 14px "Hiragino Sans", "Yu Gothic", sans-serif',
  "zh-Hant":'600 14px "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif',
  en:'600 14px "Avenir Next", Avenir, -apple-system, "Segoe UI", sans-serif',
};
function measure(text,lang="ja") {
  measureContext.font=measureFonts[lang]??measureFonts.ja;
  return measureContext.measureText(text).width;
}
function renderZoomLabels() {
  const layer=$("word-labels");layer.replaceChildren();
  if (!shownFrame || shownFrame.zoom<subtopicZoom || view!=="atlas") return;
  const rect=$("ocean").getBoundingClientRect(),occupied=[];
  for (const node of $("ocean").querySelectorAll(".map-furniture,.pin.active")) {
    if (!node.getClientRects().length) continue;
    const b=node.getBoundingClientRect(),pin=node.classList.contains("pin");
    const extra=pin?measure(node.dataset.title)/2+8:0;
    occupied.push({l:b.left-rect.left-extra,r:b.right-rect.left+extra,t:b.top-rect.top-(pin?27:0),b:b.bottom-rect.top});
  }
  const level=$("map-level").value;
  const viewport={w:rect.width,h:rect.height};
  const preferred=orthographic?regions.find(r=>r.id===selectedIsland):selectedGroup?.subtopic;
  const groups=subtopicLabels(subtopics,pointOf,shownFrame,viewport,occupied,level,group=>{
    const sub=placeSubtitle(group);
    return Math.max(measure(group.ja),sub?measure(sub.text,orthographic?"ja":sub.lang)*.87:0);
  },preferred);
  for (const {group,anchor,l,r,t:top} of groups) {
    const node=button("",event=>{
      if (orthographic) exploreSpelling(group.id,anchor);
      else selectSubtopic(group,anchor);
      if (!event.detail) $("close-notes").focus();
    },"subtopic-label");
    node.append(language(element("strong",group.ja),"ja"));
    const sub=subtitle(group,orthographic?"ja":undefined);if (sub) node.append(sub);
    node.setAttribute("aria-label",orthographic?t("explore.spelling",{name:group.ja}):t("explore.subtopic",{name:placeName(group)}));
    if (group===preferred) node.setAttribute("aria-current","location");
    node.title=[group.continent && placeName(group.continent),group.ja,...(locale==="zh-Hant"?[group.zh,group.en]:[group.en,group.zh])].filter(Boolean).join(" · ");
    node.style.left=l+"px";node.style.top=top+"px";node.style.width=(r-l)+"px";
    layer.append(node);
  }
  const words=active.filter(w=>(w!==selected || $("inspector").hidden || selectedIsland || selectedGroup) && (!level || w.jlpt===level));
  const labels=wordLabels(words,pointOf,shownFrame,viewport,occupied,s=>measure(s),groups.length>0);
  for (const {word,l,r,t:top} of labels) {
    const node=language(button(word.word,event=>{
      selectWord(word);
      if (!event.detail) $("close-notes").focus();
    },"word-label"),"ja");
    node.style.left=l+"px";node.style.top=top+"px";node.style.width=(r-l)+"px";
    if (themeMode) node.style.setProperty("--label-edge",markerColor(word,themeMode));
    node.title=[word.word,word.reading,leadGloss(word).text,themeMode==="jlpt"?word.jlpt && levelName(word.jlpt):stageName(word)].filter(Boolean).join(" · ");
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
      block.append(element("small",t("notes.shares")));
      const list=element("dl",undefined,"shares");
      for (const [k,{name,share}] of shares.entries()) {
        const term=element("dt");term.append(legendSwatch(name,categories(themeMode)[k].color));list.append(term);
        list.append(element("dd",share>0 && share<.001?"<"+formatPercent(.001):formatPercent(share)));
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
    if (closest) localNote(cell(closest),t("notes.near",{word:closest.word}));
  }
  function stageDate() {
    if (themeMode==="proficiency" && isBunpro(collection)) host.append(element("small",t("notes.latestStages"),"bunpro-meta"));
  }
  if (selectedGroup?.weak) {
    // Places ranked by their Beginner and Adept words, each with a way to study them.
    const spots=orthographic?weakSpots(regions,region=>members(region.id),rankOf):weakSpots(subtopics,group=>group.words,rankOf);
    host.append(element("span",t("weak.kicker"),"kicker"),element("h3",t("weak.title"),"headword"),element("p",t("weak.help"),"kana"));
    stageDate();
    const list=element("ol",undefined,"weak-spots");
    for (const {group,weak,total} of spots) {
      const item=element("li"),open=button("",()=>{
        if (orthographic) exploreSpelling(group.id,group.anchors[0]);else selectSubtopic(group);
      },"weak-place");
      open.append(language(element("strong",group.ja),"ja"));
      const sub=subtitle(group,orthographic?"ja":undefined);if (sub) open.append(sub);
      open.append(element("span",t("weak.count",{n:weak.length,total}),"weak-count"));
      const bar=element("i",undefined,"weak-bar");bar.style.setProperty("--share",String(weak.length/total));open.append(bar);
      item.append(open,button(t("weak.study"),()=>{
        vocabularyIndex.focus(weak,t("weak.focus",{place:placeName(group),n:weak.length}));go("index");
      },"edit-link"));
      list.append(item);
    }
    host.append(spots.length?list:element("p",t("weak.none"),"empty"));
    return;
  }
  if (selectedGroup?.subtopic) {
    const {ja,en,zh,continent,words}=selectedGroup.subtopic;
    host.append(element("span",t("notes.subtopic"),"kicker"),language(element("h3",ja,"headword"),"ja"));
    // In Chinese the Chinese name leads. In Japanese both glosses are labeled by language.
    const names=(locale==="zh-Hant"?[[zh,"zh-Hant"],[en,"en"]]:[[en,"en"],[zh,"zh-Hant"]]).filter(([text])=>text);
    const [first,...rest]=names;
    const summary=element("p",undefined,"kana");
    if (first) summary.append(tagged(element("span",first[0]),first[1])," · ");
    summary.append(t("notes.studiedWords",{n:words.length}));
    host.append(summary);
    for (const [text,lang] of rest) host.append(tagged(element("p",text,"kana"),lang));
    if (continent) host.append(button(t("notes.continentLink",{name:placeName(continent)}),()=>selectContinent(continent),"edit-link"));
    groupNote(words,selectedGroup.subtopic.anchors[0]);stageDate();
    const list=tags(words,true);list.classList.add("island-words");host.append(list);
    return;
  }
  if (selectedGroup?.continent) {
    const {continent}=selectedGroup;
    const words=active.filter(w=>w.continent===continent);
    host.append(element("span",t("notes.continent"),"kicker"),language(element("h3",continent.ja,"headword"),"ja"),
      element("p",[placeSubtitle(continent)?.text,t("notes.words",{n:words.length})].filter(Boolean).join(" · "),"kana"));
    groupNote(words,continent);stageDate();
    const topicList=element("div",undefined,"tags");
    for (const group of subtopics.filter(group=>group.continent===continent)) {
      topicList.append(button(placeName(group)+" · "+formatNumber(group.words.length),()=>selectSubtopic(group)));
    }
    host.append(element("p",t("notes.subtopics"),"kicker"),topicList);
    const counts=new Map();
    for (const word of words) {
      const id=land.ids[cell(word)];
      if (id) counts.set(id,(counts.get(id)||0)+1);
    }
    const list=element("div",undefined,"tags island-words");
    for (const [id,count] of [...counts].sort((a,b)=>b[1]-a[1])) list.append(button(islandName(id)+" · "+formatNumber(count),()=>selectIsland(id)));
    if (counts.size) host.append(element("p",t("notes.islands"),"kicker"),list);
    return;
  }
  if (selectedIsland) {
    const words=members(selectedIsland);
    host.append(element("span",t("notes.connectedLand"),"kicker"),language(element("h3",islandName(selectedIsland),"headword"),"ja"),
      element("p",t("notes.studiedWords",{n:words.length}),"kana"));
    if (orthographic) {
      const region=regions.find(r=>r.id===selectedIsland);
      if (region) host.append(language(element("p",region.examples.join(" · "),"kana"),"ja"));
    }
    // Label clicks use their summit; a shoreline click keeps the exact picked cell.
    const index=selectedCell>=0?selectedCell:words.length?cell(words[0]):-1;
    localNote(index);
    stageDate();
    host.append(button(t("notes.replayIsland"),()=>focusIslandHistory(selectedIsland),"replay-island"));
    const list=tags(words,orthographic);list.classList.add("island-words");host.append(list);
    return;
  }
  if (!selected) {
    host.append(element("h3",t("notes.noWord")),element("p",t("notes.noWord.help"),"empty"));return;
  }
  const word=selected, id=land.ids[cell(word)];
  const head=element("div",undefined,"detail-head");
  head.append(element("span",t("notes.selectedWord"),"kicker"),element("span",levelName(word.jlpt || "Unranked"),"chip"));
  // The UI language chooses which meaning leads. A missing Chinese gloss shows English.
  const gloss=element("dl",undefined,"gloss");
  for (const field of glossOrder()) {
    const missing=field==="zh_Hant" && !word.zh_Hant;
    const lang=missing?"en":glossLanguage[field];
    // English pages have always labeled the Chinese gloss in Chinese.
    gloss.append(language(element("dt",t(field==="en"?"gloss.en":"gloss.zh")),locale==="en" && field==="zh_Hant"?"zh-Hant":""),
      tagged(element("dd",missing?word.en:word[field]),lang));
  }
  const reading=language(element("p",word.reading,"kana"),"ja"),speak=speakButton(word);
  if (speak) reading.append(" ",speak);
  host.append(head,language(element("h3",word.word,"headword"),"ja"),reading,gloss);
  if (isBunpro(collection)) {
    const stage=stageName(word) ?? t("stage.unavailable");
    host.append(element("p",t("notes.bunproMeta",{stage,studied:word.studied_on?t("notes.firstStudied",{date:formatDate(word.studied_on)}):t("history.startingCollection")}),"bunpro-meta"));
  }
  if (themeMode==="proficiency" && !isBunpro(collection)) host.append(element("p",stageName(word)??t("stage.none"),"bunpro-meta"));
  if (id) localNote(cell(word));
  stageDate();
  if (orthographic && word.aliases?.length) host.append(element("p",t("notes.alsoWritten",{forms:word.aliases.join(" · ")}),"kana"));
  if (orthographic && word.spellingNeighbors.length) {
    const order=new Map(word.spellingNeighbors.map((id,i)=>[id,i]));
    const near=active.filter(w=>order.has(w.spellingId)).sort((a,b)=>order.get(a.spellingId)-order.get(b.spellingId));
    if (near.length) host.append(element("span",t("notes.similarSpellings"),"kicker"),tags(near.slice(0,4),true));
  }
  if (word.continent) host.append(button(t("notes.continentLink",{name:placeName(word.continent)}),()=>selectContinent(word.continent),"edit-link"));
  if (continental && isBunpro(collection)) {
    const neighbors=isMine(collection)?nearestMeanings(word,activeById):meaningNeighbors(word,activeById);
    if (neighbors.length) {
      const section=element("section",undefined,"related meaning-neighbors");
      section.append(element("span",t("notes.closestMeanings"),"kicker"));
      if (word.semantic) section.append(element("p",t("notes.cosine")));
      const list=element("ol");
      for (const {word:other,distance} of neighbors) {
        const item=element("li"),jump=button("",()=>selectWord(other,true));
        const lead=leadGloss(other);
        jump.append(language(element("strong",other.word),"ja"),tagged(element("span",lead.text),lead.lang));
        if (Number.isFinite(distance)) jump.append(element("small",formatFixed(distance,3)));
        item.append(jump);list.append(item);
      }
      section.append(list);host.append(section);
    }
  }
  const near=element("div",undefined,"related");
  near.append(element("span",id?t("notes.onIsland"):t("notes.belowWater"),"kicker"));
  if (id) {
    const group=members(id);
    near.append(element("p",islandName(id)+" · "+t("notes.words",{n:group.length})));
    const distance=continental?w=>surfaceDistance(w,word):w=>Math.hypot(w.x-word.x,w.y-word.y);
    const neighbors=group.filter(w=>w!==word).sort((a,b)=>distance(a)-distance(b));
    if (!continental && !orthographic && word.neighbors) {
      const semanticOrder=new Map(word.neighbors.map((id,i)=>[id,i]));
      neighbors.sort((a,b)=>(semanticOrder.get(a.source_item_id)??Infinity)-(semanticOrder.get(b.source_item_id)??Infinity));
    }
    const options=tags(neighbors.slice(0,3));
    if (group.length>4) options.append(button("+"+(group.length-4),()=>selectIsland(id)));
    near.append(options);
  } else near.append(element("p",t("notes.beforeLand")));
  host.append(near);
  if (collection==="personal") host.append(button(t("notes.edit"),()=>wordForm(word),"edit-link"));
}
function renderTimeline(changes) {
  const host=$("timeline");host.replaceChildren();
  if (dates.length>8) {
    const value=dates.indexOf(date);
    const scrub=element("input",undefined,"date-range");
    scrub.type="range";scrub.min=0;scrub.max=dates.length-1;scrub.value=value;
    scrub.setAttribute("aria-label",t("timeline.snapshot"));scrub.setAttribute("aria-valuetext",historyDate(date));
    scrub.oninput=()=>{$("date-info").textContent=historyDate(dates[Number(scrub.value)]);};
    scrub.onchange=()=>{date=dates[Number(scrub.value)];refreshField();host.querySelector("input")?.focus();};
    const step=(label,delta)=>{
      const control=button(label,()=>{date=dates[value+delta];refreshField();});
      control.disabled=value+delta<0 || value+delta===dates.length;
      return control;
    };
    host.append(step(t("timeline.earlier"),-1),scrub,step(t("timeline.later"),1));
  } else for (const point of dates) {
    const node=button(dateLabel(point),()=>{
      date=point;selectedIsland=0;refreshField();
    });
    node.setAttribute("aria-pressed",String(date===point));if (point) node.title=point;host.append(node);
  }
  $("date-info").textContent=historyDate(date);
  const priorDate=dates[dates.indexOf(date)-1];
  const added=priorDate===undefined?active:active.filter(w=>w.studied_on===date);
  const examples=added.map(w=>w.word).slice(0,3).join("・");
  const parts=[date ? (added.length>3?t("timeline.studiedMany",{n:added.length,words:examples}):t("timeline.studied",{words:examples})) : t("timeline.starting",{n:active.length})];
  if (changes.joins.length) parts.push(t("timeline.joined",{name:islandName(changes.joins[0])}));
  $("change").textContent=t("text.sentence",{text:parts.join(" · ")});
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
  $("history-play").textContent=replay.timer?t("history.pause"):atEnd && lastHistoryIndex()>0?t("history.replay"):t("history.play");
}
const drawHistoryMarks=()=>drawRulerMarks(historySeries,{historyDate,milestoneText});
const drawHistoryTicks=()=>drawRulerTicks(historySeries);
const positionHistoryCursor=()=>positionRulerCursor(historySeries);
new ResizeObserver(()=>{if (historySeries) {drawHistoryTicks();positionHistoryCursor();}}).observe($("history-chart"));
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
    for (const event of data) stops[stopsAt.indexOf(event.date)].milestones.push(event.milestone);
    drawHistoryMarks();showHistoryActivity(stopsAt.indexOf(date));
  };
  worker.postMessage({words,dates:stopsAt,worldDates:dates,bandwidth:bandwidth(),waterline,continental,footprint});
}
function showHistoryActivity(index) {
  const {stops,cursor,calendar}=historySeries,{added,total,milestones}=stops[index];
  const onStudyDate=cursor===calendar.offsets[index];
  historySeries.onStudyDate=onStudyDate;
  $("history-marks").querySelector(".current")?.classList.remove("current");
  if (onStudyDate) $("history-marks").children[index].classList.add("current");
  $("history-date").textContent=$("history-callout-date").textContent=historyDate(calendar.dateAt(cursor));
  $("history-totals").textContent=t("totals.words",{n:total})+" · "+t("totals.islands",{n:growth.count});
  const events=date?[t("history.newWords",{n:added})]:[lastHistoryIndex()?t("history.undated"):t("history.noDatedStudies")];
  if (growth.emerged) events.push(t("history.emerged",{n:growth.emerged}));
  if (growth.joins.length) events.push(t("history.joins",{n:growth.joins.length}));
  $("history-change").textContent=onStudyDate?events.concat(milestones.map(milestoneText)).join(" · "):t("history.quietDay");
  $("history-scrub").max=calendar.end;$("history-scrub").value=cursor;
  $("history-scrub").setAttribute("aria-valuetext",$("history-date").textContent);
  $("history-start").setAttribute("aria-pressed",String(!cursor));
  positionHistoryCursor();
}
// Bunpro reports only the current stage, so a past date colors its words by the
// stage they have now. Say so once, the first time the two are combined.
function updateStageCaveat() {
  const combined=Boolean(replay) && themeMode==="proficiency" && isBunpro(collection);
  if (combined && stageCaveat==="unseen") stageCaveat="showing";
  else if (!combined && stageCaveat==="showing") stageCaveat="seen";
  $("history-stage-note").hidden=!combined || stageCaveat!=="showing";
}
function renderPlayer() {
  cancelHistoryHover();
  updateStageCaveat();
  $("history-player").hidden=!replay;
  $("ocean").classList.toggle("history-map",Boolean(replay));
  if (!replay) {
    coastWorker?.terminate();coastWorker=null;historySeries=null;
    return;
  }
  loadHistorySeries();
  const {scope}=replay, index=replayDates().indexOf(date),end=lastHistoryIndex();
  $("history-scope").textContent=scope?t("history.islandScope",{name:scope.name}):t("history.world");
  $("whole-history").hidden=!scope;
  if (historySeries.calendar.snapshot(historySeries.cursor)!==index) historySeries.cursor=historySeries.calendar.offsets[index];
  showHistoryActivity(index);
  $("history-prev").disabled=index===0;$("history-next").disabled=index===end;
  $("history-play").disabled=$("history-scrub").disabled=$("history-speed").disabled=!end;
  $("history-record").disabled=!end || !canRecord;
  const menu=$("history-compare");
  menu.replaceChildren(new Option(t("history.compareOff"),"off"),
    ...replayDates().map(day=>new Option(historyDate(day),day===""?"start":day)));
  menu.value=compare.date===null?"off":compare.date===""?"start":compare.date;
  if (menu.value==="") {compare.date=null;menu.value="off";}
  if (recording) for (const node of $("history-player").querySelectorAll("button,select,input")) node.disabled=node.id!=="history-record";
  updatePlayButton();
}
// Compare two dates: the chosen earlier date is drawn beneath a draggable divider,
// with the current History date to its right.
const compare={date:null,split:.5,key:"",surface:null};
const comparing=()=>Boolean(replay) && compare.date!==null && view==="atlas";
function compareSurface() {
  const key=[compare.date,waterline,themeMode,collection,geography,Boolean(replay?.scope)].join("|");
  if (compare.key!==key || !compare.surface) {
    // An island replay freezes the continent layout, so the earlier date uses the same one.
    const words=continental && !replay?.scope?continentalWords(sourceRows(),atDate(sourceRows(),compare.date)):rows();
    const shown=atDate(words,compare.date);
    const theme=themeMode?distributionMap(shown,bandwidth(),continental,themeMode,true):null;
    const field=theme?theme.field:density(shown,bandwidth(),undefined,continental);
    compare.surface={field,theme,land:islands(field,waterline,gridWidth,continental),flat:null,globe:null};
    compare.key=key;
  }
  return compare.surface;
}
function showCompare() {
  const on=comparing();
  $("compare-surface").hidden=$("compare-divider").hidden=!on;
  $("ocean").classList.toggle("comparing",on);
  // Current-date layers (word dots and labels, and the fade between dates) stay right of the divider.
  const current=[$("word-ink"),$("word-labels"),$("previous-surface")];
  if (!on) {for (const layer of current) layer.style.clipPath="";return;}
  const percent=compare.split*100;
  $("compare-surface").style.clipPath="inset(0 "+(100-percent)+"% 0 0)";
  for (const layer of current) layer.style.clipPath="inset(0 0 0 "+percent+"%)";
  $("compare-divider").style.left=percent+"%";
  $("compare-before").textContent=historyDate(compare.date);
  $("compare-after").textContent=historyDate(date);
  $("compare-divider").setAttribute("aria-valuenow",String(Math.round(percent)));
  $("compare-divider").setAttribute("aria-valuetext",t("compare.position",{before:historyDate(compare.date),after:historyDate(date)}));
}
function moveCompare(split) {
  compare.split=Math.max(.02,Math.min(.98,split));
  showCompare();
}
$("history-compare").onchange=event=>{
  const value=event.target.value;
  compare.date=value==="off"?null:value==="start"?"":value;
  renderProjection();renderMarks();
};
{
  const divider=$("compare-divider");
  divider.addEventListener("pointerdown",event=>{
    if (!event.isPrimary) return;
    divider.setPointerCapture(event.pointerId);event.stopPropagation();
  });
  divider.addEventListener("pointermove",event=>{
    if (!divider.hasPointerCapture(event.pointerId)) return;
    const rect=$("ocean").getBoundingClientRect();
    moveCompare((event.clientX-rect.left)/rect.width);
  });
  divider.addEventListener("keydown",event=>{
    const step={ArrowLeft:-.05,ArrowRight:.05,Home:-1,End:1}[event.key];
    if (step===undefined) return;
    event.preventDefault();event.stopPropagation();moveCompare(compare.split+step);
  });
}

// Year in islands: a short video of the History replay, one study date per beat.
const canRecord=typeof MediaRecorder==="function" && typeof HTMLCanvasElement.prototype.captureStream==="function";
$("history-record").hidden=!canRecord;
let recording=null;
// Animation frames stop in a hidden tab, so a frame wait gives up after a moment.
const nextPaint=()=>Promise.race([new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))),
  new Promise(resolve=>setTimeout(resolve,250))]);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function recordHistory() {
  if (recording) {recording.cancelled=true;return;}
  const list=replayDates();
  if (list.length<2) return;
  pauseReplay();
  const control=$("history-record"),returnTo=date,session={cancelled:false};
  recording=session;
  // Other History controls would move the date under the recording, so they wait for it.
  const locked=[...$("history-player").querySelectorAll("button,select,input")].filter(node=>node!==control && !node.disabled);
  locked.push($("history-toggle"),$("color-mode"),$("flat-view"),$("relief-view"));
  for (const node of locked) node.disabled=true;
  let recorder=null;
  try {
    const {canvas,scale}=mapCanvas($("ocean"));
    const type=["video/webm;codecs=vp9","video/webm","video/mp4"].find(type=>MediaRecorder.isTypeSupported(type));
    recorder=new MediaRecorder(canvas.captureStream(30),type?{mimeType:type}:undefined);
    const chunks=[],stopped=new Promise(resolve=>{recorder.onstop=resolve;});
    recorder.ondataavailable=event=>{if (event.data.size) chunks.push(event.data);};
    showHistoryDate(0);await nextPaint();
    drawMap(canvas,{...mapLayers(),scale});
    recorder.start();
    for (let i=0;i<list.length && !session.cancelled && replay && view==="atlas";i++) {
      if (i) {showHistoryDate(i);await nextPaint();}
      control.textContent=t("history.recording",{n:i+1,total:list.length});
      // Each date is held for a beat, redrawn so the stream keeps producing frames.
      const hold=i===list.length-1?1800:450;
      for (let held=0;held<hold && !session.cancelled;held+=150) {drawMap(canvas,{...mapLayers(),scale});await sleep(150);}
    }
    recorder.stop();await stopped;
    // Leaving History or the atlas mid-recording cancels it; a cut-short video is not saved.
    if (!replay || view!=="atlas") session.cancelled=true;
    if (!session.cancelled && chunks.length) {
      const mime=recorder.mimeType || type || "video/webm";
      const url=URL.createObjectURL(new Blob(chunks,{type:mime})),link=element("a");
      link.href=url;link.download="kotoba-islands-"+collection+"-history."+(mime.includes("mp4")?"mp4":"webm");link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }
  } catch {
    $("notice").textContent=t("notice.recordFailed");
  } finally {
    if (recorder && recorder.state!=="inactive") recorder.stop();
    for (const node of locked) node.disabled=false;
    recording=null;control.textContent=t("history.record");
    const index=replayDates().indexOf(returnTo);
    if (replay && index>=0) showHistoryDate(index);
  }
}
$("history-record").onclick=recordHistory;
function syncMapControls() {
  $("color-mode").value=themeMode??"terrain";
  $("history-toggle").setAttribute("aria-pressed",String(Boolean(replay)));
}
function enterHistory(scope=null,startDate="") {
  pauseReplay();
  ({replay,date}=openHistory({replay,date},scope,startDate));
  syncMapControls();$("inspector").hidden=true;
  refreshField();
}
function leaveHistory() {
  if (!replay) return;
  pauseReplay();
  ({replay,date}=closeHistory({replay,date}));
  compare.date=null;
  syncMapControls();$("inspector").hidden=true;
  refreshField();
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
  if (next!=="atlas") {pauseReplay();if (recording) recording.cancelled=true;}
  view=next;
  $("atlas").hidden=next!=="atlas";$("index-view").hidden=next!=="index";
  $("settings-view").hidden=next!=="settings";
  for (const [id,page] of [["nav-map","atlas"],["nav-words","index"],["nav-settings","settings"]]) {
    if (next===page) $(id).setAttribute("aria-current","page");
    else $(id).removeAttribute("aria-current");
  }
  const hash=next==="index"?"#vocabulary":"#"+next;
  if (push && location.hash!==hash) history.pushState(null,"",hash);
  updateTitle();
  window.scrollTo(0,0);
  if (next==="index") renderIndex();
  if (next==="atlas" && land) {renderProjection();renderMarks();}
}
function route() {go(location.hash==="#settings"?"settings":location.hash==="#vocabulary"?"index":"atlas",false);}
window.addEventListener("hashchange",route);
function openRecord(word) {
  if (word.reason==="Awaiting placement") {
    setCollection(collection,false,spellingVersion);
    $("notice").textContent=t("notice.awaitingPosition",{word:word.word});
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
const vocabularyIndex=bindVocabularyIndex({indexRows,rows,openRecord,glossLanguage,tagged,reviewReason,levelName});
const renderIndex=vocabularyIndex.render;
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
  ({themeMode}=chooseColor({themeMode},$("color-mode").value));
  renderSurface();renderDetail();renderMarks();
  updateStageCaveat();
};
$("history-toggle").onclick=()=>{
  if (replay) leaveHistory();
  else enterHistory(null,date);
};
function closeNotes() {
  $("inspector").hidden=true;selectedIsland=0;selectedGroup=null;renderMarks();
  $("zoom-in").focus();
}
$("close-notes").onclick=closeNotes;
$("weak-spots").onclick=()=>{
  pauseReplay();selectedIsland=0;selectedGroup={weak:true};$("inspector").hidden=false;
  renderDetail();renderMarks();$("close-notes").focus();
};
for (const level of levels) {
  $("level-filter").add(new Option(levelName(level),level));
  $("map-level").add(new Option(levelName(level),level));
}
$("map-level").onchange=renderMarks;
const {wordForm}=bindWordForms({
  pauseReplay,collection:()=>collection,personal:()=>personal,rows,changeCollection,readCollection,
  setCollection,go,selectWord,showChange,leadGloss,reviewReason,levelName,
});
document.addEventListener("keydown",e=>{
  if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || $("modal").open || e.target.closest("input,select,textarea,[contenteditable]")) return;
  if (e.key.toLowerCase()==="a") {e.preventDefault();wordForm();}
  if (e.key==="/") {e.preventDefault();if (view==="atlas") $("map-search").focus();else {go("index");$("query").focus();}}
  if (e.key==="Escape" && view==="atlas" && !$("inspector").hidden) closeNotes();
});
window.addEventListener("storage",e=>{
  if (e.key!==storageKey && e.key!==null) return;
  try {personal=readCollection();if (collection==="personal") setCollection("personal",false);}
  catch {$("notice").textContent=t("notice.updateUnreadable");}
});
function showMyMap(type,map) {
  const had=atlases.has(type);
  atlases.set(type,map);
  if (had) return;
  const option=new Option("",type);
  option.dataset.i18n=myMaps[type];option.textContent=t(option.dataset.i18n);
  $("collection").add(option,0);
}
// Cached layouts and preferences belong to the words they were made from.
function forgetMapState(type,preferences) {
  const names=["kotoba-islands/"+spellingVersion+"/"+type,...preferences?["kotoba-islands/geography/"+type]:[]];
  for (const name of names) try {localStorage.removeItem(name);} catch { /* Recomputed in memory. */ }
  spellingCaches.delete(type);sessionWaterlines.delete(type);
}
const fallbackCollection=()=>Object.keys(myMaps).find(type=>atlases.has(type)) ?? (atlases.has("bunpro")?"bunpro":personal.length?"personal":"sample");
function myMapEvents(type) {
  return {atlas:()=>atlases.get("bunpro"),
    // Show the atlas first, so the camera fits the visible map rather than a hidden one.
    onMap(map) {showMyMap(type,map);forgetMapState(type,false);go("atlas");setCollection(type);},
    onRemove() {
      atlases.delete(type);
      for (const option of [...$("collection").options]) if (option.value===type) option.remove();
      forgetMapState(type,true);
      if (collection===type) setCollection(fallbackCollection());
    }};
}
const myBunpro=bindMyBunpro({$,...myMapEvents("bunpro-mine")});
const myWaniKani=bindMyWaniKani({$,...myMapEvents("wanikani-mine")});
const myAnki=bindMyAnki({$,...myMapEvents("anki-mine")});
// Search on the map: words fly the camera to their field notes, and places open theirs.
function flyTo(point,zoom=chart.zoom) {
  if (tilted) faceWorldPoint(point);
  chart.center(tilted?{x:7,y:4.5}:point,Math.max(1,zoom));
  renderProjection();
}
bindMapSearch({openRecord,leadGloss,tagged,subtitle,context:()=>({rows:rows(),active,continental,orthographic,regions,subtopics,visibleTopics,
  isBunpro:isBunpro(collection),
  openContinent(continent) {flyTo(continent,1);selectContinent(continent);},
  openSpelling(region) {exploreSpelling(region.id,region.anchors[0]);},
  openSubtopic(group) {selectSubtopic(group);},
  openIsland(place) {flyTo(place,Math.max(chart.zoom,wordDetailZoom));selectIsland(land.ids[cell(place)],cell(place));},
})});

// What a saved image or a recorded frame draws: the surface, the earlier date when comparing,
// the word ink, the labels and a footer naming the collection, word count and date.
function mapLayers() {
  const name=$("collection").selectedOptions[0]?.textContent ?? "";
  const surfaceLayer=tilted?{canvas:$("relief"),filter:getComputedStyle($("relief")).filter}:$("terrain");
  const canvases=[surfaceLayer];
  if (comparing()) canvases.push({canvas:$("compare-surface"),filter:surfaceLayer.filter,clip:[0,compare.split]});
  // Word dots belong to the current date, so the earlier side shows only its land.
  canvases.push(comparing()?{canvas:$("word-ink"),clip:[compare.split,1]}:$("word-ink"));
  const shown=t("totals.words",{n:active.length})+" · "+historyDate(date);
  const rect=$("ocean").getBoundingClientRect();
  const rightOfDivider=node=>{
    if (!comparing()) return true;
    const box=node.getBoundingClientRect();
    return box.left+box.width/2>=rect.left+rect.width*compare.split;
  };
  return {ocean:$("ocean"),canvases,
    labels:[...$("marks").querySelectorAll(".place"),...[...$("word-labels").children].filter(rightOfDivider)],
    pins:[...$("marks").querySelectorAll(".pin")].filter(rightOfDivider),
    background:tilted?globeSea:seaColor(),
    footer:{left:t("image.footer",{collection:name}),right:comparing()?historyDate(compare.date)+" | "+shown:shown}};
}
// Save the map as it is on screen, with the collection, word count and date in a footer.
$("save-image").onclick=async()=>{
  const control=$("save-image");
  control.disabled=true;
  try {
    renderProjection();renderMarks();
    const blob=await mapImage(mapLayers());
    const url=URL.createObjectURL(blob),link=element("a");
    link.href=url;link.download="kotoba-islands-"+collection+(date?"-"+date:"")+".png";link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  } catch {
    $("notice").textContent=t("notice.imageFailed");
  } finally {control.disabled=false;}
};

onVoicesChanged(()=>{if (!$("inspector").hidden && selected && !selectedIsland && !selectedGroup) renderDetail();});

const {showCoach}=bindCoach({onDismiss:renderZoomLabels,historyOpen:()=>Boolean(replay)});

// Night sea chart: follow the system's dark mode, and redraw when it changes.
const darkMode=matchMedia("(prefers-color-scheme: dark)");
setNight(darkMode.matches);
darkMode.addEventListener("change",()=>{
  setNight(darkMode.matches);
  flatChart=null;globe=null;if (compare.surface) compare.surface.flat=compare.surface.globe=null;
  if (land) {renderProjection();renderMarks();}
});
// The built site is installable and works offline; the dev server has no manifest or worker.
if ("serviceWorker" in navigator && document.querySelector('link[rel="manifest"]')) {
  window.addEventListener("load",()=>navigator.serviceWorker.register(new URL("sw.js",siteRoot),{scope:siteRoot.href}).catch(()=>{}));
}
async function start() {
  const urls=["bunpro-atlas.json"];
  if (["127.0.0.1","localhost"].includes(location.hostname)) urls.unshift("local/bunpro.json");
  for (const url of urls) {
    try {
      const response=await fetch(new URL(url,siteRoot),{cache:"no-cache"});
      if (!response.ok) continue;
      const stored=readAtlas(await response.json());
      if (!stored || stored.words.some(w=>!placed(w) || !w.source_item_id)) continue;
      atlases.set("bunpro",stored);
      const option=new Option("","bunpro");
      option.dataset.i18n=url==="local/bunpro.json"?"collection.myBunpro":"collection.ericBunpro";
      option.textContent=t(option.dataset.i18n);
      $("collection").add(option,0);
      break;
    } catch { /* Try the public snapshot if the local copy is unavailable. */ }
  }
  if (!atlases.has("bunpro")) $("notice").textContent=t("notice.bunproUnavailable");
  const requested=readMapMode(location.search);
  themeMode=requested.themeMode;
  // A visitor's own maps, saved on this device, come first. The first one is the default.
  const saved=[["bunpro-mine",loadSnapshot,mapFrom,myBunpro,"notice.myBunproUnplaced"],
    ["wanikani-mine",loadWaniKani,wanikaniMap,myWaniKani,"notice.myWaniKaniUnplaced"],
    ["anki-mine",loadAnki,ankiMap,myAnki,"notice.myAnkiUnplaced"]];
  for (const [type,load,build,binding,unplaced] of saved.reverse()) {
    const snapshot=await load();
    if (snapshot) {
      try {
        const map=await build(snapshot,atlases.get("bunpro"));
        if (map.words.length) showMyMap(type,map);
      } catch { $("notice").textContent=t(unplaced); }
    }
    binding.ready(Boolean(snapshot),atlases.has(type)?t("myBunpro.savedHere",{summary:summary(atlases.get(type))}):"");
  }
  const opening=fallbackCollection();
  // A shared link can name the collection, geography, date, word, zoom and projection.
  const shared=readShareState(location.search);
  // A personal collection lives on one device, so a link to someone else's opens the default map.
  const available=type=>atlases.has(type) || type==="sample" || (type==="personal" && personal.length>0);
  const atlasType=shared.atlas && available(shared.atlas)?shared.atlas:opening;
  setCollection(atlasType,true,shared.geography,false);
  const sharedDate=shared.date!==null && dates.includes(shared.date)?shared.date:null;
  if (requested.history) enterHistory(null,sharedDate??date);
  else if (sharedDate!==null) {date=sharedDate;refreshField();}
  route();
  restoreView(shared);
  if (!shared.word) showCoach();
  shareDefaults={atlas:opening};
  syncShareUrl();
}
function restoreView(shared) {
  if (shared.globe) {
    changeProjection(true);
    if (shared.center && !shared.word) {faceWorldPoint(shared.center);globeOriented=true;renderProjection();renderMarks();}
  }
  const word=findWord(rows(),shared.word);
  if (word && word.status==="studied" && placed(word) && view==="atlas") {
    openRecord(word);
    if (shared.zoom) {
      chart.center(tilted?{x:7,y:4.5}:selected,shared.zoom);
      renderProjection();renderMarks();
    }
  } else if (shared.zoom) {
    chart.center(tilted?{x:7,y:4.5}:shared.center??{x:7,y:4.5},shared.zoom);
    renderProjection();renderMarks();
  }
}
start();
