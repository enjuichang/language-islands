import {cell,density} from "./terrain.js";

export const stages=[
  {name:"Beginner",color:"#366ab0"},{name:"Adept",color:"#74b9d1"},{name:"Seasoned",color:"#f0cc83"},
  {name:"Expert",color:"#df874e"},{name:"Master",color:"#bd483a"},
];
const ranks=new Map(stages.map((stage,i)=>[stage.name.toLowerCase(),i]));
export const rankOf=word=>ranks.get(word.srs_stage)??-1;
export const stageColor=word=>stages[rankOf(word)]?.color??"#8b938c";
export function averageStage(words) {
  let sum=0,count=0;
  for (const word of words) {
    const rank=rankOf(word);
    if (rank>=0) {sum+=rank;count++;}
  }
  return {mean:count?sum/count:-1,count};
}
// Every rated lexical item contributes once. At a continental boundary the
// biggest local density contribution supplies the cell's regional statistics.
export function regionalStages(words,land,byContinent=false,bandwidth=1,spherical=false) {
  const groups=new Map();
  for (const word of words) {
    const group=byContinent?word.continent:land.ids[cell(word)];
    if (!group) continue;
    if (!groups.has(group)) groups.set(group,[]);
    groups.get(group).push(word);
  }
  const mean=new Float32Array(land.ids.length).fill(-1),count=new Uint32Array(mean.length);
  if (!byContinent) {
    const stats=new Map([...groups].map(([id,members])=>[id,averageStage(members)]));
    for (let i=0;i<mean.length;i++) {
      const group=stats.get(land.ids[i]);
      if (group) {mean[i]=group.mean;count[i]=group.count;}
    }
  } else {
    const strongest=new Float64Array(mean.length);
    for (const members of groups.values()) {
      const contribution=density(members,bandwidth,undefined,spherical),avg=averageStage(members);
      for (let i=0;i<mean.length;i++) if (land.ids[i] && contribution[i]>strongest[i]) {
        strongest[i]=contribution[i];mean[i]=avg.mean;count[i]=avg.count;
      }
    }
  }
  return {mean,count};
}
