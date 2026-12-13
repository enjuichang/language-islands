import {screenPoint} from "./viewport.js";
import {cell} from "./terrain.js";
import {markerColor} from "./proficiency.js";
import {topicName,surfaceCenter,surfaceDistance} from "./continents.js";

// Calibrated once against the first personal reference projection.
export const bunproBandwidth = 0.10;
export const subtopicZoom = 1.35;
export const wordDetailZoom = 2.5;

export function groupSubtopics(words, names) {
  const labels=new Map(names.map(name=>[name.ja,name]));
  const groups=new Map();
  for (const word of words) {
    const ja=topicName(word);
    if (!groups.has(ja)) groups.set(ja,{ja,en:"",zh:"",...labels.get(ja),continent:word.continent,words:[]});
    groups.get(ja).words.push(word);
  }
  for (const group of groups.values()) {
    const x=group.words.reduce((sum,w)=>sum+w.x,0)/group.words.length;
    const y=group.words.reduce((sum,w)=>sum+w.y,0)/group.words.length;
    const center=group.continent?surfaceCenter(group.words):{x,y};
    const distance=group.continent?w=>surfaceDistance(w,center):w=>(w.x-x)**2+(w.y-y)**2;
    // Use actual members as label anchors, closest to the group center first.
    group.anchors=[...group.words].sort((a,b)=>distance(a)-distance(b));
  }
  return [...groups.values()].sort((a,b)=>b.words.length-a.words.length);
}

function labelFits(box,viewport,occupied,gap) {
  return box.l>=4 && box.r<=viewport.w-4 && box.t>=2 && box.b<=viewport.h-2 &&
    !occupied.some(a=>box.l<a.r+gap && box.r>a.l-gap && box.t<a.b+gap && box.b>a.t-gap);
}

export function subtopicLabels(groups, pointOf, frame, viewport, occupied, level, measure, preferred=null) {
  if (frame.zoom<subtopicZoom) return [];
  const candidates=[];
  for (const group of groups) {
    const visible=[];
    for (const word of group.anchors) {
      if (level && word.jlpt!==level) continue;
      const p=pointOf(word);
      if (p.visible===false) continue;
      const x=frame.left+p.x*frame.w*frame.zoom/14,y=frame.top+p.y*frame.h*frame.zoom/9;
      if (x>=4 && x<=viewport.w-4 && y>=4 && y<=viewport.h-4) visible.push({word,x,y});
    }
    if (visible.length) candidates.push({group,visible});
  }
  candidates.sort((a,b)=>Number(b.group===preferred)-Number(a.group===preferred) || b.visible.length-a.visible.length);
  const detailed=frame.zoom>=wordDetailZoom;
  const limit=Math.max(2,Math.ceil(viewport.w*viewport.h/(detailed?95000:45000)));
  const result=[];
  for (const {group,visible} of candidates) {
    const width=Math.min(170,Math.ceil(measure(group))+18);
    for (const {word,x,y} of visible) {
      const l=Math.max(4,Math.min(viewport.w-width-4,x-width/2));
      const box={l,r:l+width,t:y-21,b:y+18};
      if (!labelFits(box,viewport,occupied,detailed?16:9)) continue;
      result.push({group,anchor:word,...box});occupied.push(box);break;
    }
    if (result.length>=limit) break;
  }
  return result;
}

