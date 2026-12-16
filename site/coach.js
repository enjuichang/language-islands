import {$} from "./dom.js";

export function bindCoach({onDismiss,historyOpen}) {
  // First visit: a short note on how to read the map, dismissed for good once read.
  const coachKey="kotoba-islands/coach/v1";
  function dismissCoach() {
    $("coach").hidden=true;
    try {localStorage.setItem(coachKey,"seen");} catch { /* Shown again next visit. */ }
    onDismiss();
  }
  function showCoach() {
    let seen=false;
    try {seen=localStorage.getItem(coachKey)==="seen";} catch { /* Show it. */ }
    $("coach").hidden=seen;
  }
  $("coach-dismiss").onclick=()=>{dismissCoach();$("ocean").focus();};
  $("coach-guide").onclick=()=>{dismissCoach();$("guide").click();};
  $("coach-proficiency").onclick=()=>{
    dismissCoach();$("color-mode").value="proficiency";$("color-mode").dispatchEvent(new Event("change"));$("color-mode").focus();
  };
  $("coach-history").onclick=()=>{dismissCoach();if (!historyOpen()) $("history-toggle").click();$("history-scrub").focus();};
  return {showCoach,dismissCoach};
}
