// Save the map as a PNG: the terrain or globe canvas, the word-ink canvas, the place and
// word labels as they are laid out on screen, and a footer naming the collection and date.
// Labels are HTML, so each one is redrawn from its computed style.

function fontOf(style) {
  return [style.fontStyle,style.fontWeight,style.fontSize,style.fontFamily].join(" ");
}
function roundRect(ctx,x,y,w,h,r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x,y,w,h,Math.min(r,w/2,h/2));else ctx.rect(x,y,w,h);
}
const transparent=color=>!color || color==="transparent" || /rgba\([^)]*,\s*0\)$/.test(color);

function drawBox(ctx,node,origin) {
  const style=getComputedStyle(node),box=node.getBoundingClientRect();
  const x=box.left-origin.left,y=box.top-origin.top,radius=parseFloat(style.borderTopLeftRadius)||0;
  if (style.boxShadow!=="none") {ctx.save();ctx.shadowColor="#18392b40";ctx.shadowBlur=4;ctx.shadowOffsetY=1;}
  roundRect(ctx,x,y,box.width,box.height,radius);
  if (!transparent(style.backgroundColor)) {ctx.fillStyle=style.backgroundColor;ctx.fill();}
  if (style.boxShadow!=="none") ctx.restore();
  const border=parseFloat(style.borderTopWidth)||0;
  if (border && !transparent(style.borderTopColor)) {
    roundRect(ctx,x,y,box.width,box.height,radius);
    ctx.lineWidth=border;ctx.strokeStyle=style.borderTopColor;ctx.stroke();
  }
  const edge=parseFloat(style.borderLeftWidth)||0;
  if (edge>border+.5) {ctx.fillStyle=style.borderLeftColor;ctx.fillRect(x,y,edge,box.height);}
}
// Text lines: the label's own text, or each child element's (a name and its subtitle).
function drawText(ctx,node,origin) {
  const parts=node.children.length?[...node.children]:[node];
  for (const part of parts) {
    const text=part.textContent.trim();
    if (!text || !part.getClientRects().length) continue;
    const style=getComputedStyle(part),box=part.getBoundingClientRect(),outer=node.getBoundingClientRect();
    ctx.save();
    ctx.beginPath();ctx.rect(outer.left-origin.left,outer.top-origin.top,outer.width,outer.height);ctx.clip();
    ctx.font=fontOf(style);ctx.fillStyle=style.color;ctx.textBaseline="middle";
    if (style.textShadow!=="none") {ctx.shadowColor="#fffbdd";ctx.shadowBlur=3;}
    const width=ctx.measureText(text).width,left=box.left-origin.left,middle=box.top-origin.top+box.height/2;
    // Text that fits is centered; text cut off by an ellipsis on screen starts at the left edge.
    if (width<=box.width+1) {ctx.textAlign="center";ctx.fillText(text,left+box.width/2,middle);}
    else {ctx.textAlign="left";ctx.fillText(text,left,middle);}
    ctx.restore();
  }
}
function drawPin(ctx,node,origin) {
  const style=getComputedStyle(node,"::before"),box=node.getBoundingClientRect();
  const radius=parseFloat(style.width)/2+parseFloat(style.borderTopWidth||0);
  ctx.beginPath();ctx.arc(box.left-origin.left+box.width/2,box.top-origin.top+box.height/2,radius,0,2*Math.PI);
  ctx.fillStyle=style.backgroundColor;ctx.fill();
  ctx.lineWidth=parseFloat(style.borderTopWidth)||1.5;ctx.strokeStyle=style.borderTopColor;ctx.stroke();
  // The selected word's name tag sits above its pin.
  if (node.classList.contains("active") && node.dataset.title) {
    const tag=getComputedStyle(node,"::after");
    ctx.font=fontOf(tag);
    const w=ctx.measureText(node.dataset.title).width+14,h=parseFloat(tag.fontSize)*1.5+4;
    const x=box.left-origin.left+box.width/2,y=box.top-origin.top+box.height/2-10-h;
    roundRect(ctx,x-w/2,y,w,h,3);ctx.fillStyle=tag.backgroundColor;ctx.fill();
    ctx.fillStyle=tag.color;ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(node.dataset.title,x,y+h/2);
  }
}

