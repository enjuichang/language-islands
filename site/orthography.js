import {cell} from "./terrain.js";

export const spellingVersion="orthographic-ridges-v1";
const han=/[\p{Script=Han}々]/u;
const lexical=/[\p{L}\p{M}ー々]+/gu;
const compare=(a,b)=>a<b?-1:a>b?1:0;
const idOf=w=>String(w.source_item_id??JSON.stringify([w.word,w.reading,w.en]));
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
function unit(text) {
  let h=2166136261;
  for (const ch of text) h=Math.imul(h^ch.codePointAt(0),16777619);
  h=Math.imul(h^(h>>>16),0x85ebca6b);
  return ((h^(h>>>13))>>>0)/4294967296;
}

// Keep kana scripts distinct. A single kana shared by two longer forms is
// weak evidence; a repeated sequence or a shared kanji is much stronger.
function features(forms) {
  const weights=new Map();
  for (const form of forms) for (const run of form.normalize("NFKC").match(lexical)??[]) {
    const chars=[...run];
    for (let i=0;i<chars.length;i++) for (let n=1;n<=Math.min(3,chars.length-i);n++) {
      const token=chars.slice(i,i+n).join("");
      const kanaEnding=han.test(run) && !han.test(token) && i+n===chars.length;
      const weight=n===1?(han.test(token)?5:chars.length===1?1:.08):kanaEnding?1.2:n===2?5:7;
      weights.set(token,Math.max(weights.get(token)??0,weight));
    }
  }
  return weights;
}

function writtenForms(word) {
  const aliases=Array.isArray(word.aliases)?word.aliases:[];
  return [word.word,...aliases.filter(v=>typeof v==="string" && v)];
}

function spellingGraph(entries,positions) {
  const index=new Map(),norms=new Map();
  for (const e of entries) for (const token of e.features.keys()) {
    if (!index.has(token)) index.set(token,[]);
    index.get(token).push(e);
  }
  for (const e of entries) {
    let length=0;
    for (const [token,weight] of e.features) {
      const w=weight*(1+Math.log((entries.length+1)/(index.get(token).length+1)));
      e.features.set(token,w);length+=w*w;
    }
    norms.set(e.id,Math.sqrt(length)||1);
  }
  for (const e of entries) {
    const overlaps=new Map();
    for (const [token,w] of e.features) for (const other of index.get(token)) {
      if (other===e) continue;
      const value=other.features.get(token);
      overlaps.set(other,(overlaps.get(other)??0)+value*w);
    }
    const ranked=[...overlaps].map(([other,dot])=>({id:other.id,score:dot/(norms.get(other.id)*norms.get(e.id))}))
      .filter(n=>n.score>=.085).sort((a,b)=>b.score-a.score || compare(a.id,b.id));
    e.near=ranked.slice(0,12);
    e.anchor=ranked.find(n=>positions.has(n.id));
  }
}

function site(seed) {
  return {x:1+12*unit("x/"+seed),y:.8+7.4*unit("y/"+seed)};
}
function offset(center,along,across,angle) {
  return {x:clamp(center.x+along*Math.cos(angle)-across*Math.sin(angle),.45,13.55),
    y:clamp(center.y+along*Math.sin(angle)+across*Math.cos(angle),.4,8.6)};
}

// Place unrelated spelling families across open water. Try a small set of
// seeded locations and choose the one with the most room for this ridge.
function ridgeSite(id,radius,sites) {
  let best=site(id),clearance=-Infinity;
  for (let k=0;k<36;k++) {
    const p=k?site(id+"/"+k):best;
    let gap=Math.min(p.x,14-p.x,p.y,9-p.y)-radius;
    for (const other of sites) {
      const dx=p.x-other.x,dy=p.y-other.y;
      gap=Math.min(gap,Math.sqrt(dx*dx+dy*dy)-other.radius-radius);
      if (gap<=clearance) break;
    }
    if (gap>clearance) {best=p;clearance=gap;}
  }
  return best;
}

