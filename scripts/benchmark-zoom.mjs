// Optional browser benchmark. The normal build and unit suite use Node alone.
import {createRequire} from "node:module";
import {readFile} from "node:fs/promises";
import {sample,topics} from "../site/reference.js";

const {chromium}=createRequire(import.meta.url)("playwright");
const site=new URL("../site/",import.meta.url);
const types={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml"};
let seed=53;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const words=Array.from({length:10_000},(_,i)=>{
  const topic=topics[i%topics.length],source=sample[i%16];
  return {...source,word:i?source.word+i:"試験島",topic:topic.ja,
    source_item_id:String(i+1),neighbors:[],srs_stage:"master",studied_on:"",
    x:topic.x+(random()+random()-1)*1.8,y:topic.y+(random()+random()-1)*1.8};
});
const fixture=JSON.stringify({version:1,topics,words});
const browser=await chromium.launch({channel:"chrome",headless:true});
try {
  const page=await browser.newPage({viewport:{width:900,height:650},deviceScaleFactor:2});
  // Serve the production modules and a synthetic collection entirely in the
  // temporary browser context. No local atlas server or account is needed.
  await page.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if (url.origin!=="http://127.0.0.1:4173") return route.abort();
    if (url.pathname==="/local/bunpro.json") return route.fulfill({contentType:"application/json",body:fixture});
    const name=url.pathname.slice(1)||"index.html";
    if (!/^[a-z.-]+$/.test(name)) return route.abort();
    const contentType=types[name.split(".").at(-1)];
    if (!contentType) return route.abort();
    return route.fulfill({contentType,body:await readFile(new URL(name,site))});
  });
  await page.goto("http://127.0.0.1:4173/");
  await page.waitForFunction(()=>document.getElementById("map-totals").textContent.includes("10,000"));
  await page.getByRole("button",{name:"Vocabulary",exact:true}).click();
  await page.locator("#query").fill("試験島");
  await page.locator(".word-row").click();
  await page.locator("#close-notes").click();
  while (await page.locator("#zoom-in").isEnabled()) await page.locator("#zoom-in").click();

  console.log("Chrome",browser.version(),"· 10,000 words · DPR 2");
  for (const [projection,zoom] of [["2D",12],["Globe",12],["Globe",1]]) {
    await page.getByRole("button",{name:projection,exact:true}).click();
    if (zoom===1) await page.locator("#fit").click();
    await page.waitForTimeout(350);
    const start=await page.evaluate(()=>{
      const r=document.getElementById("ocean").getBoundingClientRect();
      for (let v=.3;v<.8;v+=.03) for (let u=.35;u<.7;u+=.03) {
        const x=Math.floor(r.x+r.width*u),y=Math.floor(r.y+r.height*v);
        if (document.elementFromPoint(x,y)?.id==="marks") return {x,y};
      }
      throw Error("No clear drag target on the map");
    });
    await page.mouse.move(start.x,start.y);await page.mouse.down();
    await page.evaluate(()=>{
      const times=[],ocean=document.getElementById("ocean");
      let lastInput=0;
      const move=()=>{lastInput=performance.now();};
      ocean.addEventListener("pointermove",move);
      // Both overlays are published in the same JS task as the visible image.
      const observer=new MutationObserver(()=>times.push(performance.now()));
      for (const id of ["marks","word-labels"]) observer.observe(document.getElementById(id),{childList:true});
      window.finishZoomMeasurement=()=>{
        observer.disconnect();ocean.removeEventListener("pointermove",move);
        return {times,lastInput};
      };
    });
    const startTime=Date.now();let step=0;
    while (Date.now()-startTime<2500) {
      step++;
      await page.mouse.move(start.x+65*Math.sin(step*.12),start.y+12*Math.sin(step*.1));
      await new Promise(done=>setTimeout(done,6));
    }
    await page.mouse.up();await page.waitForTimeout(600);
    const row=await page.evaluate(projection=>{
      const {times,lastInput}=window.finishZoomMeasurement(),moving=times.filter(t=>t<=lastInput+60);
      const intervals=moving.slice(1).map((t,i)=>t-moving[i]).filter(dt=>dt>3).sort((a,b)=>a-b);
      if (!intervals.length) throw Error("Camera did not redraw during drag");
      const mean=intervals.reduce((sum,v)=>sum+v,0)/intervals.length;
      const canvas=document.getElementById(projection==="2D"?"terrain":"relief");
      const allocated=[...document.querySelectorAll("#ocean canvas")].reduce((sum,c)=>sum+c.width*c.height,0);
      return {meanMs:mean,p95Ms:intervals[Math.floor(intervals.length*.95)],fps:1000/mean,
        finalInputToSharpMs:times.at(-1)-lastInput,backing:[canvas.width,canvas.height],canvasBytes:4*allocated};
    },projection);
    console.log(projection,zoom+"×",JSON.stringify(row));
  }
} finally {await browser.close();}
