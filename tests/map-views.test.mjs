import assert from "node:assert/strict";
import test from "node:test";
import {cell, density, islands, coastChanges, reachesFootprint, width, height, scale} from "../site/terrain.js";
import {distributionMap,localDistribution} from "../site/proficiency.js";
import {continentalWords,continents,meaningNeighbors,surfaceCenter,surfaceDistance} from "../site/continents.js";
import {globeMesh, drawGlobe} from "../site/relief.js";
import {camera} from "../site/map.js";
import {groupSubtopics, subtopicLabels, subtopicZoom, wordLabels} from "../site/bunpro-map.js";
import {atDate} from "../site/collection.js";
import {bufferSize, clampY, screenPoint, worldPoint, wrapWorldX, nearestWorldX, motionPixels, settledPixels} from "../site/viewport.js";
import {contourRings, coastCell} from "../site/contours.js";
import {sample, topics} from "../site/reference.js";
import {readMapMode, openHistory, closeHistory, chooseColor, legendState} from "../site/map-mode.js";

test("a dated continent layout is reproducible and keeps offshore vocabulary",()=>{
  const input=[{x:5,y:4,topic:"動物",srs_stage:"beginner"},{x:5,y:4,topic:"動物",srs_stage:"master"},
    {x:11,y:7,topic:"動物",srs_stage:"master"},{x:5,y:4,topic:"家族",srs_stage:"expert"}];
  const words=continentalWords(input);
  assert.deepEqual(continentalWords(input.slice().reverse()).reverse(),words);
  assert.deepEqual(continentalWords(input,[input[0]])[0],continentalWords([input[0]])[0]);
  assert.notEqual(words[0].continent,words[3].continent);
  assert.equal(input[0].x,5);
  const land=islands(density(words,.1),1.8);
  assert.equal(land.ids[cell(words[2])],0);

});

test("history distinguishes new land, newly emerged islands and joins by overlap",()=>{
  const prior={ids:[5,0,8,0,0,0]},now={ids:[2,2,2,0,1,1]};
  const changes=coastChanges(now,prior);
  assert.deepEqual([...changes.newLand],[0,1,0,0,1,1]);
  assert.deepEqual(changes.joins,[2]);
  assert.equal(changes.count,2);assert.equal(changes.emerged,1);
  const focused=coastChanges(now,prior,[1,1,1,0,0,0]);
  assert.equal(focused.count,1);assert.equal(focused.emerged,0);
  assert.deepEqual([...focused.newLand],[0,1,0,0,0,0]);
  const baseline=coastChanges(prior,null);
  assert.equal(baseline.emerged,0);assert.ok(baseline.newLand.every(v=>v===0));
  const footprint=new Uint8Array(density([]).length);
  footprint[cell({x:7,y:4})]=1;
  assert.equal(reachesFootprint({x:7.5,y:4},footprint,.125),true);
  assert.equal(reachesFootprint({x:7.5,y:4.5},footprint,.125),false);
});

test("mutual semantic links pull continent centers closer with the same words and coordinates",()=>{
  const words=["天気","天気","暮らし","暮らし"].map((topic,i)=>({
    topic,x:i<2?5:8,y:4,source_item_id:String(i),neighbors:[String(i^1)],
  }));
  const gap=rows=>Math.hypot(rows[0].continent.x-rows[2].continent.x,rows[0].continent.y-rows[2].continent.y);
  const separate=continentalWords(words);
  const linked=continentalWords(words.map((w,i)=>({...w,neighbors:[String((i+2)%4)]})));
  assert.ok(gap(linked)+.5<gap(separate));
  for (const w of linked) {assert.ok(w.x>=0 && w.x<=14 && w.y>=0 && w.y<=9);}
  assert.deepEqual(continentalWords([]),[]);
});

