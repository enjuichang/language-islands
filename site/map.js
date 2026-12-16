import {cell, width, height, scale} from "./terrain.js";
import {contourRings,nearestLandSample} from "./contours.js";
import {mixedStripe,unknownColor,newLandColor} from "./proficiency.js";
import {clampY,worldTransform,wrapWorldX} from "./viewport.js";

export const terrainColors = [
  [198,222,212],[186,215,204],[171,205,193],[153,193,181],[129,171,157],
  [65,97,76],[205,183,134],[184,184,124],[164,181,124],[145,172,119],
  [126,159,111],[104,144,103],[84,127,96],[69,109,85],
  [81,106,87],[99,111,93],[118,119,101],
];
export const terraces=[.07,.20,.40,.66,.87,1.09,1.33,1.75,2.60,4.0];
const seaLevels=[-1.3,-.86,-.53,-.27];
const rgb=color=>"rgb("+color.join(",")+")";
const palette=terrainColors.map(rgb);
// The night sea chart: navy water, muted land and a pale coastline. Same order as terrainColors.
const dayColors=terrainColors.map(color=>[...color]);
const nightColors=[
  [20,38,50],[25,45,58],[31,53,67],[38,62,76],[48,75,88],
  [176,192,170],[126,117,90],[106,111,82],[95,107,80],[85,102,78],
  [76,96,75],[66,89,71],[58,81,66],[50,73,61],
  [62,79,68],[78,86,74],[96,97,85],
];
// Switches the shared palette in place, so the flat map and the globe both follow it.
// Charts and globe meshes built before the switch must be rebuilt.
export function setNight(on) {
  (on?nightColors:dayColors).forEach((color,i)=>{terrainColors[i].splice(0,color.length,...color);palette[i]=rgb(color);});
}
export const seaColor=()=>palette[0];

function bandPath(field,level,columns,offset) {
  const path=new Path2D();
  for (const ring of contourRings(field,level,columns,height)) {
    path.moveTo(ring[0][0]-offset,ring[0][1]);
    for (let i=1;i<ring.length;i++) path.lineTo(ring[i][0]-offset,ring[i][1]);
    path.closePath();
  }
  return path;
}

function thematicArtwork(theme,field,water) {
  const image=document.createElement("canvas");
  image.width=width;image.height=height;
  const ctx=image.getContext("2d"),pixels=ctx.createImageData(width,height);
  pixels.data.set(theme.tint);ctx.putImageData(pixels,0,0);
  const shorePatches=new Map(),mixed=new Path2D(),unrated=new Path2D();
  const continuous=theme.mode==="proficiency";
  const isMixed=i=>theme.mode==="jlpt" && theme.value[i]===5;
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const i=y*width+x;
    if (field[i]>=water) {
      if (isMixed(i)) mixed.rect(x-.5,y-.5,1,1);
      if (continuous && theme.value[i]<0) unrated.rect(x-.5,y-.5,1,1);
    }
    if (x===width-1 || y===height-1) continue;
    const corners=[i,i+1,i+width+1,i+width];
    if (corners.every(k=>field[k]<water) || corners.every(k=>field[k]>=water)) continue;
    // In a submerged corner's quadrant the diagonal separates the two possible
    // nearest land samples. Extend their fills up to the interpolated coastline.
    for (let j=0;j<4;j++) {
      if (field[corners[j]]>=water) continue;
      const cx=x+Number(j===1 || j===2),cy=y+Number(j>=2);
      const mx=x+.5,my=y+.5;
      for (const [ex,ey] of [[cx,my],[mx,cy]]) {
        const id=nearestLandSample(field,water,(cx+ex+mx)/3,(cy+ey+my)/3);
        const color=rgb(theme.tint.subarray(4*id,4*id+3));
        if (!shorePatches.has(color)) shorePatches.set(color,new Path2D());
        const path=shorePatches.get(color);
        // Fills and clips close each triangle. An explicit closePath() grows
        // costly on the few long paths of the five-color JLPT map.
        path.moveTo(cx,cy);path.lineTo(ex,ey);path.lineTo(mx,my);
        if (isMixed(id)) {mixed.moveTo(cx,cy);mixed.lineTo(ex,ey);mixed.lineTo(mx,my);}
      }
    }
  }
  const stripes=new Path2D();
  if (theme.mode==="jlpt") for (let k=0;k<width+height;k+=2) {
    stripes.moveTo(k,0);stripes.lineTo(k-height,height);
  }
  return {image,shorePatches,continuous,unrated,mixed,stripes};
}

