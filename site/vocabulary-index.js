// The Vocabulary page: search four languages and scripts, filter by JLPT level, open a word.
import {$, element, button, language} from "./dom.js";
import {t, formatNumber, glossOrder} from "./i18n.js";
import {fold, key, searchable} from "./collection.js";

const identity=word=>word.source_item_id ?? key(word);

export function bindVocabularyIndex(app) {
  const {indexRows,rows,openRecord,glossLanguage,tagged,reviewReason,levelName}=app;
  let limit=80,focus=null;
  function renderIndex() {
    const level=$("level-filter").value, query=$("query").value;
    // A focus, such as the weak words on one island, narrows the list until it is cleared.
    $("index-focus").hidden=!focus;
    if (focus) $("index-focus-label").textContent=focus.label;
    // The focus keeps ids, so it follows the current layout when the date or geography changes.
    const shown=focus?indexRows().filter(word=>focus.ids.has(identity(word))):indexRows();
    const results=shown.filter(w=>(searchable(w,query) || w.aliases?.some(alias=>fold(alias).includes(fold(query)))) && (!level || level===w.jlpt));
    $("result-count").textContent=t("index.count",{shown:formatNumber(results.length),n:indexRows().length});
    const list=$("word-list");list.replaceChildren();
    for (const word of results.slice(0,limit)) {
      const row=button("",()=>openRecord(word),"word-row");
      const [first,second]=glossOrder().map(field=>({field,text:word[field],lang:glossLanguage[field]}));
      const meaning=first.text?tagged(element("span",first.text,"meaning"),first.lang):element("span",reviewReason(word.reason),"meaning");
      row.append(language(element("span",word.word,"jp"),"ja"),language(element("span",word.reading,"reading"),"ja"),
        meaning,tagged(element("span",second.text,"translation"),second.lang),
        element("span",word.status==="studied"?levelName(word.jlpt):word.status==="saved"?t("index.saved"):t("index.review"),"chip"));
      list.append(row);
    }
    if (results.length>limit) list.append(button(t("index.more"),()=>{limit+=100;renderIndex();}));
    if (!results.length) list.append(element("p",rows().length?t("index.noMatches"):t("index.empty"),"empty"));
  }
  $("query").oninput=$("level-filter").onchange=renderIndex;
  $("index-focus-clear").onclick=()=>{focus=null;limit=80;renderIndex();$("query").focus();};
  return {render:renderIndex, reset(){limit=80;focus=null;}, focus(words,label){
    focus={ids:new Set(words.map(identity)),label};limit=80;
    $("query").value="";$("level-filter").value="";
  }};
}