test("semantic continent placement follows meaning, including neighbors across theme boundaries",()=>{
  const fixture=continents.flatMap((theme,i)=>[0,1].map(j=>({
    word:"同",reading:"どう",x:1,y:1,topic:"動物",source_item_id:String(2*i+j),
    semantic:{x:2+i+.1*j,y:3+i/3,topic:theme.topics[0],cluster:i,
      neighbors:[{id:String(2*((i+1)%6)),distance:.011},{id:String(2*i+1-j),distance:.018}]},
  })));
  const map=continentalWords(fixture);
  assert.equal(new Set(map.map(w=>w.continent)).size,6);
  const renamed=continentalWords(fixture.map((w,i)=>({...w,word:"別"+i,reading:"べつ",topic:"食べ物",x:12,y:7,srs_stage:"master"})));
  assert.deepEqual(renamed.map(w=>[w.x,w.y,w.continent.en]),map.map(w=>[w.x,w.y,w.continent.en]));
  const active=new Map(map.map(w=>[w.source_item_id,w]));
  const near=meaningNeighbors(map[0],active);
  assert.notEqual(near[0].word.continent,map[0].continent);
  assert.deepEqual(near.map(n=>n.distance),[.011,.018]);
  active.delete(near[0].id);
  assert.equal(meaningNeighbors(map[0],active)[0].word,map[1]);
  let gap=0;
  for (let row=.2;row<9;row+=.4) for (let col=.2;col<14;col+=.4) {
    gap=Math.max(gap,Math.min(...map.map(word=>surfaceDistance(word,{x:col,y:row}))));
  }
  assert.ok(gap<4.5,"a hemisphere must not be entirely empty when all six themes are present");
});

test("an earlier study date can expose a true neighbor outside the final top eight",()=>{
  const links=Array.from({length:11},(_,i)=>({id:String(i),distance:i/100}));
  const word={semantic:{neighbors:links}},byId=new Map(links.map(({id})=>[id,{source_item_id:id}]));
  assert.deepEqual(meaningNeighbors(word,byId).map(n=>n.id),links.slice(0,8).map(n=>n.id));
  byId.delete("1");byId.delete("2");
  assert.deepEqual(meaningNeighbors(word,byId).map(n=>n.id),["0","3","4","5","6","7","8","9"]);
});

test("spherical coasts, local distributions and island history cross the same longitude seam",()=>{
  const theme={},words=[{x:.025,y:3,continent:theme,srs_stage:"master"},
    {x:13.975,y:3,continent:theme,srs_stage:"beginner"}];
  const field=density(words,.15,undefined,true),land=islands(field,1.1,width,true);
  const left=cell({x:0,y:3}),right=cell({x:14,y:3});
  assert.equal(field[left],field[right]);assert.ok(field[left]>1.1);
  assert.equal(land.count,1);assert.equal(land.ids[left],land.ids[right]);
  const tagged=words.map((w,i)=>({...w,jlpt:i?"N5":"N1"}));
  for (const mode of ["proficiency","jlpt"]) {
    const map=distributionMap(tagged,.15,true,mode);
    assert.deepEqual(localDistribution(map,left),localDistribution(map,right));
    assert.ok(Math.abs(map.value[left]-(mode==="jlpt"?5:2))<1e-8);
  }
  const mask=new Uint8Array(field.length);
  mask[cell(words[1])]=1;
  assert.equal(reachesFootprint(words[0],mask,.15,true),true);
  assert.ok(surfaceDistance(surfaceCenter(words),{x:0,y:3})<.01);
  const pole=density([{x:12,y:0}],.1,undefined,true);
  assert.ok(pole.slice(0,width).every(v=>Math.abs(1-v)<1e-9));
});

test("the raised waterline submerges low ground and dense summits taper below the relief ceiling",()=>{
  const field=new Float64Array(width*height);
  field.set([1.8,2.5,2.6,3,10,33.6,1000]);
  const mesh=globeMesh(field,2.6,.2);
  assert.deepEqual([...mesh.radii.slice(0,3)],[1,1,1]);
  const [coast,hill,summit,dense]=mesh.radii.slice(3,7);
  assert.ok(1<coast && coast<hill && hill<summit && summit<dense);
  assert.ok(summit>1.06 && summit<1.075);
  assert.ok(dense<1.09);
  assert.equal(mesh.maxRadius,dense);
});

