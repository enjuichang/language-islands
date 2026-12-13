import {width,height,scale} from "./terrain.js";

import {nearestLandSample} from "./contours.js";
import {stripeRGB} from "./proficiency.js";
import {terrainColors,terraces} from "./map.js";
import {screenPoint,worldPoint} from "./viewport.js";

const radians=Math.PI/180;
const latitude=y=>(4.5-y)*20*radians;
const longitude=x=>(x-7)*360/14*radians;
const cosLat=Array.from({length:height},(_,i)=>Math.cos(latitude(i/scale)));
const sinLat=Array.from({length:height},(_,i)=>Math.sin(latitude(i/scale)));
const cosLon=Array.from({length:width},(_,i)=>Math.cos(longitude(i/scale)));
const sinLon=Array.from({length:width},(_,i)=>Math.sin(longitude(i/scale)));
// Radial elevation and its normal are independent of the viewing direction.
export function globeMesh(field,waterline,slopeScale,spherical=false) {
  const count=field.length;
  const radii=Float32Array.from(field,v=>{
    const rise=Math.max(0,v-waterline)*slopeScale;
    // Keep a gentle rise at the coast and taper toward a 9% ceiling in dense clusters.
    return 1+.09*rise/(1.8+rise);
  });
  const maxRadius=radii.reduce((highest,r)=>Math.max(highest,r),1);
  const east=new Float32Array(count),south=new Float32Array(count),normal=new Float32Array(count);
  for (let i=0;i<count;i++) {
    const x=i%width,y=Math.floor(i/width);
    const dx=radii[x<width-1?i+1:spherical?i-width+2:i]-radii[x?i-1:spherical?i+width-2:i];
    const dy=radii[y<height-1?i+width:i]-radii[y?i-width:i];
    east[i]=dx*(width-1)/(4*Math.PI*Math.max(.02,cosLat[y])*radii[i]);
    south[i]=dy*(height-1)/(2*Math.PI*radii[i]);
    normal[i]=1/Math.hypot(1,east[i],south[i]);
  }
  return {field,waterline,slopeScale,radii,maxRadius,east,south,normal};
}

const buffersByCanvas=new WeakMap();
function frameBuffers(canvas,ctx) {
  let buffers=buffersByCanvas.get(canvas);
  if (!buffers) {
    const n=width*height;
    buffers={xs:new Float32Array(n),ys:new Float32Array(n),zs:new Float32Array(n),light:new Float32Array(n),
      sin:new Float64Array(width),cos:new Float64Array(width)};
    buffersByCanvas.set(canvas,buffers);
  }
  const {width:w,height:h}=canvas;
  if (buffers.w!==w || buffers.h!==h) {
    buffers.pixels=ctx.createImageData(w,h);
    buffers.depth=new Float32Array(w*h);buffers.hit=new Int32Array(w*h);
    buffers.w=w;buffers.h=h;
  }
  buffers.pixels.data.fill(0);buffers.depth.fill(-Infinity);buffers.hit.fill(-1);
  return buffers;
}
const historyColor=[239,168,83];
const defaultPalette=Array.from({length:Math.ceil(terraces.at(-1)*512)+1},(_,i)=>{
  let k=0;while (k<terraces.length && i/512>=terraces[k]) k++;
  return terrainColors[6+k];
});

