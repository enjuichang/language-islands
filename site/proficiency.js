import {density} from "./terrain.js";
import {levels} from "./reference.js";
import {t, formatFixed} from "./i18n.js";

// Names match Bunpro's stage ids. Labels are translated for display.
export const stages=[
  {name:"Beginner",key:"stage.beginner",color:"#366ab0"},{name:"Adept",key:"stage.adept",color:"#74b9d1"},
  {name:"Seasoned",key:"stage.seasoned",color:"#f0cc83"},{name:"Expert",key:"stage.expert",color:"#df874e"},
  {name:"Master",key:"stage.master",color:"#bd483a"},
].map(stage=>({...stage,label:()=>t(stage.key)}));
const ranks=new Map(stages.map((stage,i)=>[stage.name.toLowerCase(),i]));
export const rankOf=word=>ranks.get(word.srs_stage)??-1;
const purple=["#e5d9ef","#c8abdc","#a17fbd","#79529b","#4f2e70"];
export const difficulty=levels.slice(0,5).map((name,i)=>({name,label:()=>name,color:purple[i]}));
export const unknownColor="#a4aaa5";
export const mixedColor="#eed5e9", mixedStripe="#915487";
export const newLandColor="#efa853";
export const categories=mode=>mode==="proficiency"?stages:difficulty;
const categoryOf=(word,mode)=>mode==="proficiency"?rankOf(word):difficulty.findIndex(level=>level.name===word.jlpt);
export const markerColor=(word,mode)=>categories(mode)[categoryOf(word,mode)]?.color??unknownColor;
const rgb=hex=>[1,3,5].map(start=>parseInt(hex.slice(start,start+2),16));
const stageRGB=stages.map(s=>rgb(s.color)),levelRGB=purple.map(rgb);
const neutral=rgb(unknownColor), mixed=rgb(mixedColor);
export const stripeRGB=rgb(mixedStripe);

// Each known word contributes its terrain kernel to exactly one category.
// The grids include water so changing the waterline only changes the clip.
// With withField, the terrain field is assembled from the same kernels, so a
// themed history step costs about as much as a plain one.
export function distributionMap(words,bandwidth,spherical,mode,withField=false) {
  const groups=categories(mode).map(()=>[]),other=[];
  for (const word of words) {
    const rank=categoryOf(word,mode);
    if (rank>=0) groups[rank].push(word);
    else other.push(word);
  }
  const weights=groups.map(group=>density(group,bandwidth,undefined,spherical));
  const n=weights[0].length;
  let field;
  if (withField) {
    field=density(other,bandwidth,undefined,spherical);
    for (const grid of weights) for (let i=0;i<n;i++) field[i]+=grid[i];
  }
  const value=new Float64Array(n).fill(-1), tint=new Uint8ClampedArray(4*n);
  for (let i=0;i<n;i++) {
    let total=0,sum=0,winner=0;
    for (let k=0;k<weights.length;k++) {
      const weight=weights[k][i];
      total+=weight;sum+=k*weight;
      if (weight>weights[winner][i]) winner=k;
    }
    let color=neutral;
    if (total && mode==="proficiency") {
      const mean=value[i]=Math.min(4,sum/total),low=Math.floor(mean),fraction=mean-low;
      const a=stageRGB[low],b=stageRGB[Math.min(4,low+1)];
      for (let c=0;c<3;c++) tint[4*i+c]=a[c]+fraction*(b[c]-a[c]);
    } else {
      if (total) {
        const high=weights[winner][i];
        // Account for roundoff on symmetric spherical kernels.
        const tied=weights.some((grid,k)=>k!==winner && high-grid[i]<=high*1e-12);
        value[i]=tied?5:winner;
        color=tied?mixed:levelRGB[winner];
      }
      tint[4*i]=color[0];tint[4*i+1]=color[1];tint[4*i+2]=color[2];
    }
    tint[4*i+3]=255;
  }
  return {mode,weights,value,tint,field};
}

export function localDistribution(map,i) {
  const value=map.value[i],labels=categories(map.mode);
  if (value<0) return {label:map.mode==="proficiency"?t("stage.none"):t("level.unranked"),shares:[]};
  const total=map.weights.reduce((sum,grid)=>sum+grid[i],0);
  const shares=labels.map(({label},k)=>({name:label(),share:map.weights[k][i]/total}));
  const label=map.mode==="proficiency"?t("notes.meanStage",{value:formatFixed(value,1)}):value===5?t("level.mixed"):t("notes.localLevel",{level:labels[value].name});
  return {label,shares};
}