test("a globe hides its far side and picks the same geography after rotation and resize",()=>{
  const summit={x:7,y:4.5},field=density([summit,summit,summit],.3);
  const mesh=globeMesh(field,1.8,1);
  assert.ok(mesh.radii[cell(summit)]>1);
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};
  for (const [widthPx,heightPx] of [[360,260],[260,360]]) {
    const canvas={width:widthPx,height:heightPx,getContext:()=>ctx};
    for (const facing of [summit,{x:1,y:3},{x:13.97,y:6}]) {
      const globe=drawGlobe(canvas,mesh,{},facing);
      const front=globe.point(facing),back=globe.point({x:(facing.x+7)%14,y:9-facing.y});
      assert.equal(front.visible,true);assert.equal(back.visible,false);
      assert.ok(Math.abs(front.x-7)<1e-6 && Math.abs(front.y-4.5)<1e-6);
      assert.equal(globe.cellAt({x:0,y:0}),-1);
      const hit=globe.cellAt(front),rawDX=Math.abs(hit%width/scale-facing.x);
      assert.ok(hit>=0 && Math.hypot(Math.min(rawDX,14-rawDX),Math.floor(hit/width)/scale-facing.y)<.12);
    }
    const globe=drawGlobe(canvas,mesh,{},{x:7,y:4.5});
    const east=globe.point({x:10.5,y:4.5}),north=globe.point({x:7,y:0});
    assert.ok(Math.abs((east.x-7)*widthPx/14-(4.5-north.y)*heightPx/9)<.01);
  }
});

test("zoomed word labels avoid controls, hidden points, the viewport edge and each other",()=>{
  const words=[{word:"空",x:4,y:4},{word:"雲",x:4,y:4},{word:"雨",x:6,y:4,visible:false},
    {word:"遠い",x:13,y:8},{word:"海",x:3,y:2},{word:"山",x:6,y:2}];
  const frame={w:700,h:450,left:-100,top:-50,zoom:2},size={w:700,h:450};
  const reserved={l:180,t:130,r:225,b:175};
  const layout=zoom=>wordLabels(words,w=>w,{...frame,zoom},size,[reserved],s=>s.length*14);
  assert.equal(layout(1).length,0);
  const labels=layout(2);
  assert.ok(labels.length>=2);
  for (const [i,label] of labels.entries()) {
    assert.ok(label.l>=0 && label.r<=size.w && label.t>=0 && label.b<=size.h);
    assert.ok(!["雨","遠い","海"].includes(label.word.word));
    for (const other of [reserved,...labels.slice(0,i)]) {
      assert.ok(label.r<=other.l || label.l>=other.r || label.b<=other.t || label.t>=other.b);
    }
  }
});

test("subtopics contain studied words at the selected date and use a member as their geographic anchor",()=>{
  const groupsAt=date=>groupSubtopics(atDate(sample,date),topics);
  const baseline=groupsAt("");
  const rail=baseline.find(group=>group.en==="Rail");
  assert.equal(rail.ja,"鉄道");assert.equal(rail.zh,"鐵路");
  assert.ok(rail.words.some(w=>w.word==="駅"));
  assert.ok(baseline.every(group=>group.words.every(w=>!w.studied_on)));
  const latest=groupsAt("2026-12-10");
  assert.deepEqual(new Set(latest.flatMap(group=>group.words)),new Set(sample));
  const placed=continentalWords(sample);
  for (const group of groupSubtopics(placed,topics)) {
    assert.ok(group.words.every(w=>w.continent===group.continent));
    assert.deepEqual(new Set(group.anchors),new Set(group.words));
    const center=surfaceCenter(group.words),dist=w=>surfaceDistance(w,center);
    assert.equal(dist(group.anchors[0]),Math.min(...group.words.map(dist)));
  }
});