// Rasterize into the visible viewport. Plane coordinates remain the public
// projection for HTML pins, vocabulary, picking, and switching back to the flat map.
export function drawGlobe(canvas,mesh,material,view,frame,viewport) {
  const ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
  viewport??={w,h};frame??={...viewport,left:0,top:0,zoom:1};
  const rx=w/viewport.w,ry=h/viewport.h,mid=screenPoint({x:7,y:4.5},frame);
  const radius=Math.min(.43,.495/mesh.maxRadius)*Math.min(frame.w,frame.h)*frame.zoom;
  const mx=mid.x*rx,my=mid.y*ry,rxWorld=radius*rx,ryWorld=radius*ry;
  const lon=longitude(view.x),lat=latitude(view.y);
  const cl=Math.cos(lon),sl=Math.sin(lon),cp=Math.cos(lat),sp=Math.sin(lat);
  const {xs,ys,zs,light,pixels,depth,hit,sin,cos}=frameBuffers(canvas,ctx);
  const {field,waterline,slopeScale,radii}=mesh,{theme,newLand}=material;
  const data=pixels.data;
  for (let col=0;col<width;col++) {
    sin[col]=sinLon[col]*cl-cosLon[col]*sl;cos[col]=cosLon[col]*cl+sinLon[col]*sl;
  }
  for (let row=0;row<height;row++) {
    const cy=cosLat[row],uy=sinLat[row];
    for (let col=0;col<width;col++) {
      const i=row*width+col,sa=sin[col],ca=cos[col];
      const ux=cy*sa,uz=cy*ca,up=uy*cp-uz*sp,front=uy*sp+uz*cp,r=radii[i];
      xs[i]=mx+rxWorld*r*ux;ys[i]=my-ryWorld*r*up;zs[i]=r*front;
      if (front<-.03) continue;
      const e=mesh.east[i],s=mesh.south[i],n=mesh.normal[i];
      const nx=ux-e*ca-s*uy*sa,ny=uy+s*cy,nz=uz+e*sa-s*uy*ca;
      light[i]=n*(-.46*nx+.45*(ny*cp-nz*sp)+.76*(ny*sp+nz*cp));
    }
  }
  function triangle(a,b,c,gx,gy) {
    const ax=xs[a],ay=ys[a],bx=xs[b]-ax,by=ys[b]-ay,cx=xs[c]-ax,cy=ys[c]-ay;
    const det=bx*cy-by*cx;
    if (det<.000001) return;
    const west=Math.max(0,Math.ceil(Math.min(ax,xs[b],xs[c])-.5));
    const east=Math.min(w-1,Math.floor(Math.max(ax,xs[b],xs[c])-.5));
    const north=Math.max(0,Math.ceil(Math.min(ay,ys[b],ys[c])-.5));
    const south=Math.min(h-1,Math.floor(Math.max(ay,ys[b],ys[c])-.5));
    if (west>east || north>south) return;
    const za=zs[a],zb=zs[b]-za,zc=zs[c]-za;
    const fa=field[a]-waterline,fb=field[b]-field[a],fc=field[c]-field[a];
    const la=light[a],lb=light[b]-la,lc=light[c]-la;
    const du=cy/det,dv=-by/det,duY=-cx/det,dvY=bx/det;
    const shoreWidth=Math.max(.000001,Math.hypot((du*fb+dv*fc)*rx,(duY*fb+dvY*fc)*ry));
    const x0=a%width-gx,y0=Math.floor(a/width)-gy;
    const xB=b%width-a%width,yB=Math.floor(b/width)-Math.floor(a/width);
    const xC=c%width-a%width,yC=Math.floor(c/width)-Math.floor(a/width);
    // Convert a one-CSS-pixel graticule into local grid distances.
    const lineX=Math.max(.0001,Math.hypot((du*xB+dv*xC)*rx,(duY*xB+dvY*xC)*ry));
    const lineY=Math.max(.0001,Math.hypot((du*yB+dv*yC)*rx,(duY*yB+dvY*yC)*ry));
    for (let y=north;y<=south;y++) {
      let u=(west+.5-ax)*du+(y+.5-ay)*duY,v=(west+.5-ax)*dv+(y+.5-ay)*dvY;
      for (let x=west;x<=east;x++,u+=du,v+=dv) {
        const wa=1-u-v;
        if (u<-.00001 || v<-.00001 || wa<-.00001) continue;
        const z=za+u*zb+v*zc,p=y*w+x;
        if (z<0 || z<depth[p]) continue;
        const f=fa+u*fb+v*fc,L=la+u*lb+v*lc,day=Math.max(0,L);
        // Select a sample on the same side of the visible waterline.
        const land=f>=0;
        let id=wa>=u && wa>=v?a:u>=v?b:c;
        if ((field[id]>=waterline)!==land) {
          let weight=-Infinity;
          if ((field[a]>=waterline)===land) {id=a;weight=wa;}
          if ((field[b]>=waterline)===land && u>weight) {id=b;weight=u;}
          if ((field[c]>=waterline)===land && v>weight) id=c;
        }
        depth[p]=z;
        const edge=1-Math.min(1,z),edge2=edge*edge,rim=edge2*edge2,j=4*p;
        const sx=gx+x0+u*xB+v*xC,sy=gy+y0+u*yB+v*yC;
        const nearest=Math.round(sy)*width+Math.round(sx);
        if ((field[nearest]>=waterline)===land) id=nearest;
        else if (land && theme) id=nearestLandSample(field,waterline,sx,sy);
        hit[p]=id;
        if (!land) {
          const shallows=Math.max(0,1+f/waterline);
          const haze=shallows*Math.sqrt(shallows);
          const meridian=sx*12/(width-1),parallel=sy*9/(height-1)-.5;
          const dx=Math.abs(meridian-Math.round(meridian))*(width-1)/12;
          const dy=Math.abs(parallel-Math.round(parallel))*(height-1)/9;
          const grid=9*Math.max(0,1-Math.min(dx/lineX,dy/lineY));
          data[j]=21+34*day+54*haze+40*rim+grid;
          data[j+1]=54+72*day+53*haze+46*rim+grid;
          data[j+2]=71+73*day+29*haze+46*rim+grid;
        } else {
          const q=f*slopeScale;
          const coast=.74+.26*Math.min(1,f/shoreWidth);
          const shade=(.69+.39*day+.08*Math.min(0,L))*coast,tint=rim*12;
          const fresh=newLand?.[id];
          if (theme && (!fresh || theme.mode==="proficiency")) {
            const smooth=theme.mode==="proficiency" && theme.value[id]>=0 && nearest===id;
            const top=4*(gy*width+gx),bottom=top+4*width,dx=sx-gx,dy=sy-gy;
            const sum=sx+sy;
            const stripe=theme.mode==="jlpt" && theme.value[id]===5 && Math.abs(sum-2*Math.round(sum/2))<.55/Math.SQRT2;
            for (let channel=0;channel<3;channel++) {
              let base=stripe?stripeRGB[channel]:theme.tint[4*id+channel];
              if (smooth) {
                const north=(1-dx)*theme.tint[top+channel]+dx*theme.tint[top+4+channel];
                const south=(1-dx)*theme.tint[bottom+channel]+dx*theme.tint[bottom+4+channel];
                base=(1-dy)*north+dy*south;
              }
              // Keep the stage visible beneath new land.
              if (fresh) base=.45*base+.55*historyColor[channel];
              data[j+channel]=base*shade+tint;
            }
          } else {
            const color=fresh?historyColor:defaultPalette[Math.min(defaultPalette.length-1,Math.round(q*512))];
            data[j]=color[0]*shade+tint;data[j+1]=color[1]*shade+tint;data[j+2]=color[2]*shade+tint;
          }
        }
        data[j+3]=255;
      }
    }
  }
  for (let y=0;y<height-1;y++) for (let x=0;x<width-1;x++) {
    const a=y*width+x,b=a+1,c=a+width,d=c+1;
    if (Math.max(zs[a],zs[b],zs[c],zs[d])<=0 || Math.max(xs[a],xs[b],xs[c],xs[d])<0 ||
      Math.min(xs[a],xs[b],xs[c],xs[d])>=w || Math.max(ys[a],ys[b],ys[c],ys[d])<0 || Math.min(ys[a],ys[b],ys[c],ys[d])>=h) continue;
    if (field[a]>=waterline && field[d]>=waterline && field[b]<waterline && field[c]<waterline) {
      triangle(a,b,c,x,y);triangle(b,d,c,x,y);
    } else {
      triangle(a,b,d,x,y);triangle(a,d,c,x,y);
    }
  }
  ctx.putImageData(pixels,0,0);
  function index(x,y) {return x>=0 && x<w && y>=0 && y<h?Math.floor(y)*w+Math.floor(x):-1;}
  return {
    point(word) {
      const phi=latitude(word.y),lambda=longitude(word.x)-lon;
      const uy=Math.sin(phi),cy=Math.cos(phi),uz=cy*Math.cos(lambda);
      // Interpolate radius at the word; nearest-sample height can shift a pin
      // several pixels on a steep hillside at maximum zoom.
      const gx=Math.min(width-1,Math.max(0,word.x*scale)),gy=Math.min(height-1,Math.max(0,word.y*scale));
      const col=Math.min(width-2,Math.floor(gx)),row=Math.min(height-2,Math.floor(gy));
      const a=row*width+col,b=a+1,c=a+width,d=c+1,u=gx-col,v=gy-row;
      const otherDiagonal=field[a]>=waterline && field[d]>=waterline && field[b]<waterline && field[c]<waterline;
      const r=otherDiagonal?(u+v<=1?radii[a]*(1-u-v)+radii[b]*u+radii[c]*v:radii[d]*(u+v-1)+radii[c]*(1-u)+radii[b]*(1-v)):
        (u>=v?radii[a]*(1-u)+radii[b]*(u-v)+radii[d]*v:radii[a]*(1-v)+radii[c]*(v-u)+radii[d]*u);
      const z=r*(uy*sp+uz*cp),x=mid.x+radius*r*cy*Math.sin(lambda),y=mid.y-radius*r*(uy*cp-uz*sp);
      const result=worldPoint({x,y},frame),i=index(x*rx,y*ry);
      result.visible=z>0 && i>=0 && z+.018>=depth[i];
      return result;
    },
    cellAt(point) {
      const p=screenPoint(point,frame);
      return hit[index(p.x*rx,p.y*ry)]??-1;
    },
  };
}
