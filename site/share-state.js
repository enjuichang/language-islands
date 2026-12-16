// The address carries what a visitor is looking at, so a reload or a shared link
// opens the same view. These helpers are pure so the rules can be tested in Node.
//
//   ?atlas=bunpro&geo=continents&color=jlpt&mode=history&at=2025-06-01&word=1050&z=4&view=globe
//
// Every value is optional, and anything unknown or malformed is ignored.
export const shareKeys=["atlas","geo","color","mode","at","word","z","x","y","view"];
const collections=["bunpro","bunpro-mine","wanikani-mine","anki-mine","sample","personal"];
const geographies=["continents","islands","orthographic-ridges-v1"];
const colors=["proficiency","jlpt"];

// Bunpro words have a stable id. Sample and personal words are named by headword and
// reading, so homographs such as 生 (せい) and 生 (なま) stay apart.
export const wordId=word=>String(word.source_item_id ?? (word.reading && word.reading!==word.word ? word.word+"|"+word.reading : word.word));
export const findWord=(words,id)=>id ? words.find(word=>wordId(word)===id) ?? null : null;

const finite=(value,min,max)=>{
  const n=Number(value);
  return value!==null && value!=="" && Number.isFinite(n) && n>=min && n<=max ? n : null;
};
export function readShareState(search) {
  const params=new URLSearchParams(search);
  const pick=(name,allowed)=>allowed.includes(params.get(name))?params.get(name):null;
  const at=params.get("at");
  return {
    atlas:pick("atlas",collections),
    geography:pick("geo",geographies),
    color:pick("color",colors),
    history:params.get("mode")==="history",
    // "start" is the starting collection, before the first dated study.
    date:at==="start"?"":/^\d{4}-\d{2}-\d{2}$/.test(at ?? "")?at:null,
    word:params.get("word") || null,
    zoom:finite(params.get("z"),1,12),
    center:finite(params.get("x"),0,14)!==null && finite(params.get("y"),0,9)!==null ?
      {x:Number(params.get("x")),y:Number(params.get("y"))} : null,
    globe:params.get("view")==="globe",
  };
}
// Writes the view into a copy of search. A plain visit keeps a plain address. Once anything
// else is written, the collection and geography are too, because a recipient's own
// defaults (their saved map or preferred geography) may differ from the sender's.
// Parameters this module does not own, such as ?lang=, are kept.
export function writeShareState(search,state,defaults={}) {
  const params=new URLSearchParams(search);
  for (const name of shareKeys) params.delete(name);
  const round=(n,digits)=>String(Number(n.toFixed(digits)));
  const plain=!state.color && !state.history && (state.date===undefined || state.date===null) && !state.word &&
    !(state.zoom>1.001) && !state.globe;
  if (state.atlas && (!plain || state.atlas!==defaults.atlas)) params.set("atlas",state.atlas);
  if (state.geography && (!plain || state.geography!==defaults.geography)) params.set("geo",state.geography);
  if (state.color) params.set("color",state.color);
  if (state.history) params.set("mode","history");
  if (state.date!==undefined && state.date!==null && state.date!==defaults.date) params.set("at",state.date || "start");
  if (state.word) params.set("word",state.word);
  if (state.zoom>1.001) params.set("z",round(state.zoom,2));
  // The flat map's center matters once zoomed in; the globe's facing matters at any zoom.
  if (!state.word && state.center && (state.zoom>1.001 || state.globe)) {
    params.set("x",round(state.center.x,2));params.set("y",round(state.center.y,2));
  }
  if (state.globe) params.set("view","globe");
  const text=params.toString();
  return text?"?"+text:"";
}