test("zoomed subtopics share label space with words and follow visible, level-matching members",()=>{
  const words=[
    {topic:"食事",word:"ご飯",x:3,y:3,jlpt:"N5",visible:false},
    {topic:"食事",word:"そば",x:5,y:3,jlpt:"N5"},
    {topic:"食事",word:"弁当",x:7,y:5,jlpt:"N4"},
    {topic:"鉄道",word:"駅",x:13,y:4,jlpt:"N5"},
    {topic:"天気",word:"雲",x:2,y:2,jlpt:"N4"},
  ];
  const groups=groupSubtopics(words,topics),viewport={w:700,h:450};
  const frame={...viewport,left:0,top:0,zoom:1.4};
  const layout=(view,occupied=[],level="N5")=>subtopicLabels(groups,w=>w,view,viewport,occupied,level,()=>60);
  assert.deepEqual(layout({...frame,zoom:subtopicZoom-.01}),[]);
  const occupied=[],labels=layout(frame,occupied);
  assert.deepEqual(labels.map(l=>l.anchor.word),["そば"]);
  assert.equal(occupied.length,1);
  assert.deepEqual(layout(frame,[{l:250,t:170,r:460,b:250}]),[]);
  assert.ok(layout({...frame,left:-390}).some(l=>l.anchor.word==="駅"));
  const n4=layout(frame,[],"N4");
  assert.deepEqual(new Set(n4.map(l=>l.anchor.word)),new Set(["弁当","雲"]));
  const wordPlates=wordLabels(words,w=>w,frame,viewport,occupied,()=>28,true);
  assert.ok(wordPlates.length>0);
  const [topic]=labels;
  assert.ok(wordPlates.every(w=>w.r<=topic.l || w.l>=topic.r || w.b<=topic.t || w.t>=topic.b));
});

test("the flat camera wraps drags and horizontal scrolling at every zoom, stops at the top and bottom border, preserves taps and fits the window height with Fit world",t=>{
  const controls=new Map(["fit","zoom-in","zoom-out"].map(id=>[id,{}]));
  const browser={
    document:{getElementById:id=>controls.get(id)},window:{devicePixelRatio:1},
    ResizeObserver:class {observe(){}},matchMedia:()=>({addEventListener(){}}),
  };
  for (const [key,value] of Object.entries(browser)) {
    const original=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if (original) Object.defineProperty(globalThis,key,original);else delete globalThis[key];});
  }
  const handlers={},ocean={clientWidth:400,clientHeight:700,
    getBoundingClientRect:()=>({left:0,top:0}),
    addEventListener(name,callback){handlers[name]=callback;},hasPointerCapture:()=>false,setPointerCapture(){}};
  const chart=camera(ocean,{});chart.reset();
  // Fit world fills a portrait window's height; the zoom-out button still reaches the whole map.
  const fitted=chart.frame;
  assert.ok(Math.abs(fitted.zoom-700/384)<1e-9);
  assert.equal(fitted.top,0);
  chart.center({x:7,y:4.5},1);
  const start=chart.frame;
  assert.equal(start.top,(700-start.h)/2);
  const label={closest:selector=>selector.includes("button")?label:null};
  const down={target:label,isPrimary:true,button:0,pointerId:1,clientX:40,clientY:70};
  ocean.onpointerdown(down);
  ocean.onpointermove({...down,clientX:42});
  assert.deepEqual(chart.frame,start);
  ocean.onpointermove({...down,clientX:100,clientY:110});
  ocean.onpointerup(down);
  // The map is shorter than the portrait window at zoom 1, so it stays centered.
  assert.deepEqual(chart.frame,{...start,left:start.left+60});
  let suppressed=false;
  const click={detail:1,preventDefault(){},stopPropagation(){suppressed=true;}};
  handlers.click(click);
  assert.equal(suppressed,true);
  ocean.onpointerdown(down);ocean.onpointerup(down);suppressed=false;handlers.click(click);
  assert.equal(suppressed,false);
  for (const id of ["zoom-in","zoom-out"]) controls.get(id).onclick();
  assert.deepEqual(chart.frame,{...start,left:start.left+60});
  chart.panBy(10000,-10000);
  const midpoint=()=>worldPoint({x:200,y:350},chart.frame);
  assert.ok(Math.abs(midpoint().x-4.9)<1e-10);
  assert.equal(midpoint().y,4.5);
  // Zoomed in, vertical panning stops with each map edge at the window edge.
  chart.center({x:7,y:4.5},3.5);
  chart.panBy(0,10000);
  assert.equal(chart.frame.top,0);
  chart.panBy(30,-10000);
  assert.ok(Math.abs(chart.frame.top+chart.frame.h*3.5-700)<1e-9);
  assert.ok(Math.abs(midpoint().x-(7-14*30/(400*3.5)))<1e-10);
  chart.center({x:7,y:.2},3.5);
  assert.equal(chart.frame.top,0);
  const wheel={target:label,deltaX:0,deltaY:0,deltaMode:0,preventDefault(){}};
  for (const zoom of [1,2,3.5]) {
    chart.center({x:.7,y:4},zoom);
    handlers.wheel({...wheel,deltaX:-40*zoom});
    assert.ok(Math.abs(midpoint().x-13.3)<1e-10);
    handlers.wheel({...wheel,shiftKey:true,deltaY:2040*zoom});
    assert.ok(Math.abs(midpoint().x-.7)<1e-10);
    assert.ok(Math.abs(midpoint().y-clampY(4,700,384,zoom))<1e-10);
    assert.equal(chart.zoom,zoom);
  }
  controls.get("fit").onclick();
  assert.deepEqual(chart.frame,fitted);
  // A landscape window keeps the whole map at zoom 1.
  ocean.clientWidth=900;ocean.clientHeight=600;
  controls.get("fit").onclick();
  assert.equal(chart.zoom,1);
});

