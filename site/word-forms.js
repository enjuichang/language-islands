// The Add word and Import words dialogs, CSV export and the reading guide.
import {$, element, button} from "./dom.js";
import {t, locale} from "./i18n.js";
import {reference, levels} from "./reference.js";
import {key, fold, placed, prepare, preview, parseTable, toCsv} from "./collection.js";

export function bindWordForms(app) {
  const {pauseReplay,rows,changeCollection,readCollection,setCollection,go,selectWord,showChange,leadGloss,reviewReason,levelName}=app;
  function modal(title) {
    pauseReplay();
    $("modal-title").textContent=title;$("modal-body").replaceChildren();
    if (!$("modal").open) $("modal").showModal();
    return $("modal-body");
  }
  $("modal").setAttribute("aria-labelledby","modal-title");
  $("close-modal").onclick=()=>$("modal").close();
  $("guide").onclick=()=>{
    const host=modal(t("guide.title"));
    for (const key of ["guide.hills","guide.sample","guide.wrap","guide.subtopics","guide.history","guide.continents",
      "guide.orthographic","guide.proficiency","guide.jlpt","guide.collections","guide.estimates"]) host.append(element("p",t(key)));
  };
  function formField(name, title, type="text") {
    const label=element("label",title);
    const input=element("input");input.name=name;input.type=type;input.autocomplete="off";
    label.append(input);return label;
  }
  function dropdown(name,title,options) {
    const label=element("label",title),select=element("select");select.name=name;
    for (const [value,text] of options) select.add(new Option(text,value));
    label.append(select);return label;
  }
  function wordForm(original=null) {
    if (original && app.collection()==="personal") original=app.personal().find(w=>key(w)===key(original))??original;
    const host=modal(original?t("form.review"):t("form.add"));
    host.append(element("p",t("form.intro")));
    const form=element("form"), choices=element("div",undefined,"choices"), hint=element("small");
    const headword=formField("word",t("form.word"));headword.lastChild.required=true;
    const english=formField("en",t("form.en")),chinese=formField("zh_Hant",t("form.zh"));
    english.lastChild.lang="en";chinese.lastChild.lang="zh-Hant";headword.lastChild.lang="ja";
    form.append(headword,choices,formField("reading",t("form.reading")),...(locale==="zh-Hant"?[chinese,english]:[english,chinese]));
    const pair=element("div",undefined,"pair");
    pair.append(dropdown("jlpt",t("form.level"),["Unranked",...levels.slice(0,5)].map(level=>[level,levelName(level)])),
      dropdown("status",t("form.status"),[["studied",t("form.status.studied")],["saved",t("form.status.saved")]]));
    form.append(pair,formField("studied_on",t("form.date"),"date"),hint);
    if (!original) form.elements.studied_on.value=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
    function fill(word) {
      for (const name of ["word","reading","en","zh_Hant","jlpt"]) form.elements[name].value=word[name] || "";
      choices.replaceChildren();updateHint();
    }
    function updateHint() {
      const raw=Object.fromEntries(new FormData(form));
      const result=prepare(raw);
      hint.textContent=!raw.word?t("form.hint.lookup"):
        result.state==="ready" ? (raw.studied_on?t("form.hint.ready"):t("form.hint.readyUndated")) :
        reviewReason(result.reason) || t("index.review");
    }
    headword.lastChild.oninput=()=>{
      choices.replaceChildren();
      const value=fold(form.elements.word.value);
      if (value) for (const w of reference.filter(w=>[w.word,w.reading].some(f=>fold(f).startsWith(value))).slice(0,7)) {
        choices.append(button(w.word+" · "+leadGloss(w).text,()=>fill(w)));
      }
    };
    form.oninput=updateHint;
    const actions=element("div",undefined,"form-actions"), save=element("button",t("form.save"),"primary");
    save.type="submit";actions.append(save);form.append(actions);host.append(form);
    if (original) {
      const remove=button(t("form.remove"),async()=>{
        try {
          const batch=await changeCollection(existing=>{
            const current=existing.find(w=>key(w)===key(original));
            if (JSON.stringify(current)!==JSON.stringify(original)) throw Error(t("error.changedRemove"));
            return {words:existing.filter(w=>key(w)!==key(original))};
          });
          $("modal").close();setCollection("personal");showChange(t("notice.removed",{word:original.word}),batch);
        } catch (err) {hint.textContent=err.message;}
      });
      actions.append(remove);
      fill(original);form.elements.status.value=original.intended_status || original.status;
      form.elements.studied_on.value=original.studied_on || "";
    }
    updateHint();
    form.onsubmit=async e=>{
      e.preventDefault();
      const raw=Object.fromEntries(new FormData(form));
      const prepared=prepare(raw);
      if (!prepared.word) {hint.textContent=reviewReason(prepared.reason);return;}
      try {
        const result=await changeCollection(existing=>{
          if (!original) return preview([raw],existing);
          const old=existing.find(w=>key(w)===key(original));
          if (!old || JSON.stringify(old)!==JSON.stringify(original)) throw Error(t("error.changedSave"));
          return preview([raw],existing.filter(w=>key(w)!==key(original)));
        });
        $("modal").close();
        setCollection("personal");const stored=rows().find(w=>key(w)===key(prepared.word));
        if (stored.status==="studied" && placed(stored)) {go("atlas");selectWord(stored);}
        else go("index");
        showChange(result.outcomes[0].state==="duplicate"?t("notice.duplicate"):
          stored.status==="review"?t("notice.savedReview",{word:stored.word,reason:reviewReason(stored.reason)}):t("notice.saved",{word:stored.word}),result);
      } catch (err) {hint.textContent=err.message;}
    };
    form.elements.word.focus();
  }
  $("add").onclick=$("empty-add").onclick=()=>wordForm();

  $("import-open").onclick=()=>{
    const host=modal(t("import.title"));
    host.append(element("p",t("import.intro")));
    const label=element("label",t("import.file")), file=element("input");
    file.type="file";file.accept=".csv,.tsv,.txt,text/plain,text/csv";label.append(file);
    const pasteLabel=element("label",t("import.paste")), area=element("textarea");
    area.lang="en";
    area.placeholder="word,reading,en,zh_Hant,jlpt,status,studied_on";pasteLabel.append(area);
    const status=element("p"), details=element("div"), actions=element("div",undefined,"form-actions");
    let inputs=null, previewVersion=null;
    function invalidate() {inputs=null;commit.disabled=true;status.textContent="";details.replaceChildren();}
    const inspect=button(t("import.preview"),()=>{
      invalidate();
      try {
        inputs=parseTable(area.value);
        const existing=readCollection();
        previewVersion=JSON.stringify(existing);
        const {outcomes}=preview(inputs,existing);
        const names={ready:"import.ready",updated:"import.updated",duplicate:"import.duplicate",review:"import.review",excluded:"import.excluded"};
        const counts=Object.entries(names).map(([state,key])=>[outcomes.filter(o=>o.state===state).length,key]).filter(([n])=>n);
        status.textContent=counts.map(([n,key])=>t(key,{n})).join(" · ") || t("import.none");
        outcomes.forEach((o,i)=>{if (o.reason) details.append(element("small",t("import.record",{n:i+1,reason:reviewReason(o.reason)})));});
        commit.disabled=!outcomes.some(o=>["ready","updated","review"].includes(o.state));
      } catch (err) {status.textContent=err.message;}
    }), commit=button(t("import.commit"),async()=>{
      if (!inputs) return;
      try {
        const result=await changeCollection(existing=>{
          if (JSON.stringify(existing)!==previewVersion) {
            invalidate();throw Error(t("error.changedImport"));
          }
          return preview(inputs,existing);
        });
        $("modal").close();setCollection("personal");go("index");
        showChange(t("notice.imported",{n:app.personal().length}),result);
      } catch (err) {status.textContent=err.message;}
    },"primary");commit.disabled=true;
    area.oninput=invalidate;
    file.onchange=async()=>{invalidate();if(file.files[0]) area.value=await file.files[0].text();};
    actions.append(inspect,commit);host.append(label,pasteLabel,element("small",t("import.statusHelp")),status,details,actions);
  };
  $("export").onclick=()=>{
    const url=URL.createObjectURL(new Blob([toCsv(rows())],{type:"text/csv;charset=utf-8"}));
    const link=element("a");link.href=url;link.download="kotoba-"+app.collection()+".csv";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return {wordForm, modal};
}
