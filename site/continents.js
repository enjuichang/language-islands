import {topics as sampleTopics} from "./reference.js";
import {placed} from "./collection.js";

// Themes define membership. The current vocabulary determines the distance between themes.
export const continents=[
  {ja:"暮らし",en:"Everyday life",zh:"日常生活",topics:["暮らし","食べ物","買い物","住まい","衣服","飲み物","台所","食事"]},
  {ja:"人と社会",en:"People & society",zh:"人與社會",topics:["人々","家族","関係","仕事","学校","社会"]},
  {ja:"文化",en:"Culture & expression",zh:"文化與表達",topics:["遊び","会話","言葉","音楽","芸術","スポーツ","色","つなぎ言葉"]},
  {ja:"旅と動き",en:"Travel & movement",zh:"旅行與移動",topics:["動き","交通","方向","国と地域","旅行","手仕事","道具","鉄道","郵便"]},
  {ja:"時と思考",en:"Time & thought",zh:"時間與思考",topics:["時間","考え","暦","数","気持ち","様子","通信"]},
  {ja:"自然",en:"The natural world",zh:"自然世界",topics:["天気","動物","植物","自然","体","健康","登山"]},
];
const themes=new Map(continents.flatMap(theme=>theme.topics.map(topic=>[topic,theme])));
const pi=Math.PI;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=v=>{const length=Math.hypot(...v);return v.map(n=>n/length);};
const angle=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(a,b))));
function vector(lon,lat) {
  return [Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat)];
}
function atlasPoint(v) {
  return {x:7+7*Math.atan2(v[1],v[0])/pi,y:4.5-9*Math.asin(Math.max(-1,Math.min(1,v[2])))/pi};
}
const wordVector=word=>vector((word.x-7)*pi/7,(4.5-word.y)*pi/9);
export function surfaceDistance(a,b) {
  return angle(wordVector(a),wordVector(b))*9/pi;
}
export function surfaceCenter(words) {
  const sum=[0,0,0];
  for (const word of words) {
    const point=wordVector(word);
    for (let i=0;i<3;i++) sum[i]+=point[i];
  }
  return Math.hypot(...sum)>1e-8?atlasPoint(unit(sum)):words[0];
}
// Two interleaved rings give each theme a stable starting hemisphere.
// The slight tilt away from exact antipodes gives each pair a pull direction.
const seeds=[[-8,36],[52,-33],[112,35],[172,-36],[-128,34],[-68,-35]]
  .map(([lon,lat])=>vector((lon-16)*pi/180,lat*pi/180));

export function topicName(word) {
  return word.topic || sampleTopics.reduce((a,b)=>
    Math.hypot(a.x-word.x,a.y-word.y)<=Math.hypot(b.x-word.x,b.y-word.y)?a:b).ja;
}
const meaning=word=>word.semantic??word;
const themeOf=word=>themes.get(topicName(meaning(word)))??themes.get("様子");

export function meaningNeighbors(word,activeById) {
  const ranked=word.semantic?.neighbors??(word.neighbors??[]).map(id=>({id}));
  return ranked.filter(link=>activeById.has(link.id)).slice(0,8).map(link=>({...link,word:activeById.get(link.id)}));
}

function fitCenters(groups) {
  const pairs=[];
  for (const [i,a] of groups.entries()) for (const b of groups.slice(i+1)) {
    const shared=(a.links.get(b)??0)+(b.links.get(a)??0);
    const affinity=shared/(2*Math.sqrt(a.total*b.total)||1);
    const gap=Math.min(1,Math.hypot(a.x-b.x,a.y-b.y)/8);
    const distance=a.total && b.total
      ? .8*Math.exp(-8*affinity)+.2*gap : gap;
    pairs.push({a,b,target:(56+65*distance)*pi/180});
  }
  for (let pass=0;pass<60;pass++) {
    for (const g of groups) g.force=g.seed.map((s,i)=>.95*(s-g.center[i]));
    for (const {a,b,target} of pairs) {
      const arc=angle(a.center,b.center),cos=Math.cos(arc);
      const pull=(arc-target)/(Math.max(.02,Math.sin(arc))*groups.length);
      for (let i=0;i<3;i++) {
        a.force[i]+=pull*(b.center[i]-cos*a.center[i]);
        b.force[i]+=pull*(a.center[i]-cos*b.center[i]);
      }
    }
    for (const g of groups) g.center=unit(g.center.map((s,i)=>s+.24*g.force[i]));
  }
}

// Lift the neighborhood projection onto a tangent disk. Keep one scale on
// both axes. A smooth radial cap keeps isolated outliers on their hemisphere.
function lift(word,g) {
  const coord=meaning(word),dx=coord.x-g.x,dy=g.y-coord.y,r=Math.hypot(dx,dy);
  if (!r) return g.center;
  const arc=1.1*Math.tanh(r*g.scale/1.1);
  return g.center.map((v,i)=>Math.cos(arc)*v + Math.sin(arc)*(dx*g.east[i]+dy*g.north[i])/r);
}