test("the flat map's vertical center is clamped to its border or centered when the map is shorter than the window",()=>{
  // Overflow: 450 px map at zoom 2 in a 450 px window shows half the map.
  assert.equal(clampY(0,450,450,2),2.25);
  assert.equal(clampY(9,450,450,2),6.75);
  assert.equal(clampY(5,450,450,2),5);
  // Exactly filling or shorter than the window: centered.
  assert.equal(clampY(1,450,450,1),4.5);
  assert.equal(clampY(8,844,374,1),4.5);
  // After zooming in further the same edge stays pinned, with a narrower range.
  assert.equal(clampY(0,450,450,4),1.125);
  // After the window grows taller the range shrinks back.
  assert.equal(clampY(0,900,450,4),2.25);
});

test("words on each side of the seam project to adjacent screen positions and resolve to their original map cells",()=>{
  for (const center of [0,.25,13.875]) {
    const frame={w:700,h:450,left:350-center*100,top:0,zoom:2};
    const positions=[13.875,.125].map(x=>{
      const p=screenPoint({x:nearestWorldX(x,center),y:3},frame);
      assert.equal(wrapWorldX(worldPoint(p,frame).x),x);
      return p.x;
    });
    assert.equal(positions[1]-positions[0],25);
  }
  assert.equal(wrapWorldX(-28),0);
});

test("viewport transforms round trip through pan, zoom and resize within a fixed pixel budget",()=>{
  for (const viewport of [{w:503,h:789},{w:1920,h:978}]) for (const dpr of [1,2,3]) {
    for (const budget of [motionPixels,settledPixels]) {
      const size=bufferSize(viewport,dpr,budget);
      assert.ok(size.w*size.h<=budget);
      assert.ok(Math.abs(size.w/viewport.w-size.h/viewport.h)<.003);
      for (const zoom of [1,3.5,12]) {
        const frame={w:viewport.w,h:Math.min(viewport.h,.96*viewport.w),zoom,left:57-30*zoom,top:85-17*zoom};
        const world={x:4.2,y:7.3};
        const p=worldPoint(screenPoint(world,frame),frame);
        assert.ok(Math.hypot(p.x-world.x,p.y-world.y)<1e-12);
        assert.deepEqual(size,bufferSize({...viewport,zoom},dpr,budget));
      }
    }
  }
});

