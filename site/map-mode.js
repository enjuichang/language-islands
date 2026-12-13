// The color map and the History layer are independent. These helpers keep the
// transitions between them pure so the state rules can be tested in Node.
export const colorModes=["terrain","proficiency","jlpt"];

export function colorMode(value) {
  return value==="proficiency" || value==="jlpt" ? value : null;
}

// ?mode=history opens the timeline. ?color= chooses the map beneath it, and an
// unknown or missing value is Terrain.
export function readMapMode(search) {
  const params=new URLSearchParams(search);
  return {themeMode:colorMode(params.get("color")),history:params.get("mode")==="history"};
}

// Opening History keeps the color map. Reopening it for another scope keeps the
// date the replay will return to.
export function openHistory(state,scope=null,startDate="") {
  return {...state,date:startDate,replay:{scope,returnDate:state.replay?.returnDate??state.date,timer:0}};
}

export function closeHistory(state) {
  if (!state.replay) return state;
  return {...state,date:state.replay.returnDate,replay:null};
}

export function chooseColor(state,value) {
  return {...state,themeMode:colorMode(value)};
}

// One legend block at a time: the terrain key, or the theme key, with New land
// added to whichever one is showing while History is open.
export function legendState(themeMode,history) {
  return {terrain:!themeMode && !history,theme:Boolean(themeMode),history:!themeMode && history,
    newLandSwatch:Boolean(themeMode && history),hatched:themeMode==="proficiency" && history};
}
