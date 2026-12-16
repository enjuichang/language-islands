// The published atlas snapshot is stored compactly and expanded once on load.
//
// Version 2 differs from version 1 only in storage: coordinates and distances are
// rounded to 4 decimals (about 1/700 of a map cell), each semantic neighbor is an
// [id, distance] pair in place of {id, distance}, and neighbor ids that are plain
// integers are stored as numbers. In memory every reader sees version 1.
const round=value=>Math.round(value*1e4)/1e4;
const packId=id=>/^(0|[1-9]\d{0,14})$/.test(id)?Number(id):id;

export function compactAtlas(atlas) {
  if (atlas.version!==1) throw Error("Only a version 1 atlas can be compacted.");
  return {version:2, topics:atlas.topics, words:atlas.words.map(word=>{
    const {semantic,...rest}=word;
    const row={...rest, x:round(word.x), y:round(word.y)};
    if (word.neighbors) row.neighbors=word.neighbors.map(packId);
    if (semantic) row.semantic={...semantic, x:round(semantic.x), y:round(semantic.y),
      neighbors:semantic.neighbors.map(n=>[packId(n.id), round(n.distance)])};
    return row;
  })};
}

// Returns a version 1 atlas, or null when the data is neither version.
export function readAtlas(stored) {
  if (!stored || !Array.isArray(stored.words) || !Array.isArray(stored.topics)) return null;
  if (stored.version===1) return stored;
  if (stored.version!==2) return null;
  return {version:1, topics:stored.topics, words:stored.words.map(word=>{
    const row={...word};
    if (word.neighbors) row.neighbors=word.neighbors.map(String);
    if (word.semantic) row.semantic={...word.semantic, neighbors:word.semantic.neighbors.map(([id, distance])=>({id:String(id), distance}))};
    return row;
  })};
}
