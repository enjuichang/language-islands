// The dated sample and coordinates come from docs/Density-Study.html.
const exampleRows = [
  ["駅", "えき", "station", "車站", "N5", 2.55, 2.05, ""],
  ["電車", "でんしゃ", "electric train", "電車", "N5", 3.1, 1.55, ""],
  ["切符", "きっぷ", "ticket", "車票", "N5", 3.3, 2.7, ""],
  ["線路", "せんろ", "railway track", "鐵軌", "N2", 4.1, 2.0, ""],
  ["ご飯", "ごはん", "cooked rice", "白飯", "N5", 9.8, 2.4, ""],
  ["弁当", "べんとう", "boxed lunch", "便當", "N4", 8.2, 2.3, ""],
  ["そば", "そば", "buckwheat noodles", "蕎麥麵", "N5", 9.2, 1.45, ""],
  ["食堂", "しょくどう", "dining hall", "餐廳", "N5", 9.3, 3.0, ""],
  ["登山", "とざん", "mountain climbing", "登山", "N3", 4.72, 6.2, ""],
  ["山頂", "さんちょう", "mountain summit", "山頂", "N2", 4.1, 5.7, ""],
  ["登山道", "とざんどう", "hiking trail", "登山步道", "Unranked", 3.5, 6.6, ""],
  ["尾根", "おね", "mountain ridge", "山脊", "N1", 4.4, 7.15, ""],
  ["天気", "てんき", "weather", "天氣", "N5", 10.0, 6.75, ""],
  ["雨", "あめ", "rain", "雨", "N5", 10.8, 6.15, ""],
  ["風", "かぜ", "wind", "風", "N5", 10.15, 5.65, ""],
  ["雲", "くも", "cloud", "雲", "N4", 9.22, 6.2, ""],
  ["駅弁", "えきべん", "boxed meal sold at a railway station", "鐵路便當", "Unranked", 7.42, 2.15, "2026-12-01"],
  ["食堂車", "しょくどうしゃ", "dining car", "餐車", "Unranked", 4.93, 2.25, "2026-12-05"],
  ["駅そば", "えきそば", "soba served at a railway station", "車站蕎麥麵", "Unranked", 6.18, 2.18, "2026-12-10"],
];

// Extra bilingual entries demonstrate lookup outside the sample history.
const extraRows = [
  ["橋", "はし", "bridge", "橋", "Unranked", 1.65, 4.2, ""],
  ["箸", "はし", "chopsticks", "筷子", "Unranked", 9.7, 2.48, ""],
  ["食べる", "たべる", "to eat", "吃", "Unranked", 8.7, 2.64, ""],
  ["手紙", "てがみ", "letter", "信件", "Unranked", 12.5, 4.05, ""],
  ["郵便", "ゆうびん", "postal service", "郵政", "Unranked", 12.3, 4.62, ""],
  ["切手", "きって", "postage stamp", "郵票", "Unranked", 12.85, 4.5, ""],
  ["大雨", "おおあめ", "heavy rain", "大雨", "Unranked", 10.65, 6.65, ""],
  ["乗り場", "のりば", "boarding area", "乘車處", "Unranked", 2.95, 2.62, ""],
];
function entry([word, reading, en, zh_Hant, jlpt, x, y, studied_on]) {
  return {word, reading, en, zh_Hant, jlpt, x, y, studied_on, status: "studied"};
}
export const sample = exampleRows.map(entry);
export const reference = [...sample, ...extraRows.map(entry)];
export const levels = ["N5", "N4", "N3", "N2", "N1", "Unranked"];
export const topics = [
  {ja:"鉄道", en:"Rail", zh:"鐵路", x:3.3, y:2.0, labelY:3.52},
  {ja:"食事", en:"Meals", zh:"餐飲", x:9.1, y:2.3, labelY:3.85},
  {ja:"登山", en:"Hiking", zh:"登山健行", x:4.18, y:6.4, labelY:7.9},
  {ja:"天気", en:"Weather", zh:"天氣", x:10.06, y:6.2, labelY:7.8},
  {ja:"郵便", en:"Post", zh:"郵政", x:12.5, y:4.4, labelY:5.5},
];