// New land is a solid fill over terrain and JLPT colors. Over the stage ramp,
// whose warm end is close to amber, it is an outline and a hatch instead.
function historyMask(land,newLand,outlined) {
  const path=new Path2D(),mask=outlined?new Float64Array(width*height):null;
  for (let y=0;y<height;y++) {
    let start=-1;
    for (let x=0;x<=width;x++) {
      const i=y*width+x;
      const fresh=x<width && (newLand[i] || (!land.ids[i] &&
        (newLand[i-width] || newLand[i+width] || (x && newLand[i-1]) || (x+1<width && newLand[i+1]))));
      if (fresh && mask) mask[i]=1;
      if (fresh && start<0) start=x;
      if (!fresh && start>=0) {path.rect(start-.5,y-.5,x-start,1);start=-1;}
    }
  }
  if (!mask) return {fill:path};
  const hatch=new Path2D();
  for (let k=0;k<width+height;k+=3) {hatch.moveTo(k,0);hatch.lineTo(k-height,height);}
  return {fill:path,outline:bandPath(mask,.5,width,0),hatch};
}

export function chartTerrain(field,land,water,visibleTopics,slope,theme,newLand,spherical=false) {
  // Continue contours across the shared meridian. Their artificial closing
  // segments then fall outside the tile that is actually drawn.
  const padding=spherical?1:0,columns=width+2*padding;
  let contourField=field;
  if (spherical) {
    contourField=new Float64Array(columns*height);
    for (let y=0;y<height;y++) {
      const row=y*width,start=y*columns;
      contourField.set(field.subarray(row,row+width),start+1);
      contourField[start]=field[row+width-2];
      contourField[start+columns-1]=field[row+1];
    }
  }
  const cache=new Map();
  function path(t) {
    if (!cache.has(t)) cache.set(t,bandPath(contourField,t,columns,padding));
    return cache.get(t);
  }
  const sea=seaLevels.map(offset=>path(water+offset));
  const coast=path(water);
  const levels=theme?[.5,1,1.5]:terraces;
  const chart={field,water,theme:theme?thematicArtwork(theme,field,water):null,visibleTopics,hasWords:field.some(v=>v>0),sea,coast,
    hills:levels.map(q=>path(water+q/slope)),history:newLand?historyMask(land,newLand,theme?.mode==="proficiency"):null};
  chart.ink=chartInk(chart);
  return chart;
}

function drawBands(ctx,paths,colors) {
  for (const [i,path] of paths.entries()) {
    ctx.fillStyle=colors[i];ctx.fill(path,"evenodd");
  }
}

export function paint(canvas,chart,frame,viewport) {
  const ctx=canvas.getContext("2d");
  ctx.resetTransform();ctx.clearRect(0,0,canvas.width,canvas.height);
  const period=frame.w*frame.zoom;
  const first=Math.floor(-frame.left/period),end=Math.ceil((viewport.w-frame.left)/period);
  for (let copy=first;copy<end;copy++) {
    paintTile(ctx,chart,{...frame,left:frame.left+copy*period},viewport);
  }
}

