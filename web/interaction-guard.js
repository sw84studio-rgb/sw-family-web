const editableSelector='input,textarea,select,[contenteditable="true"],[role="textbox"]';
function isEditable(target){
  const element=target?.nodeType===3?target.parentElement:target;
  return !!element?.closest?.(editableSelector);
}
export function installInteractionGuard(doc=globalThis.document,win=globalThis.window){
  if(!doc||!win)return ()=>{};
  const preventOutsideInputs=event=>{if(!isEditable(event.target))event.preventDefault();};
  const preventMultiTouch=event=>{if(event.touches?.length>1)event.preventDefault();};
  const preventZoomKeys=event=>{
    if(!(event.ctrlKey||event.metaKey)||isEditable(event.target))return;
    if(['+','=','-','_','0'].includes(event.key))event.preventDefault();
  };
  const preventWheelZoom=event=>{if(event.ctrlKey)event.preventDefault();};
  const preventSecondClick=event=>{
    if(event.detail>1&&!isEditable(event.target)){
      event.preventDefault();event.stopImmediatePropagation();
    }
  };
  for(const type of ['selectstart','contextmenu','dragstart','dblclick'])doc.addEventListener(type,preventOutsideInputs,true);
  doc.addEventListener('click',preventSecondClick,true);
  doc.addEventListener('touchmove',preventMultiTouch,{capture:true,passive:false});
  win.addEventListener('gesturestart',preventOutsideInputs,{passive:false});
  win.addEventListener('gesturechange',preventOutsideInputs,{passive:false});
  win.addEventListener('gestureend',preventOutsideInputs,{passive:false});
  win.addEventListener('wheel',preventWheelZoom,{passive:false});
  win.addEventListener('keydown',preventZoomKeys,true);
  return ()=>{
    for(const type of ['selectstart','contextmenu','dragstart','dblclick'])doc.removeEventListener(type,preventOutsideInputs,true);
    doc.removeEventListener('click',preventSecondClick,true);
    doc.removeEventListener('touchmove',preventMultiTouch,true);
    win.removeEventListener('gesturestart',preventOutsideInputs);
    win.removeEventListener('gesturechange',preventOutsideInputs);
    win.removeEventListener('gestureend',preventOutsideInputs);
    win.removeEventListener('wheel',preventWheelZoom);
    win.removeEventListener('keydown',preventZoomKeys,true);
  };
}
if(typeof document!=='undefined'&&typeof window!=='undefined')installInteractionGuard(document,window);
