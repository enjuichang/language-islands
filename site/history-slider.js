// Mouse, pen and touch share the same ruler coordinates and marker hits.
// The native range handles keyboard input and assistive technology.
export function bindHistorySlider(slider,pause,seek,pick=(event,day)=>day) {
  const hoverDevice=matchMedia("(any-hover: hover)");
  let frame=0,pending=0,drag=null;
  function cancelPending() {
    if (frame) cancelAnimationFrame(frame);
    frame=0;
  }
  function point(event,immediate=false) {
    const rect=slider.getBoundingClientRect(),{left,width}=rect;
    const thumb=parseFloat(getComputedStyle(slider).getPropertyValue("--history-thumb"));
    if (width<=thumb) return;
    const fraction=(event.clientX-left-thumb/2)/(width-thumb);
    pending=pick(event,Math.round(Math.max(0,Math.min(1,fraction))*Number(slider.max)),rect);
    if (pending===slider.valueAsNumber) {cancelPending();return;}
    if (immediate) {cancelPending();seek(pending);return;}
    if (!frame) frame=requestAnimationFrame(()=>{
      frame=0;
      seek(pending);
    });
  }
  slider.onpointerenter=slider.onpointermove=event=>{
    if (slider.disabled) return;
    if (drag!==null) {if (event.pointerId===drag) point(event);return;}
    if (event.buttons || (event.pointerType!=="mouse" && !(event.pointerType==="pen" && hoverDevice.matches))) return;
    pause();point(event);
  };
  slider.onpointerdown=event=>{
    if (slider.disabled || event.button!==0 || event.isPrimary===false) return;
    event.preventDefault();cancelPending();pause();
    drag=event.pointerId;slider.setPointerCapture(drag);slider.focus({preventScroll:true});point(event,true);
  };
  slider.onpointerup=event=>{if (event.pointerId===drag) {point(event,true);drag=null;}};
  slider.onlostpointercapture=slider.onpointercancel=()=>{drag=null;cancelPending();};
  slider.onkeydown=event=>{
    if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End","PageUp","PageDown"].includes(event.key)) {
      cancelPending();pause();
    }
  };
  slider.oninput=()=>{cancelPending();seek(slider.valueAsNumber);};
  return cancelPending;
}