test("interpolated contours separate diagonal land and agree with coast picks inside every cell case",()=>{
  const field=new Float64Array(width*height),x=13,y=22,i=y*width+x;
  for (let mask=0;mask<16;mask++) {
    const vals=[1,2,8,4].map(bit=>mask&bit?3:0);
    field[i]=vals[0];field[i+1]=vals[1];field[i+width]=vals[2];field[i+width+1]=vals[3];
    const rings=contourRings(vals,1,2,2);
    if (mask===5 || mask===10) assert.equal(rings.length,2);
    function insideRing(ring,u,v) {
      let inside=false;
      for (let a=0,b=ring.length-1;a<ring.length;b=a++) {
        const [ax,ay]=ring[a],[bx,by]=ring[b];
        if ((ay>v)!==(by>v) && u<ax+(v-ay)*(bx-ax)/(by-ay)) inside=!inside;
      }
      return inside;
    }
    for (const u of [.08,.31,.48,.72,.94]) for (const v of [.11,.23,.44,.79,.96]) {
      const pick=coastCell(field,1,{x:(x+u)/scale,y:(y+v)/scale});
      assert.equal(pick>=0,rings.some(r=>insideRing(r,u,v)),[mask,u,v].join("/"));
      if (pick>=0) assert.ok(field[pick]>=1);
    }
  }
  const rings=contourRings([0,4,0,4],1,2,2);
  assert.ok(rings[0].some(([x,y])=>x===.25 && y===0));
  field[i]=1;assert.equal(coastCell(field,1,{x:x/scale,y:y/scale}),i);
});

test("a zoomed globe colors and picks both sides of a subcell shoreline, then reuses its buffers",()=>{
  const field=new Float64Array(width*height);
  for (let i=0;i<field.length;i++) field[i]=i%width>224?2:0;
  const mesh=globeMesh(field,1,1),newLand=Uint8Array.from(field,v=>Number(v>=1));
  let pixels,allocations=0;
  const ctx={createImageData(w,h){allocations++;return {data:new Uint8ClampedArray(w*h*4)};},putImageData(p){pixels=p.data;}};
  const canvas={width:541,height:361,getContext:()=>ctx},viewport={w:360,h:240};
  const frame={...viewport,zoom:12,left:-1980,top:-1320};
  const globe=drawGlobe(canvas,mesh,{newLand},{x:7,y:4.5},frame,viewport);
  for (const [x,land] of [[7.008,false],[7.024,true]]) {
    const p=globe.point({x,y:4.5}),screen=screenPoint(p,frame);
    assert.equal(p.visible,true);
    const hit=globe.cellAt(p);assert.ok(hit>=0);assert.equal(field[hit]>=1,land);
    const j=4*(Math.floor(screen.y*canvas.height/viewport.h)*canvas.width+Math.floor(screen.x*canvas.width/viewport.w));
    assert.equal(pixels[j]>pixels[j+2],land);assert.equal(pixels[j+3],255);
  }
  const {point,cellAt}=drawGlobe(canvas,mesh,{}, {x:11,y:4.5},frame,viewport);
  const edge=worldPoint({x:viewport.w-3,y:viewport.h*.48},frame);
  const hit=cellAt(edge);assert.ok(hit>=0);
  const back=point({x:4,y:4.5});assert.equal(back.visible,false);
  assert.equal(allocations,1);
});

test("the color map survives entering, rescoping and leaving History",()=>{
  let state={themeMode:"jlpt",replay:null,date:"2024-12-21"};
  state=openHistory(state,null,"2024-12-05");
  assert.equal(state.themeMode,"jlpt");assert.equal(state.date,"2024-12-05");
  assert.equal(state.replay.returnDate,"2024-12-21");
  state=chooseColor(state,"proficiency");
  assert.equal(state.themeMode,"proficiency");assert.equal(state.date,"2024-12-05");
  assert.equal(state.replay.returnDate,"2024-12-21");
  const island={name:"Rail"};
  state=openHistory(state,island,"");
  assert.equal(state.replay.scope,island);assert.equal(state.replay.returnDate,"2024-12-21");
  state=closeHistory(state);
  assert.deepEqual(state,{themeMode:"proficiency",replay:null,date:"2024-12-21"});
  assert.equal(closeHistory(state),state);
  assert.equal(chooseColor(state,"terrain").themeMode,null);
  assert.equal(chooseColor(state,"history").themeMode,null);
});