function paintTile(ctx,chart,frame,viewport) {
  const rx=ctx.canvas.width/viewport.w,ry=ctx.canvas.height/viewport.h;
  const left=Math.round(frame.left*rx),right=Math.round((frame.left+frame.w*frame.zoom)*rx);
  // Give each device pixel to one tile so fractional pans leave no translucent join.
  ctx.save();ctx.beginPath();ctx.rect(left,frame.top*ry,right-left,frame.h*frame.zoom*ry);ctx.clip();
  ctx.fillStyle=palette[0];ctx.fillRect(left,0,right-left,ctx.canvas.height);
  worldTransform(ctx,frame,viewport,scale);
  drawBands(ctx,chart.sea,palette.slice(1,5));
  ctx.save();ctx.clip(chart.coast,"evenodd");
  ctx.fillStyle=palette[6];ctx.fillRect(-1,0,width+1,height-1);
  if (chart.theme) {
    ctx.imageSmoothingEnabled=chart.theme.continuous;
    ctx.drawImage(chart.theme.image,-.5,-.5);
    if (chart.theme.continuous) {ctx.fillStyle=unknownColor;ctx.fill(chart.theme.unrated);}
    for (const [color,path] of chart.theme.shorePatches) {ctx.fillStyle=color;ctx.fill(path);}
    ctx.save();ctx.clip(chart.theme.mixed);
    ctx.strokeStyle=mixedStripe;ctx.lineWidth=.55;ctx.stroke(chart.theme.stripes);ctx.restore();
  } else drawBands(ctx,chart.hills,palette.slice(7));
  if (chart.history?.hatch) {
    ctx.strokeStyle=newLandColor;
    ctx.save();ctx.clip(chart.history.fill);
    ctx.lineWidth=.9;ctx.stroke(chart.history.hatch);ctx.restore();
    ctx.lineWidth=1.1;ctx.lineJoin="round";ctx.stroke(chart.history.outline);
  } else if (chart.history) {ctx.fillStyle=newLandColor;ctx.fill(chart.history.fill);}

  ctx.restore();
  const pen=scale*14/(frame.w*frame.zoom);
  ctx.lineWidth=1.15*pen;ctx.strokeStyle=palette[5];ctx.lineJoin="round";ctx.stroke(chart.coast);
  if (chart.hasWords) {
    ctx.lineWidth=.52*pen;ctx.strokeStyle="#35563e54";
    for (const path of chart.hills) ctx.stroke(path);
  }
  ctx.fillStyle="#314e3b12";ctx.fill(chart.ink.grain);
  worldTransform(ctx,frame,viewport,100);
  drawInk(ctx,chart);
  drawNeatline(ctx,left,right,frame.top*ry,(frame.top+frame.h*frame.zoom)*ry,ry);
  ctx.restore();
}

// The double rule of a printed chart along the top and bottom edges, constant in screen pixels.
// The left and right edges wrap, so they have none.
function drawNeatline(ctx,left,right,top,bottom,ry) {
  ctx.resetTransform();
  ctx.globalAlpha=.7;ctx.strokeStyle=palette[5];
  for (const [inset,width] of [[.75,1.5],[4+1.5+.375,.75]]) {
    ctx.lineWidth=width*ry;ctx.beginPath();
    ctx.moveTo(left,top+inset*ry);ctx.lineTo(right,top+inset*ry);
    ctx.moveTo(left,bottom-inset*ry);ctx.lineTo(right,bottom-inset*ry);
    ctx.stroke();
  }
  ctx.globalAlpha=1;
}

