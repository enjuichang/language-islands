// The camera is measured in CSS pixels. Backing-store limits apply to the
// visible rectangle, independently of the dimensions of the zoomed world.
export const motionPixels = 850_000;
export const settledPixels = 2_400_000;
const worldWidth=14;
export function wrapWorldX(x) {
  const remainder=x%worldWidth;
  return remainder<0?remainder+worldWidth:Math.abs(remainder);
}
// Clamp the vertical center so the map's top and bottom edges never move inside
// the viewport. A map shorter than the viewport stays centered.
export function clampY(y,viewportHeight,mapHeight,zoom) {
  const visible=9*viewportHeight/(mapHeight*zoom);
  if (!(visible<9)) return 4.5;
  return Math.max(visible/2,Math.min(9-visible/2,y));
}
// Place the single interactive marker on the copy closest to the viewport center.
export function nearestWorldX(x,center) {
  return x+worldWidth*Math.round((center-x)/worldWidth);
}
export function bufferSize(view, dpr, budget=settledPixels) {
  const ratio=Math.min(dpr || 1,Math.sqrt(budget/(view.w*view.h)));
  return {w:Math.max(1,Math.floor(view.w*ratio)),h:Math.max(1,Math.floor(view.h*ratio))};
}
export function sizeCanvas(canvas,size) {
  if (canvas.width!==size.w) canvas.width=size.w;
  if (canvas.height!==size.h) canvas.height=size.h;
}
export function screenPoint(p,frame) {
  return {x:frame.left+p.x*frame.w*frame.zoom/worldWidth,y:frame.top+p.y*frame.h*frame.zoom/9};
}
export function worldPoint(p,frame) {
  return {x:(p.x-frame.left)*worldWidth/(frame.w*frame.zoom),y:(p.y-frame.top)*9/(frame.h*frame.zoom)};
}
export function worldTransform(ctx,frame,viewport,units) {
  const rx=ctx.canvas.width/viewport.w,ry=ctx.canvas.height/viewport.h;
  ctx.setTransform(rx*frame.w*frame.zoom/(worldWidth*units),0,0,ry*frame.h*frame.zoom/(9*units),rx*frame.left,ry*frame.top);
}
