export const scale = 32;
export const width = 14 * scale + 1;
export const height = 9 * scale + 1;
export const cell = ({x, y}) => Math.round(y * scale) * width + Math.round(x * scale);

// Sample the same spherical cap on the flat chart and the globe. Longitude
// zero and the last grid column are two copies of the same meridian.
const period=width-1, radiansPerUnit=Math.PI/9;
const latitudes=Array.from({length:height},(_,row)=>(4.5-row/scale)*radiansPerUnit);
const sinLat=latitudes.map(Math.sin),cosLat=latitudes.map(Math.cos);
function sphericalFootprint(word,bandwidth,visit) {
  const phi=(4.5-word.y)*radiansPerUnit,sp=Math.sin(phi),cp=Math.cos(phi);
  const cutoff=Math.cos(4*bandwidth*radiansPerUnit),cx=word.x*scale;
  const north=Math.max(0,Math.ceil((word.y-4*bandwidth)*scale));
  const south=Math.min(height-1,Math.floor((word.y+4*bandwidth)*scale));
  for (let y=north;y<=south;y++) {
    const base=sp*sinLat[y],factor=cp*cosLat[y];
    const limit=(cutoff-base)/Math.max(1e-15,factor);
    if (limit>1 && factor>1e-14) continue;
    const dx=Math.acos(Math.max(-1,Math.min(1,limit)))*period/(2*Math.PI);
    const west=Math.ceil(cx-dx),east=Math.min(west+period-1,Math.floor(cx+dx));
    for (let col=west;col<=east;col++) {
      const cos=base+factor*Math.cos((col-cx)*2*Math.PI/period);
      const arc=Math.acos(Math.max(-1,Math.min(1,cos)))/radiansPerUnit;
      if (visit(y*width+(col+period)%period,arc*arc)) return true;
    }
  }
  return false;
}

export function density(words, bandwidth = 1, weightOf = () => 1, spherical = false) {
  const field = new Float64Array(width * height);
  const radius = 4 * bandwidth;
  const variance = bandwidth ** 2;
  for (const word of words) {
    const {x,y} = word, weight = weightOf(word);
    if (!weight) continue;
    if (spherical) {
      sphericalFootprint(word,bandwidth,(i,squared)=>{field[i]+=weight*Math.exp(-squared/(2*variance));});
      continue;
    }
    const north = Math.max(0, Math.ceil((y - radius) * scale));
    const south = Math.min(height - 1, Math.floor((y + radius) * scale));
    const west = Math.max(0, Math.ceil((x - radius) * scale));
    const east = Math.min(width - 1, Math.floor((x + radius) * scale));
    for (let row = north; row <= south; row++) {
      const dy = (row / scale - y) ** 2;
      for (let column = west; column <= east; column++) {
        const squared = (column / scale - x) ** 2 + dy;
        if (squared <= radius ** 2) field[row * width + column] += weight * Math.exp(-squared / (2 * variance));
      }
    }
  }
  if (spherical) for (let i=0;i<field.length;i+=width) field[i+period]=field[i];
  return field;
}

export function islands(field, waterline, columns = width, spherical = false) {
  const ids = new Int32Array(field.length);
  const queue = new Int32Array(field.length);
  let count = 0;
  let area = 0;
  for (let start = 0; start < ids.length; start++) {
    if (ids[start] || field[start] < waterline) continue;
    count++;
    let tail = 0;
    function visit(index) {
      if (!ids[index] && field[index] >= waterline) {
        ids[index] = count;
        queue[tail++] = index;
      }
    }
    visit(start);
    for (let head = 0; head < tail; head++) {
      const i = queue[head];
      if (spherical && i%columns===columns-1) area--;
      if (i % columns) visit(i - 1);
      else if (spherical) visit(i + columns - 1);
      if (i % columns < columns - 1) visit(i + 1);
      else if (spherical) visit(i - columns + 1);
      if (i >= columns) visit(i - columns);
      if (i + columns < ids.length) visit(i + columns);
    }
    area += tail;
  }
  return {ids, count, area: area / scale ** 2};
}

// Component numbers can change between dates. Shared land cells establish ancestry.
export function coastChanges(current, previous, footprint=null) {
  const ancestors=new Map();
  const newLand=new Uint8Array(current.ids.length);
  for (let i=0;i<current.ids.length;i++) {
    const id=current.ids[i];
    if (!id || (footprint && !footprint[i])) continue;
    if (!ancestors.has(id)) ancestors.set(id,new Set());
    if (!previous) continue;
    const oldId=previous.ids[i];
    if (oldId) ancestors.get(id).add(oldId);
    else newLand[i]=1;
  }
  let emerged=0;
  const joins=[];
  for (const [id,parents] of ancestors) {
    if (previous && !parents.size) emerged++;
    if (parents.size>1) joins.push(id);
  }
  return {count:ancestors.size,newLand,emerged,joins};
}

// Use the same four-bandwidth cutoff as density when finding dates relevant to a coastline.
export function reachesFootprint(word,footprint,bandwidth,spherical=false) {
  if (footprint[cell(word)]) return true;
  if (spherical) return sphericalFootprint(word,bandwidth,i=>footprint[i]);
  const radius=4*bandwidth;
  const west=Math.max(0,Math.ceil((word.x-radius)*scale)),east=Math.min(width-1,Math.floor((word.x+radius)*scale));
  const north=Math.max(0,Math.ceil((word.y-radius)*scale)),south=Math.min(height-1,Math.floor((word.y+radius)*scale));
  for (let y=north;y<=south;y++) {
    const dy=y/scale-word.y;
    for (let x=west;x<=east;x++) {
      if (footprint[y*width+x] && (x/scale-word.x)**2+dy*dy<=radius*radius) return true;
    }
  }
  return false;
}
