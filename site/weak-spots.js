// Weak spots: the places on the map holding the most Beginner and Adept words.
// Pure, so the ranking can be tested in Node.
export const weakRanks=new Set([0,1]);

// groups: places with a name; wordsOf(group) lists its studied words; rankOf(word) is the
// stage index (-1 when unknown). Places with no weak word are left out.
export function weakSpots(groups,wordsOf,rankOf,limit=8) {
  const spots=[];
  for (const group of groups) {
    const words=wordsOf(group),weak=words.filter(word=>weakRanks.has(rankOf(word)));
    if (weak.length) spots.push({group,weak,total:words.length,share:weak.length/words.length});
  }
  spots.sort((a,b)=>b.weak.length-a.weak.length || b.share-a.share || String(a.group.ja).localeCompare(String(b.group.ja)));
  return spots.slice(0,limit);
}
