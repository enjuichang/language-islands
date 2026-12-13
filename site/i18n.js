import en from "./locales/en.js";
import zhHant from "./locales/zh-Hant.js";
import ja from "./locales/ja.js";

// One localization layer for every UI language. Messages are flat objects keyed by
// dotted names. A message is a string with {name} placeholders, or a plural object
// keyed by Intl.PluralRules categories ("one", "other", ...).
export const catalogs={en,"zh-Hant":zhHant,ja};
// The switcher shows each language in its own name. Paths are relative to the site root.
export const locales=[
  {code:"en",name:"English",path:""},
  {code:"zh-Hant",name:"繁體中文",path:"zh-hant/"},
  {code:"ja",name:"日本語",path:"ja/"},
];
// en-XA is a development pseudo-locale. It is never offered in the switcher.
export const pseudoLocale="en-XA";
export const storageKey="kotoba-islands/locale";
const intlLocale={en:"en","zh-Hant":"zh-Hant-TW",ja:"ja",[pseudoLocale]:"en"};

export let locale="en";
const listeners=new Set();

const known=code=>code in catalogs || code===pseudoLocale;
// Case-insensitive match against a supported code, for ?lang= values and saved choices.
export function normalizeLocale(value) {
  const lower=String(value??"").toLowerCase();
  return [...Object.keys(catalogs),pseudoLocale].find(code=>code.toLowerCase()===lower)??null;
}
// Maps a BCP 47 tag from navigator.languages to a supported UI language.
// Simplified Chinese falls back to English until a Simplified catalog exists.
export function fromBrowserLanguage(tag) {
  const lower=String(tag??"").toLowerCase();
  if (/^zh-(tw|hk|mo)\b/.test(lower) || /^zh-hant\b/.test(lower)) return "zh-Hant";
  if (/^ja\b/.test(lower)) return "ja";
  if (/^en\b/.test(lower)) return "en";
  return null;
}
// The locale folder at the end of a path, such as /ja/ or /zh-hant/index.html.
export function localeFromPath(pathname) {
  const match=/\/(zh-hant|ja)\/(?:index\.html)?$/i.exec(pathname??"");
  return match?locales.find(l=>l.path===match[1].toLowerCase()+"/").code:null;
}
// Precedence: URL path, ?lang=, saved choice, browser languages, English.
export function chooseLocale({pathname="",search="",saved=null,languages=[]}={}) {
  const fromPath=localeFromPath(pathname);
  if (fromPath) return fromPath;
  const query=normalizeLocale(new URLSearchParams(search).get("lang"));
  if (query) return query;
  const stored=normalizeLocale(saved);
  if (stored && stored!==pseudoLocale) return stored;
  for (const tag of languages) {
    if (/^zh\b/i.test(tag) && !fromBrowserLanguage(tag)) return "en";
    const code=fromBrowserLanguage(tag);
    if (code) return code;
  }
  return "en";
}

export function setLocale(code) {
  const next=known(code)?code:"en";
  if (next===locale) return;
  locale=next;
  pluralCache.clear();
  for (const listener of listeners) listener(locale);
}
export function onLocaleChange(listener) {listeners.add(listener);return ()=>listeners.delete(listener);}
// The language tag for the page and for Intl formatting.
export const pageLanguage=(code=locale)=>code===pseudoLocale?"en":code;
export const intlLanguage=(code=locale)=>intlLocale[code]??"en";

const pluralCache=new Map();
function pluralRules(code) {
  if (!pluralCache.has(code)) pluralCache.set(code,new Intl.PluralRules(intlLanguage(code)));
  return pluralCache.get(code);
}
const formatCache=new Map();
function formatter(Format,name,options,code) {
  const id=name+"|"+code;
  if (!formatCache.has(id)) formatCache.set(id,new Format(intlLanguage(code),options));
  return formatCache.get(id);
}
const number=(name,options,code)=>formatter(Intl.NumberFormat,name,options,code);
const date=(name,options,code)=>formatter(Intl.DateTimeFormat,name,{...options,timeZone:"UTC"},code);
const atNoon=day=>new Date(day+"T12:00:00Z");
export const formatNumber=(n,code=locale)=>number("number",{},code).format(n);
export const formatFixed=(n,digits,code=locale)=>number("fixed"+digits,{minimumFractionDigits:digits,maximumFractionDigits:digits},code).format(n);
export const formatPercent=(fraction,code=locale)=>number("percent",{style:"percent",maximumFractionDigits:1},code).format(fraction);
// Calendar days are ISO dates and are always shown in UTC.
export const formatDate=(day,code=locale)=>date("date",{dateStyle:"medium"},code).format(atNoon(day));
export const formatShortDay=(ms,code=locale)=>date("day",{month:"short",day:"numeric"},code).format(ms);
export const formatMonth=(ms,code=locale)=>date("month",{month:"short",year:"numeric"},code).format(ms);
export const formatYear=(ms,code=locale)=>date("year",{year:"numeric"},code).format(ms);