// The dark sea behind the globe, as .ocean.relief-map draws it.
export function globeSea(ctx,w,h) {
  const sea=ctx.createRadialGradient(w*.49,h*.48,0,w*.49,h*.48,Math.hypot(w,h)/2);
  for (const [stop,color] of [[0,"#24444d"],[.42,"#132d38"],[.79,"#0a1c28"],[1,"#081822"]]) sea.addColorStop(stop,color);
  ctx.fillStyle=sea;ctx.fillRect(0,0,w,h);
}
// Draws the map onto canvas, which must already be sized for the map plus its footer at scale.
// background is a color or a painter (ctx, width, height). Each canvas may carry a CSS filter.
export function drawMap(canvas,{ocean,canvases,labels=[],pins=[],footer,background="#c6ddd4",scale=1}) {
  const origin=ocean.getBoundingClientRect();
  const ctx=canvas.getContext("2d");
  ctx.setTransform(scale,0,0,scale,0,0);
  if (typeof background==="function") background(ctx,origin.width,origin.height);
  else {ctx.fillStyle=background;ctx.fillRect(0,0,origin.width,origin.height);}
  for (const entry of canvases) {
    const {canvas:layer,filter="none",clip=null}=entry instanceof HTMLCanvasElement?{canvas:entry}:entry;
    if (layer.hidden || !layer.width) continue;
    ctx.save();
    // clip is the visible [from, to] share of the width, for the compare view's two sides.
    if (clip!==null) {ctx.beginPath();ctx.rect(origin.width*clip[0],0,origin.width*(clip[1]-clip[0]),origin.height);ctx.clip();}
    ctx.filter=filter;ctx.drawImage(layer,0,0,origin.width,origin.height);ctx.restore();
  }
  for (const pin of pins) if (pin.getClientRects().length) drawPin(ctx,pin,origin);
  for (const label of labels) {
    if (!label.getClientRects().length) continue;
    const box=label.getBoundingClientRect();
    if (box.right<origin.left || box.left>origin.right || box.bottom<origin.top || box.top>origin.bottom) continue;
    drawBox(ctx,label,origin);drawText(ctx,label,origin);
  }
  if (footer) {
    ctx.fillStyle="#f9f8f1";ctx.fillRect(0,origin.height,origin.width,footerHeight);
    ctx.fillStyle="#c6c9b9";ctx.fillRect(0,origin.height,origin.width,1);
    ctx.fillStyle="#1b3932";ctx.font='600 14px Georgia,"Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif';
    ctx.textBaseline="middle";ctx.textAlign="left";
    ctx.fillText(footer.left,14,origin.height+footerHeight/2);
    ctx.textAlign="right";ctx.fillStyle="#56665c";ctx.font='13px -apple-system,"Segoe UI",sans-serif';
    ctx.fillText(footer.right,origin.width-14,origin.height+footerHeight/2);
  }
}
export const footerHeight=34;
// A canvas the size of the map and its footer, at the screen's pixel density capped at 2.
export function mapCanvas(ocean,withFooter=true) {
  const origin=ocean.getBoundingClientRect(),scale=Math.min(2,window.devicePixelRatio||1);
  const canvas=document.createElement("canvas");
  canvas.width=Math.round(origin.width*scale);canvas.height=Math.round((origin.height+(withFooter?footerHeight:0))*scale);
  return {canvas,scale};
}
// Returns a PNG blob of the map as it is on screen.
export async function mapImage(options) {
  const {canvas,scale}=mapCanvas(options.ocean,Boolean(options.footer));
  drawMap(canvas,{...options,scale});
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("PNG encoding failed")),"image/png"));
}
