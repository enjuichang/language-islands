import {button} from "./dom.js";
import {t} from "./i18n.js";

// Hear the word: a Japanese system voice reads the kana. Hidden when the browser has none.
const speech=typeof speechSynthesis==="object"?speechSynthesis:null;
const japaneseVoice=()=>speech?.getVoices().find(voice=>/^ja([-_]|$)/i.test(voice.lang))??null;
export function speakButton(word) {
  const voice=japaneseVoice();
  if (!voice) return null;
  const control=button("",()=>{
    speech.cancel();
    const utterance=new SpeechSynthesisUtterance(word.reading || word.word);
    utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=.9;
    speech.speak(utterance);
  },"speak");
  control.setAttribute("aria-label",t("notes.speak",{word:word.word}));
  control.title=control.getAttribute("aria-label");
  control.append(speakerIcon.cloneNode(true));
  return control;
}
const speakerIcon=document.createElementNS("http://www.w3.org/2000/svg","svg");
speakerIcon.setAttribute("viewBox","0 0 20 20");speakerIcon.setAttribute("aria-hidden","true");
speakerIcon.innerHTML='<path d="M3 7.5h3l4-3.5v12l-4-3.5H3z" fill="currentColor"/><path d="M13 7a4 4 0 0 1 0 6M15.2 4.8a7 7 0 0 1 0 10.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>';
export function onVoicesChanged(listener) {speech?.addEventListener?.("voiceschanged",listener);}