// The initial reference fit forms small ridges around spelling exemplars.
// A saved point is immutable within this version, even if its neighbors change.
export function spellingLayout(words,saved=null) {
  const byId=new Map();
  for (const word of words) {
    const id=idOf(word),forms=writtenForms(word);
    if (!byId.has(id)) byId.set(id,{id,forms:new Set(),word});
    for (const form of forms) byId.get(id).forms.add(form);
  }
  const reference=new Map(byId),positions=new Map();
  if (saved?.version===spellingVersion && Array.isArray(saved.points)) {
    for (const p of saved.points) {
      if (!p || typeof p.id!=="string" || !Number.isFinite(p.x) || !Number.isFinite(p.y) ||
          p.x<0 || p.x>14 || p.y<0 || p.y>9) continue;
      positions.set(p.id,{x:p.x,y:p.y});
      if (!reference.has(p.id) && Array.isArray(p.forms)) {
        reference.set(p.id,{id:p.id,forms:new Set(p.forms.filter(f=>typeof f==="string"))});
      }
    }
  }
  const entries=[...reference.values()].sort((a,b)=>compare(a.id,b.id));
  for (const e of entries) e.features=features(e.forms);
  spellingGraph(entries,positions);
  // New words anchor to the strongest already fitted spelling neighbor.
  const additions=entries.filter(e=>!positions.has(e.id));
  const extensions=[];
  for (const e of additions) {
    const neighbor=e.anchor;
    if (neighbor) extensions.push([e.id,offset(positions.get(neighbor.id),.10+.14*unit(e.id),0,2*Math.PI*unit("bearing/"+e.id))]);
  }
  for (const [id,p] of extensions) positions.set(id,p);
  const strength=e=>e.near.reduce((sum,n)=>sum+n.score,0);
  const ranked=additions.map(e=>({e,strength:strength(e)})).sort((a,b)=>b.strength-a.strength || compare(a.e.id,b.e.id));
  const sites=[...positions.values()].map(p=>({...p,radius:.08}));
  for (const {e} of ranked) {
    if (positions.has(e.id)) continue;
    const family=e.near.filter(n=>!positions.has(n.id));
    const radius=family.length ? .10+.052*Math.floor(family.length/2):.06;
    const center=ridgeSite(e.id,radius,sites),angle=2*Math.PI*unit("axis/"+e.id);
    sites.push({...center,radius});positions.set(e.id,center);
    for (const [i,n] of family.entries()) {
      const along=(i%2?1:-1)*(.075+.052*Math.floor(i/2));
      positions.set(n.id,offset(center,along,.14*(unit(n.id)-.5),angle));
    }
  }
  const points=[...positions].map(([id,xy])=>({id,...xy,forms:[...(reference.get(id)?.forms??[])]}));
  return {snapshot:{version:spellingVersion,points},words:entries.filter(e=>byId.has(e.id)).map(e=>({
    ...e.word,...positions.get(e.id),
    status:e.word.status==="review" && e.word.reason==="Awaiting reference placement"?e.word.intended_status:e.word.status,
    aliases:[...e.forms].filter(f=>f!==e.word.word),
    spellingId:e.id,spellingNeighbors:e.near.map(n=>n.id)
  }))};
}

function sharedForm(words) {
  const counts=new Map();
  for (const w of words) for (const [token,weight] of features(writtenForms(w))) {
    if (weight<1) continue;
    counts.set(token,(counts.get(token)??0)+1);
  }
  const candidates=[...counts].filter(([,n])=>n>=2);
  const score=([s,n])=>n*(1+.22*([...s].length-1))*(han.test(s)?1.35:1);
  candidates.sort((a,b)=>score(b)-score(a)||compare(a[0],b[0]));
  return candidates[0]?.[0]??null;
}

export function spellingRegions(active,land,field) {
  const regions=new Map();
  for (const w of active) {
    const id=land.ids[cell(w)];
    if (!id) continue;
    if (!regions.has(id)) regions.set(id,[]);
    regions.get(id).push(w);
  }
  return [...regions].map(([id,words])=>{
    const form=sharedForm(words);
    const members=form?words.filter(w=>writtenForms(w).some(f=>f.normalize("NFKC").includes(form))):words;
    const anchors=[...members].sort((a,b)=>field[cell(b)]-field[cell(a)]||compare(a.spellingId,b.spellingId));
    const examples=[...new Set(anchors.map(w=>w.word))].slice(0,3);
    const matching=new Set(members);
    const ja=form??examples[0],en=examples.join(" · "),{x,y}=anchors[0];
    return {id,ja,en,zh:"",words,form,examples,anchors:[...anchors,...words.filter(w=>!matching.has(w))],
      members:words.length,summits:[{id,ja,en,zh:"",x,y,labelY:y,members:words.length}]};
  }).sort((a,b)=>b.members-a.members||a.id-b.id);
}
