import {width,height,scale} from "./terrain.js";

// Edge pairs around a cell, ordered north, east, south, west. At a saddle
// each high corner keeps its own shoreline (four-connected land).
const segments=[
  [],[3,0],[0,1],[3,1],[1,2],[3,0,1,2],[0,2],[3,2],
  [2,3],[2,0],[0,1,2,3],[2,1],[1,3],[1,0],[0,3],[],
];
const mask=(a,b,c,d,t)=>(a>=t?1:0)|(b>=t?2:0)|(c>=t?4:0)|(d>=t?8:0);
function crossing(low,high,t) {
  if (low===-Infinity) return 1;
  if (high===-Infinity) return 0;
  return (t-low)/(high-low);
}

// Build closed rings once per density threshold. Edge keys, rather than
// floating-point coordinates, also join rings that pass exactly through a sample.
export function contourRings(field,t,cols=width,rows=height) {
  const stride=cols+2, nodes=new Map();
  const read=(x,y)=>x>=0 && x<cols && y>=0 && y<rows?field[y*cols+x]:-Infinity;
  for (let y=-1;y<rows;y++) for (let x=-1;x<cols;x++) {
    const a=read(x,y),b=read(x+1,y),c=read(x+1,y+1),d=read(x,y+1);
    const edges=segments[mask(a,b,c,d,t)];
    if (!edges.length) continue;
    const k=2*((y+1)*stride+x+1);
    const keys=[k,k+3,k+2*stride,k+1];
    function node(edge) {
      const id=keys[edge];
      if (!nodes.has(id)) {
        const X=edge===1?x+1:edge===3?x:x+crossing(edge===0?a:d,edge===0?b:c,t);
        const Y=edge===0?y:edge===2?y+1:y+crossing(edge===3?a:b,edge===3?d:c,t);
        nodes.set(id,{x:X,y:Y,links:[]});
      }
      return nodes.get(id);
    }
    for (let j=0;j<edges.length;j+=2) {
      const u=node(edges[j]),v=node(edges[j+1]);
      u.links.push(keys[edges[j+1]]);v.links.push(keys[edges[j]]);
    }
  }
  const rings=[];
  for (const first of nodes.keys()) {
    let id=first;const ring=[];
    while (nodes.has(id)) {
      const n=nodes.get(id);nodes.delete(id);ring.push([n.x,n.y]);
      id=nodes.has(n.links[0])?n.links[0]:n.links[1];
    }
    rings.push(ring);
  }
  return rings;
}

// A visual coast may run between a land sample and a water sample. Test its
// exact crossing segments before assigning the nearest eligible canonical cell.
export function coastCell(field,t,point) {
  const gx=point.x*scale,gy=point.y*scale;
  if (!(gx>=0 && gx<=width-1 && gy>=0 && gy<=height-1)) return -1;
  if (Number.isInteger(gx) && Number.isInteger(gy)) {
    const i=gy*width+gx;return field[i]>=t?i:-1;
  }
  const x=Math.min(width-2,Math.floor(gx)),y=Math.min(height-2,Math.floor(gy));
  const i=y*width+x,ids=[i,i+1,i+width+1,i+width];
  const [a,b,c,d]=ids.map(k=>field[k]),bits=mask(a,b,c,d,t);
  if (!bits) return -1;
  const u=gx-x,v=gy-y;
  if (bits!==15) {
    const edges=[[crossing(a,b,t),0],[1,crossing(b,c,t)],[crossing(d,c,t),1],[0,crossing(a,d,t)]];
    // Walk down the left edge to v, then across the scanline to u.
    let inside=v===0?a>=t:((1-v)*a+v*d)>=t;
    const pairs=segments[bits];
    for (let j=0;j<pairs.length;j+=2) {
      const [x1,y1]=edges[pairs[j]],[x2,y2]=edges[pairs[j+1]];
      if ((y1>v)!==(y2>v) && x1+(v-y1)*(x2-x1)/(y2-y1)<u) inside=!inside;
    }
    if (!inside) return -1;
  }
  return nearestLandSample(field,t,gx,gy);
}

// Inside a partially submerged square, both projections read the closest dry corner.
export function nearestLandSample(field,t,gx,gy) {
  const x=Math.min(width-2,Math.max(0,Math.floor(gx))),y=Math.min(height-2,Math.max(0,Math.floor(gy)));
  const u=gx-x,v=gy-y,i=y*width+x;
  const ids=[i,i+1,i+width+1,i+width];
  const distances=[u*u+v*v,(1-u)**2+v*v,(1-u)**2+(1-v)**2,u*u+(1-v)**2];
  let best=-1;
  for (let j=0;j<4;j++) if (field[ids[j]]>=t && (best<0 || distances[j]<distances[best])) best=j;
  return best<0?-1:ids[best];
}
