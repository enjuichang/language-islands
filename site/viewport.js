// The camera is measured in CSS pixels. Backing-store limits apply to the
// visible rectangle, independently of the dimensions of the zoomed world.
export const motionPixels = 850_000;
export const settledPixels = 2_400_000;
export function bufferSize(view, dpr, budget=settledPixels) {
  const ratio=Math.min(dpr || 1,Math.sqrt(budget/(view.w*view.h)));
  return {w:Math.max(1,Math.floor(view.w*ratio)),h:Math.max(1,Math.floor(view.h*ratio))};
}
export function sizeCanvas(canvas,size) {
  if (canvas.width!==size.w) canvas.width=size.w;
  if (canvas.height!==size.h) canvas.height=size.h;
}
export function screenPoint(p,frame) {
  return {x:frame.left+p.x*frame.w*frame.zoom/14,y:frame.top+p.y*frame.h*frame.zoom/9};
}
export function worldPoint(p,frame) {
  return {x:(p.x-frame.left)*14/(frame.w*frame.zoom),y:(p.y-frame.top)*9/(frame.h*frame.zoom)};
}
export function worldTransform(ctx,frame,viewport,units) {
  const rx=ctx.canvas.width/viewport.w,ry=ctx.canvas.height/viewport.h;
  ctx.setTransform(rx*frame.w*frame.zoom/(14*units),0,0,ry*frame.h*frame.zoom/(9*units),rx*frame.left,ry*frame.top);
}
