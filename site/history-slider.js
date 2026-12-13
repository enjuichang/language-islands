// Keep the native range in charge of pressed pointers, touch and keyboard input.
// Hover uses the same thumb travel and seeks at most once per animation frame.
export function bindHistorySlider(slider,pause,seek) {
  const hoverDevice=matchMedia("(any-hover: hover)");
  let frame=0,pending=0;
  function cancelPending() {
    if (frame) cancelAnimationFrame(frame);
    frame=0;
  }
  function hover(event) {
    if (slider.disabled || event.buttons ||
        (event.pointerType!=="mouse" && !(event.pointerType==="pen" && hoverDevice.matches))) return;
    pause();
    const {left,width}=slider.getBoundingClientRect();
    const thumb=parseFloat(getComputedStyle(slider).getPropertyValue("--history-thumb"));
    if (width<=thumb) return;
    const fraction=(event.clientX-left-thumb/2)/(width-thumb);
    pending=Math.round(Math.max(0,Math.min(1,fraction))*Number(slider.max));
    if (pending===slider.valueAsNumber) {cancelPending();return;}
    if (!frame) frame=requestAnimationFrame(()=>{
      frame=0;
      seek(pending);
    });
  }
  slider.onpointerenter=slider.onpointermove=hover;
  slider.onpointerdown=()=>{cancelPending();pause();};
  slider.onkeydown=event=>{
    if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End","PageUp","PageDown"].includes(event.key)) {
      cancelPending();pause();
    }
  };
  slider.oninput=()=>{cancelPending();seek(slider.valueAsNumber);};
  return cancelPending;
}