function chartInk({field,water,theme}) {
  let rng=48523;
  const random=()=>((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/4294967296);
  const ripples=new Path2D(),hatches=new Path2D(),grain=new Path2D();
  // Etched water ripples and short hillside strokes stay inside the calculated bands.
  for (let j=0; j<25; j++) for (let i=0; i<38; i++) {
    const x = 14 + 36*i + random()*22, y = 14 + j*35 + random()*22;
    const value = field[cell({x:x/100,y:y/100})];
    const chance = random();
    if (value < water-.5 && chance < .13) {
      const ink=ripples;
      ink.moveTo(x-8,y); ink.quadraticCurveTo(x-3,y+4,x,y); ink.quadraticCurveTo(x+4,y+4,x+8,y);
      if (chance < .045) { ink.moveTo(x-2,y+5);ink.lineTo(x+6,y+5); }
    } else if (!theme && value > water+.22 && chance < .75) {
      const ink=hatches;
      ink.moveTo(x-4,y+4); ink.lineTo(x,y); ink.moveTo(x,y+4); ink.lineTo(x+3,y+1);
    }
  }
  for (let i=0;i<8000;i++) {
    const x=random()*(width-1),y=random()*(height-1);
    grain.rect(x,y,.07+random()*.1,.08);
  }
  return {ripples,hatches,grain};
}

function drawInk(ink,chart) {
  const {field,water,visibleTopics}=chart;
  ink.save();
  ink.lineWidth = 1.2;
  ink.strokeStyle = "#587e6943";
  ink.setLineDash([2,7]);
  ink.beginPath();
  for (let i = 1; i < 14; i++) { ink.moveTo(i*100,0); ink.lineTo(i*100,900); }
  for (let j = 1; j < 9; j++) { ink.moveTo(0,j*100); ink.lineTo(1400,j*100); }
  ink.stroke(); ink.setLineDash([]);
  ink.strokeStyle="#648b7c99";ink.lineWidth=1.4;ink.stroke(chart.ink.ripples);
  ink.strokeStyle="#496b4c8c";ink.lineWidth=1.3;ink.stroke(chart.ink.hatches);
  // Chart illustrations are ink decorations, independent of land connectivity.
  for (const topic of chart.theme?[]:visibleTopics) {
    const x=topic.x*100, y=topic.y*100;
    ink.save(); ink.translate(x,y-10); ink.scale(.9,1);
    ink.lineWidth=1.9; ink.lineJoin="round"; ink.strokeStyle="#355c49"; ink.fillStyle="#d1cf99";
    ink.beginPath();ink.moveTo(-34,10);ink.lineTo(-15,-11);ink.lineTo(-7,-5);ink.lineTo(4,-26);ink.lineTo(24,2);ink.lineTo(30,-3);ink.lineTo(41,11);ink.stroke();ink.fill();
    ink.beginPath();ink.moveTo(-23,0);ink.lineTo(-15,-11);ink.lineTo(-9,-4);ink.moveTo(-4,-12);ink.lineTo(1,-11);ink.lineTo(4,-17);ink.lineTo(8,-14);ink.lineTo(12,-14);
    ink.moveTo(4,-26);ink.lineTo(9,-5);ink.lineTo(17,9);ink.moveTo(8,-9);ink.lineTo(10,5);ink.stroke(); ink.restore();
  }
  if (chart.hasWords && field[cell({x:12.32,y:7.9})] < water-.7) drawBoat(ink,1228,790);
  ink.restore();
}
function drawBoat(ctx,x,y) {
  ctx.save();ctx.translate(x,y);ctx.rotate(-.08);ctx.lineJoin="round";ctx.lineWidth=2.4;ctx.strokeStyle="#426657";
  ctx.fillStyle="#fcf4d8";ctx.beginPath();ctx.moveTo(0,-46);ctx.quadraticCurveTo(-7,-25,-27,-9);ctx.quadraticCurveTo(-17,-9,-1,-6);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.moveTo(5,-38);ctx.quadraticCurveTo(14,-20,25,-9);ctx.lineTo(5,-8);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.moveTo(2,-49);ctx.lineTo(2,0);ctx.stroke();
  ctx.fillStyle="#b37651";ctx.beginPath();ctx.moveTo(-33,-3);ctx.quadraticCurveTo(-3,2,32,-7);ctx.lineTo(19,6);ctx.lineTo(-21,8);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(-32,13);ctx.quadraticCurveTo(-7,16,25,9);ctx.moveTo(-12,20);ctx.lineTo(15,17);ctx.stroke();ctx.restore();
}
export function position(node,x,y) {
  node.style.left = (100*x/14) + "%"; node.style.top = (100*y/9) + "%";
}
export function camera(ocean, plane, onViewChange = ()=>{}) {
  let maximum=3.5,orbit=null;
  let zoom=1, left=0, top=0, drag=null, dragged=false;
  let centerX=7,centerY=4.5;
  let w=0,h=0;
  function measure() {
    w=ocean.clientWidth;h=Math.min(ocean.clientHeight,w*.96);
  }
  function apply() {
    if (!ocean.clientWidth || !ocean.clientHeight) return;
    measure();
    if (!orbit) centerY=clampY(centerY,ocean.clientHeight,h,zoom);
    left=ocean.clientWidth/2-w*zoom*(orbit ? 0.5 : centerX/14);
    top=ocean.clientHeight/2-h*zoom*(orbit ? 0.5 : centerY/9);
    document.getElementById("zoom-out").disabled=zoom===1;
    document.getElementById("zoom-in").disabled=zoom===maximum;
    onViewChange(zoom);
  }
  function center(point,atZoom=maximum>4?4:1.65) {
    zoom=Math.max(1,Math.min(maximum,atZoom));
    centerX=wrapWorldX(point.x);
    measure();
    centerY=orbit||!h?point.y:clampY(point.y,ocean.clientHeight,h,zoom);
    apply();
  }
  function panBy(dx,dy) {
    if (orbit || !w || !h) return;
    const period=w*zoom;
    center({x:centerX-14*(dx%period)/period,y:centerY-9*dy/(h*zoom)},zoom);
  }
  function scaleBy(factor,x=ocean.clientWidth/2,y=ocean.clientHeight/2) {
    const next=Math.max(1,Math.min(maximum,zoom*factor));
    if (next===zoom || !w || !h) return;
    if (orbit) {zoom=next;apply();return;}
    const offset=1/zoom-1/next;
    center({x:centerX+14*(x-ocean.clientWidth/2)*offset/w,
      y:centerY+9*(y-ocean.clientHeight/2)*offset/h},next);
  }
  // On a tall, narrow screen the flat map fills the height instead of the width,
  // and horizontal wrapping supplies the rest. The globe always fits whole.
  function fillZoom() {
    measure();
    if (orbit || !h || ocean.clientHeight<h*1.15) return 1;
    return Math.min(maximum,ocean.clientHeight/h);
  }
  function reset() { center({x:7,y:4.5},fillZoom()); }
  document.getElementById("zoom-in").onclick=()=>scaleBy(1.4);
  document.getElementById("zoom-out").onclick=()=>scaleBy(1/1.4);
  document.getElementById("fit").onclick=reset;
  ocean.addEventListener("wheel",event=>{
    if (event.target.closest(".map-furniture,#empty-map")) return;
    event.preventDefault();const frame=ocean.getBoundingClientRect();
    if (!orbit && !event.ctrlKey && (event.shiftKey || Math.abs(event.deltaX)>Math.abs(event.deltaY))) {
      const unit=event.deltaMode===1?16:event.deltaMode===2?ocean.clientWidth:1;
      panBy(-(event.deltaX || event.deltaY)*unit,event.shiftKey?0:-event.deltaY*unit);
    } else if (event.deltaY) scaleBy(event.deltaY<0?1.12:1/1.12,event.clientX-frame.left,event.clientY-frame.top);
  },{passive:false});
  ocean.onpointerdown=event=>{
    if (!event.isPrimary || event.button!==0) return;
    dragged=false;
    if (event.target.closest(".map-furniture,#empty-map")) return;
    drag={x:event.clientX,y:event.clientY,id:event.pointerId};
  };
  ocean.onpointermove=event=>{
    if (!drag || event.pointerId!==drag.id) return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if (!dragged && Math.abs(dx)+Math.abs(dy)<=4) return;
    dragged=true;
    if (!ocean.hasPointerCapture(event.pointerId)) ocean.setPointerCapture(event.pointerId);
    drag.x=event.clientX;drag.y=event.clientY;
    if (orbit) {
      const radius=.43*Math.min(w,h)*zoom;
      orbit(dx/radius,dy/radius);
    } else panBy(dx,dy);
  };
  ocean.onpointerup=ocean.onpointercancel=event=>{if (drag?.id===event.pointerId) drag=null;};
  ocean.onlostpointercapture=event=>{if (event.target===ocean && drag?.id===event.pointerId) drag=null;};
  ocean.onpointerleave=()=>{if (!dragged) drag=null;};
  ocean.addEventListener("click",event=>{
    if (dragged && event.detail) {event.preventDefault();event.stopPropagation();}
  },true);
  new ResizeObserver(apply).observe(ocean);
  function watchDpr() {
    const media=matchMedia("(resolution: "+window.devicePixelRatio+"dppx)");
    media.addEventListener("change",()=>{watchDpr();apply();},{once:true});
  }
  watchDpr();
  function present() {
    plane.style.height=h+"px";
    plane.style.transform = 'translate('+left+'px,'+top+'px) scale('+zoom+')';
    plane.style.setProperty("--inverse",1/zoom);
  }
  return {reset,center,panBy,present,fitZoom:fillZoom,setMaximum(value){maximum=value;},setOrbit(handler){orbit=handler;apply();},
    get zoom(){return zoom;},get frame(){return {w,h,left,top,zoom};}};
}
