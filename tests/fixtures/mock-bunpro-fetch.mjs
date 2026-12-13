// Preloaded with --import: answers Bunpro reads with two words so the exporter can run offline.
const counts={beginner:1,adept:0,seasoned:0,expert:0,master:1};
globalThis.fetch=async(url,options)=>{
  if (url.origin!=="https://api.bunpro.jp" || options.headers.Authorization!=='Token token="synthetic-export-key"') return new Response("",{status:401});
  if (url.pathname.endsWith("srs_level_overview")) return Response.json({vocab:counts});
  const stage=url.searchParams.get("level"), id=stage==="beginner"?6:117;
  return Response.json({pagy:{page:1,count:1,pages:1},reviews:{
    data:[{attributes:{reviewable_type:"Vocab",reviewable_id:id,started_studying_at:"2025-08-03"}}],
    included:[{id:String(id),attributes:{id,type_pascal:"Vocab",title:"語"+id,furigana:"",meaning:"word "+id,level:"N5"}}]}});
};
globalThis.setTimeout=(fn)=>{queueMicrotask(fn);return 0;};