// Look up and fill a message. Numbers are formatted for the active language.
export function translate(code,key,params={}) {
  const base=code===pseudoLocale?"en":code;
  let message=catalogs[base]?.[key]??en[key];
  if (message===undefined) return key;
  if (typeof message==="object") {
    const n=Number(params.n);
    message=message[pluralRules(base).select(Number.isFinite(n)?n:0)]??message.other;
  }
  const text=message.replace(/\{(\w+)\}/g,(match,name)=>{
    if (!(name in params)) return match;
    const value=params[name];
    return typeof value==="number"?formatNumber(value,base):String(value);
  });
  return code===pseudoLocale?pseudo(text):text;
}
export const t=(key,params)=>translate(locale,key,params);

// Brackets show where a string comes from, and padding of about 40% shows overflow.
function pseudo(text) {
  const accents={a:"á",e:"é",i:"í",o:"ó",u:"ú",A:"Á",E:"É",I:"Í",O:"Ó",U:"Ú",c:"ç",n:"ñ"};
  const padded=text.replace(/[aeiouAEIOUcn]/g,letter=>accents[letter]);
  return "["+padded+" "+"·".repeat(Math.ceil(text.length*.4))+"]";
}

// Which gloss leads in each language. Headwords are always Japanese.
export function glossOrder(code=locale) {
  return code==="zh-Hant"?["zh_Hant","en"]:["en","zh_Hant"];
}
// The small subtitle under a Japanese place name: English, Chinese, or none in Japanese.
export function placeSubtitle(place,code=locale) {
  if (code==="ja") return null;
  if (code==="zh-Hant" && place.zh) return {text:place.zh,lang:"zh-Hant"};
  return place.en?{text:place.en,lang:"en"}:null;
}

// Fill [data-i18n] text, [data-i18n-attr] attributes and [data-i18n-lang] language tags.
export function applyStatic(root=document) {
  for (const node of root.querySelectorAll("[data-i18n]")) node.textContent=t(node.dataset.i18n);
  for (const node of root.querySelectorAll("[data-i18n-attr]")) {
    for (const [attribute,key] of attributePairs(node.dataset.i18nAttr)) node.setAttribute(attribute,t(key));
  }
  for (const node of root.querySelectorAll("[data-i18n-lang]")) node.lang=t(node.dataset.i18nLang);
  if (root.documentElement) root.documentElement.lang=pageLanguage();
}
export function attributePairs(value) {
  return value.split(";").filter(Boolean).map(pair=>pair.split(":").map(s=>s.trim()));
}

// Pre-render index.html for a language folder such as /ja/. Translatable nodes hold
// plain text only, so a tag-level rewrite is enough. Relative asset URLs climb one level.
export function localizeHtml(html,code) {
  const escape=s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const say=key=>escape(translate(code,key));
  return html
    .replace(/<html lang="[^"]*"/,'<html lang="'+pageLanguage(code)+'" data-root="../"')
    .replace(/<(\w+)([^>]*?)\sdata-i18n="([^"]+)"([^>]*)>[^<]*<\/\1>/g,
      (match,tag,before,key,after)=>"<"+tag+before+' data-i18n="'+key+'"'+after+">"+say(key)+"</"+tag+">")
    .replace(/<[^>]*\sdata-i18n-(?:attr|lang)="[^"]*"[^>]*>/g,openTag=>{
      let out=openTag;
      const attrs=/data-i18n-attr="([^"]+)"/.exec(openTag);
      if (attrs) for (const [attribute,key] of attributePairs(attrs[1])) {
        out=out.replace(new RegExp("\\s"+attribute+'="[^"]*"'),' '+attribute+'="'+say(key)+'"');
      }
      const lang=/data-i18n-lang="([^"]+)"/.exec(openTag);
      if (lang) out=out.replace(/\slang="[^"]*"/,' lang="'+say(lang[1])+'"');
      return out;
    })
    .replace(/(src|href)="\.\/(?=[^"])/g,'$1="../');
}