export function continentalWords(words,studied=words) {
  const groups=new Map(),byId=new Map();
  for (const word of studied) {
    if (!placed(word)) continue;
    const theme=themeOf(word);
    if (!groups.has(theme)) {
      const seed=seeds[continents.indexOf(theme)];
      groups.set(theme,{theme,seed,center:seed,words:[],links:new Map(),total:0});
    }
    groups.get(theme).words.push(word);
    if (word.source_item_id!=null) byId.set(word.source_item_id,word);
  }
  const nodes=continents.map(theme=>groups.get(theme)).filter(Boolean);
  for (const g of nodes) {
    g.x=g.words.reduce((sum,w)=>sum+meaning(w).x,0)/g.words.length;
    g.y=g.words.reduce((sum,w)=>sum+meaning(w).y,0)/g.words.length;
    for (const word of g.words) for (const link of meaningNeighbors(word,byId)) {
      const other=groups.get(themeOf(link.word));
      g.links.set(other,(g.links.get(other)??0)+1);g.total++;
    }
  }
  fitCenters(nodes);
  for (const g of nodes) {
    const radii=g.words.map(w=>Math.hypot(meaning(w).x-g.x,meaning(w).y-g.y)).sort((a,b)=>a-b);
    g.scale=Math.min(.85,1.25/Math.max(.01,radii[Math.floor(.9*radii.length)]));
    const [x,y,z]=g.center,r=Math.hypot(x,y);
    g.east=[-y/r,x/r,0];g.north=[-z*x/r,-z*y/r,r];
    g.region={...g.theme,...atlasPoint(g.center)};
  }
  const initial=new Map();
  for (const g of nodes) for (const word of g.words) initial.set(word,lift(word,g));
  // Move each meaning cluster as a group so its internal neighborhood
  // survives the pull from related clusters on either side of a border.
  const clusters=new Map(),clusterOf=new Map();
  for (const [word,position] of initial) {
    if (word.semantic?.cluster==null) continue;
    const key=word.semantic.cluster;
    if (!clusters.has(key)) clusters.set(key,{home:groups.get(themeOf(word)).center,sum:[0,0,0],links:new Map()});
    const cluster=clusters.get(key);
    clusterOf.set(word,cluster);
    for (let i=0;i<3;i++) cluster.sum[i]+=position[i];
  }
  for (const cluster of clusters.values()) {
    cluster.origin=unit(cluster.sum);cluster.position=cluster.origin;
  }
  for (const [word,cluster] of clusterOf) {
    for (const link of meaningNeighbors(word,byId)) {
      const other=clusterOf.get(link.word);
      if (!other || other===cluster) continue;
      const weight=Math.exp(-60*link.distance);
      cluster.links.set(other,(cluster.links.get(other)??0)+weight);
    }
  }
  const patches=[...clusters.values()];
  const spacing=Math.min(.80,5.8/Math.sqrt(patches.length));
  for (let pass=0;pass<30;pass++) {
    for (const patch of patches) {
      const sum=[0,0,0];let total=0;
      for (const [other,weight] of patch.links) {
        total+=weight;
        for (let i=0;i<3;i++) sum[i]+=weight*other.position[i];
      }
      patch.force=patch.position.map((v,i)=>.32*(patch.origin[i]-v)+(total ? .18*(sum[i]/total-v):0));
    }
    // Distribute neighboring patches over real surface area, including the
    // poles. A small clearance resolves overlaps while linked patches attract.
    for (let i=0;i<patches.length;i++) for (let j=i+1;j<patches.length;j++) {
      const a=patches[i],b=patches[j],p=a.position,q=b.position;
      const squared=2*(1-dot(p,q));
      if (squared>=spacing*spacing || squared<1e-12) continue;
      const repel=.8*(spacing/Math.sqrt(squared)-1);
      for (let k=0;k<3;k++) {
        const push=repel*(p[k]-q[k]);
        a.force[k]+=push;b.force[k]-=push;
      }
    }
    for (const patch of patches) patch.position=unit(patch.position.map((v,i)=>v+.22*patch.force[i]));
  }
  // Leave a strait at the boundary of each pair of thematic regions. The
  // available angle depends on which other continents exist at this date.
  for (const patch of patches) {
    let radius=.87;
    for (const g of nodes) if (g.center!==patch.home) radius=Math.min(radius,.47*angle(g.center,patch.home));
    const arc=angle(patch.position,patch.home);
    if (arc<1e-6) continue;
    const limited=radius*Math.tanh(arc/radius), side=Math.sin(limited)/Math.sin(arc);
    patch.position=unit(patch.home.map((v,i)=>Math.cos(limited)*v+side*(patch.position[i]-Math.cos(arc)*v)));
  }
  return words.map(word=>{
    if (!placed(word)) return word;
    const g=groups.get(themeOf(word));
    if (!g) return word;
    let position=initial.get(word)??lift(word,g);
    const cluster=clusterOf.get(word);
    if (cluster) position=unit(cluster.position.map((v,i)=>v+.26*(position[i]-cluster.origin[i])));
    return {...word,topic:topicName(meaning(word)),continent:g.region,...atlasPoint(position)};
  });
}