test("URLs choose the color map and History independently",()=>{
  assert.deepEqual(readMapMode("?mode=history"),{themeMode:null,history:true});
  assert.deepEqual(readMapMode("?mode=history&color=jlpt"),{themeMode:"jlpt",history:true});
  assert.deepEqual(readMapMode("?color=proficiency"),{themeMode:"proficiency",history:false});
  assert.deepEqual(readMapMode("?color=terrain&mode=history"),{themeMode:null,history:true});
  assert.deepEqual(readMapMode("?color=sepia"),{themeMode:null,history:false});
  assert.deepEqual(readMapMode(""),{themeMode:null,history:false});
});

test("the legend stays one block and adds New land to a thematic key",()=>{
  assert.deepEqual(legendState(null,false),{terrain:true,theme:false,history:false,newLandSwatch:false,hatched:false});
  assert.deepEqual(legendState(null,true),{terrain:false,theme:false,history:true,newLandSwatch:false,hatched:false});
  assert.deepEqual(legendState("jlpt",false),{terrain:false,theme:true,history:false,newLandSwatch:false,hatched:false});
  assert.deepEqual(legendState("jlpt",true),{terrain:false,theme:true,history:false,newLandSwatch:true,hatched:false});
  assert.deepEqual(legendState("proficiency",true),{terrain:false,theme:true,history:false,newLandSwatch:true,hatched:true});
});

test("the globe blends new land over the stage ramp and replaces JLPT and terrain colors",()=>{
  const summit={x:7,y:4.5,srs_stage:"beginner",jlpt:"N5"},words=[summit,summit,summit];
  const field=density(words,.3),mesh=globeMesh(field,1.8,1);
  const newLand=Uint8Array.from(field,v=>Number(v>=1.8));
  const centre=(material)=>{
    let pixels;
    const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(p){pixels=p.data;}};
    const canvas={width:200,height:200,getContext:()=>ctx};
    drawGlobe(canvas,mesh,material,summit);
    const j=4*(100*200+100);return [...pixels.slice(j,j+3)];
  };
  assert.equal(newLand[cell(summit)],1);
  const stage=distributionMap(words,.3,false,"proficiency"),level=distributionMap(words,.3,false,"jlpt");
  const plain=centre({theme:stage}),fresh=centre({theme:stage,newLand});
  const amber=centre({newLand}),jlpt=centre({theme:level,newLand});
  assert.deepEqual(jlpt,amber);
  for (let c=0;c<3;c++) {
    // Beginner blue stays visible: the blend lies between the stage and amber.
    assert.ok(Math.min(plain[c],amber[c])-1<=fresh[c] && fresh[c]<=Math.max(plain[c],amber[c])+1);
  }
  assert.notDeepEqual(fresh,amber);assert.notDeepEqual(fresh,plain);
  assert.ok(fresh[2]>amber[2]+20);
});

test("a themed map assembles the terrain field from its category kernels",()=>{
  const words=[{x:3,y:4,srs_stage:"beginner",jlpt:"N5"},{x:3.2,y:4.1,srs_stage:"master",jlpt:"Unranked"},
    {x:13.9,y:2,srs_stage:"",jlpt:"N1"},{x:.1,y:2,srs_stage:"expert",jlpt:"N3"}];
  for (const spherical of [false,true]) {
    const field=density(words,.2,undefined,spherical);
    for (const mode of ["jlpt","proficiency"]) {
      const map=distributionMap(words,.2,spherical,mode,true);
      assert.equal(distributionMap(words,.2,spherical,mode).field,undefined);
      assert.ok(map.field.every((v,i)=>Math.abs(v-field[i])<=1e-12*Math.max(1,field[i])));
    }
  }
});
