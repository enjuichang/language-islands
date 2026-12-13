import {width} from "./terrain.js";

// One fixed vertical scale for all dates and layouts. Height saturates
// smoothly, so a high peak cannot change another island's altitude.
export function rainfallField(field,waterline,columns=width,wind=1,spherical=false) {
  const relief=new Float32Array(field.length),rain=new Float32Array(field.length);
  const exposure=new Uint8Array(field.length),remaining=new Float32Array(field.length);
  const slopeWind=wind<0?-1:1;
  for (let start=0;start<field.length;start+=columns) {
    let moisture=1,previous=0,crest=0;
    // Carry upwind moisture across the globe's longitude seam. Two warm-up
    // circuits settle the moisture budget before recording the final sweep.
    const span=spherical?columns-1:columns;
    for (let step=0;step<span*(spherical?3:1);step++) {
      const col=step%span;
      const i=start+(slopeWind===1?col:span-1-col);
      if (field[i]<waterline) {
        moisture+=(1-moisture)*.075;
        previous=0;crest=0;remaining[i]=moisture;continue;
      }
      const h=-Math.expm1(-(field[i]-waterline)/3);
      const rise=Math.max(0,h-previous);
      crest=Math.max(h,crest*.965);
      const shadow=crest-h;
      const background=.015*Math.exp(-1.25*shadow);
      const lifted=.30*(-Math.expm1(-rise));
      const released=moisture*Math.min(1,background+lifted);
      relief[i]=h;rain[i]=released;moisture-=released;remaining[i]=moisture;
      exposure[i]=shadow>.06?3:rise>.006?2:h>.63?4:1;
      previous=h;
    }
    if (spherical) for (const values of [relief,rain,exposure,remaining]) values[start+span]=values[start];
  }
  return {relief,rain,exposure,remaining,columns,spherical};
}

export const landscapes=[
  {name:"Ocean",color:[105,156,155]},
  {name:"Cold desert",color:[173,166,150],cover:"sparse"},
  {name:"Tundra",color:[155,175,163]},
  {name:"Snowy upland",color:[158,183,191]},
  {name:"Wet tundra",color:[160,192,184]},
  {name:"Dry steppe",color:[191,170,126],cover:"sparse"},
  {name:"Grassland",color:[158,182,125]},
  {name:"Temperate rainforest",color:[70,129,103],cover:"canopy"},
  {name:"Hot desert",color:[222,173,111],cover:"sparse"},
  {name:"Open woodland",color:[151,166,103],cover:"woodland"},
  {name:"Tropical rainforest",color:[45,128,98],cover:"canopy"},
  {name:"Unrated dry land",color:[182,173,151],cover:"sparse"},
  {name:"Unrated moist land",color:[164,178,153]},
  {name:"Unrated wet land",color:[121,163,153]},
  {name:"Snowfield",color:[180,202,205]},
];
const exposures=["open water","lowland","windward slope","rain shadow","exposed upland"];
function moistureBand(rain) {return rain<.005?0:rain<.012?1:2;}
export function classify(temperature,rain,relief) {
  const band=moistureBand(rain);
  if (!Number.isFinite(temperature)) return 11+band;
  if (temperature<5) {
    if (band<2) return 1+band;
    return temperature>=0?4:relief<.15?14:3;
  }
  return (temperature<23?5:8)+band;
}

export function surfaceClimate(hydro,regional,land) {
  const temperature=new Float32Array(land.ids.length).fill(NaN);
  const biome=new Uint8Array(temperature.length);
  const tint=new Uint8ClampedArray(4*biome.length),marks=new Uint8Array(3*biome.length);
  for (let i=0;i<biome.length;i++) {
    if (!land.ids[i]) continue;
    if (regional.count[i]) temperature[i]=-10+11*regional.mean[i]-9*hydro.relief[i];
    biome[i]=classify(temperature[i],hydro.rain[i],hydro.relief[i]);
    const style=landscapes[biome[i]],x=i%hydro.columns,y=Math.floor(i/hydro.columns);
    const west=x?hydro.relief[i-1]:hydro.relief[hydro.spherical?i+hydro.columns-2:i],north=y?hydro.relief[i-hydro.columns]:hydro.relief[i];
    const shade=1+Math.max(-.16,Math.min(.16,(hydro.relief[i]-(west+north)/2)*.55));
    for (let c=0;c<3;c++) tint[4*i+c]=style.color[c]*shade;
    tint[4*i+3]=255;
    const mark=coverMark(x,y,style.cover);
    if (mark) {
      marks[3*i]=Math.round((mark.x-x)*255);marks[3*i+1]=Math.round((mark.y-y)*255);marks[3*i+2]=Math.round(mark.r*255);
    }
  }
  return {...hydro,...regional,temperature,biome,tint,marks};
}

export function climateNote(climate,i) {
  if (!climate?.biome[i]) return "";
  const rated=climate.count[i],rain=["arid","moderately moist","persistently wet"][moistureBand(climate.rain[i])];
  const heat=rated?Math.round(climate.temperature[i])+" °C modeled · mean stage "+climate.mean[i].toFixed(1)+"/4 · "+
    rated+" rated "+(rated===1?"word":"words"):"temperature unrated · 0 rated words";
  return [landscapes[climate.biome[i]].name,exposures[climate.exposure[i]],rain,heat].join(" · ");
}

// World-anchored texture seeds also set the forest canopy and sparse-cover
// marks on the globe. Fields and palettes stay independent of the camera.
export function coverMark(x,y,type) {
  const hash=(Math.imul(x+17,73856093)^Math.imul(y+23,19349663))>>>0;
  const threshold=type==="canopy"?.76:type==="woodland"?.29:type==="sparse"?.10:0;
  if ((hash%997)/997>=threshold) return null;
  return {x:x+.16+((hash>>>10)%63)/100,y:y+.16+((hash>>>19)%63)/100,r:type==="canopy"?.32:.18};
}
