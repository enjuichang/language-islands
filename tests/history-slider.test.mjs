import assert from "node:assert/strict";
import test from "node:test";
import {bindHistorySlider} from "../site/history-slider.js";

function setup(t) {
  const frames=new Map(),seeks=[],hoverDevice={matches:true};
  let next=0,pauses=0;
  const browser={
    matchMedia:()=>hoverDevice,
    getComputedStyle:()=>({getPropertyValue:()=>"18px"}),
    requestAnimationFrame:callback=>{frames.set(++next,callback);return next;},
    cancelAnimationFrame:id=>frames.delete(id),
  };
  for (const [name,fn] of Object.entries(browser)) {
    const previous=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value:fn,configurable:true});
    t.after(()=>{if (previous) Object.defineProperty(globalThis,name,previous);else delete globalThis[name];});
  }
  // Thumb centers are at x=29 and x=329. Four sample snapshots have three intervals.
  const slider={max:"3",valueAsNumber:0,disabled:false,focus(){},setPointerCapture(){},getBoundingClientRect:()=>({left:20,width:318})};
  const cancel=bindHistorySlider(slider,()=>pauses++,index=>{seeks.push(index);slider.valueAsNumber=index;});
  const move=(clientX,options={})=>slider.onpointermove({clientX,pointerType:"mouse",buttons:0,...options});
  const paint=()=>{const queued=[...frames.values()];frames.clear();for (const callback of queued) callback();};
  return {slider,hoverDevice,move,paint,cancel,frames,seeks,get pauses(){return pauses;}};
}

test("hover uses thumb travel, coalesces dates, and keeps the last requested stop on leave",t=>{
  const h=setup(t);
  h.move(78);assert.equal(h.frames.size,0);
  h.move(79);h.move(220);assert.equal(h.frames.size,1);
  h.paint();assert.deepEqual(h.seeks,[2]);
  h.move(400);h.paint();assert.deepEqual(h.seeks,[2,3]);
  h.move(320);assert.equal(h.frames.size,0);
  h.move(0);h.move(329);h.paint();assert.equal(h.seeks.length,2);
  h.move(-10);h.paint();assert.equal(h.seeks.at(-1),0);
  assert.ok(h.pauses>0);
});

test("native input and scope changes supersede hover, including on shorter island timelines",t=>{
  const h=setup(t);
  h.move(330);h.slider.onkeydown({key:"End"});h.slider.valueAsNumber=3;h.slider.oninput();h.paint();
  assert.deepEqual(h.seeks,[3]);
  h.move(29);h.slider.onpointerdown({clientX:129,button:0,pointerId:1,preventDefault(){}});
  h.slider.onpointerup({clientX:129,pointerId:1});h.paint();
  assert.deepEqual(h.seeks,[3,1]);
  h.move(329);h.cancel();h.slider.max="1";h.slider.valueAsNumber=0;h.paint();
  assert.deepEqual(h.seeks,[3,1]);h.move(179,{pointerType:"pen"});h.paint();
  assert.equal(h.seeks.at(-1),1);
});

test("touch, pressed pointers, non-hover pens, and a disabled timeline leave hover idle",t=>{
  const h=setup(t);
  h.move(329,{pointerType:"touch"});h.move(329,{pointerType:"pen",buttons:1});
  h.hoverDevice.matches=false;h.move(329,{pointerType:"pen"});h.hoverDevice.matches=true;
  h.slider.disabled=true;h.move(329);h.paint();
  assert.equal(h.pauses,0);assert.deepEqual(h.seeks,[]);
});

test("a real mouse can scrub on a device that reports touch as its only input",t=>{
  const h=setup(t);h.hoverDevice.matches=false;
  h.move(329);h.paint();assert.deepEqual(h.seeks,[3]);
});