export function describeIslands(words, land, field, labels) {
  const regions = new Map();
  for (const word of words) {
    const id = land.ids[cell(word)];
    if (!id) continue;
    if (!regions.has(id)) regions.set(id,{id, words:[], votes:new Map(), peak:word});
    const region = regions.get(id);
    region.words.push(word);
    region.votes.set(word.topic,(region.votes.get(word.topic) || 0) + 1);
    if (field[cell(word)] > field[cell(region.peak)]) region.peak = word;
  }
  const byName = new Map(labels.map(t=>[t.ja,t]));
  const distance=words[0]?.continent?surfaceDistance:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  return [...regions.values()].sort((a,b)=>b.words.length-a.words.length).map(region=>{
    // Name the local peaks within a connected coast. A single coast can span several meanings.
    const summits=[];
    const ordered=[...region.words].sort((a,b)=>field[cell(b)]-field[cell(a)]);
    for (const peak of ordered) {
      if (summits.some(s=>distance(s,peak)<.92)) continue;
      const votes=new Map();
      const neighborhood=region.words.filter(w=>distance(w,peak)<.38);
      for (const w of neighborhood) votes.set(w.topic,(votes.get(w.topic)||0)+1);
      const [winner,support]=[...votes].sort((a,b)=>b[1]-a[1])[0];
      const name=byName.get(winner);
      if (!name || support/neighborhood.length<.34 || support<3 || summits.some(s=>s.ja===name.ja)) continue;
      summits.push({...name,id:region.id,x:peak.x,y:peak.y,labelY:peak.y,members:neighborhood.length});
      if (summits.length===3) break;
    }
    if (!summits.length) {
      const peak=region.peak;
      const [winner,votes]=[...region.votes].sort((a,b)=>b[1]-a[1])[0];
      const name=votes/region.words.length>=.30 ? byName.get(winner) : null;
      summits.push({id:region.id,x:peak.x,y:peak.y,labelY:peak.y,members:region.words.length,
        ja:name?.ja||peak.word,en:name?.en||peak.en.split(/[,;(]/)[0].trim(),zh:name?.zh||peak.zh_Hant});
    }
    return {id:region.id,members:region.words.length,ja:summits.map(s=>s.ja).join("・"),summits};
  });
}

export function spacedLabels(regions, boxWidth, boxHeight, zoom, project=point=>point,minimum=3) {
  const visible=[],positions=[];
  const peaks=[...regions.map(r=>r.summits[0]),...regions.flatMap(r=>r.summits.slice(1))];
  for (const region of peaks) {
    const p=project(region);
    if (p.visible===false || region.members<minimum) continue;
    const crowded=positions.some(other=>Math.abs(other.x-p.x)*boxWidth*zoom/14 < 104
      && Math.abs(other.y-p.y)*boxHeight*zoom/9 < 46);
    if (!crowded) {visible.push(region);positions.push(p);}
    if (visible.length>=Math.ceil(8*zoom)) break;
  }
  return visible;
}

export function dotRadius(frame,thematic) {
  const radius=(thematic && frame.zoom>1.35?2.8:frame.zoom>1.6?2.5:1.6)*Math.sqrt(frame.zoom);
  return Math.min(thematic?5:4.5,radius);
}

export function plotVocabulary(canvas,words,selected,level,frame,viewport,pointOf,themeMode) {
  const ctx=canvas.getContext("2d");
  ctx.resetTransform();ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.setTransform(canvas.width/viewport.w,0,0,canvas.height/viewport.h,0,0);
  const radius=dotRadius(frame,Boolean(themeMode));
  ctx.lineWidth=.8;
  // Batch equal paints. Skip offscreen words before adding a path.
  const paths=new Map();
  for (const word of words) {
    if (word===selected) continue;
    const point=pointOf(word);
    if (point.visible===false) continue;
    const {x,y}=screenPoint(point,frame);
    if (x < -radius || y < -radius || x>viewport.w+radius || y>viewport.h+radius) continue;
    const matches=!level || word.jlpt===level;
    const color=themeMode ? markerColor(word,themeMode)+(matches?"":"38") :
      matches?(level?"#8a3c20":"#325742a8"):"#52715a28";
    if (!paths.has(color)) paths.set(color,new Path2D());
    const path=paths.get(color);path.moveTo(x+radius,y);path.arc(x,y,radius,0,2*Math.PI);
  }
  for (const [color,path] of paths) {
    ctx.fillStyle=color;ctx.fill(path);
    if (themeMode && color.length===7) {ctx.strokeStyle="#253d4866";ctx.stroke(path);}
  }
}

// Word labels live in screen pixels so zooming increases separation without inflating text.
export function wordLabels(words, pointOf, frame, viewport, occupied, measure, withSubtopics=false) {
  const {zoom,w,h,left,top}=frame;
  if (zoom<subtopicZoom) return [];
  const detailed=zoom>=wordDetailZoom;
  const areaPerLabel=detailed?8500:withSubtopics?48000:16000;
  const labels=[],gap=detailed?7:20,limit=Math.max(6,Math.ceil(viewport.w*viewport.h/areaPerLabel));
  for (const word of words) {
    const p=pointOf(word);
    if (p.visible===false) continue;
    const x=left+p.x*w*zoom/14,y=top+p.y*h*zoom/9;
    if (x<4 || x>viewport.w-4 || y<14 || y>viewport.h-14) continue;
    const size=Math.min(185,Math.ceil(measure(word.word))+14);
    for (const l of [x+6,x-6-size]) {
      const box={l,t:y-12,r:l+size,b:y+12};
      if (!labelFits(box,viewport,occupied,gap)) continue;
      labels.push({word,...box});occupied.push(box);break;
    }
    if (labels.length>=limit) break;
  }
  return labels;
}
