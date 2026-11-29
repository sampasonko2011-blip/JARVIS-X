(()=>{'use strict';
const KEY='jarvis_x_v31_panel_geometry';
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch{return {}}};
const write=v=>{try{localStorage.setItem(KEY,JSON.stringify(v))}catch{}};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const attached=new WeakSet();
function attach(panel){
 if(attached.has(panel))return;
 attached.add(panel);
 panel.dataset.jx31Ready='1';
 panel.classList.add('jx-v31-positioned');
 const type=panel.dataset.type||panel.dataset.panelId||'panel';
 const saved=read()[type]||{};
 const rect=panel.getBoundingClientRect();
 const width=saved.width??Math.min(rect.width||340,innerWidth*.92);
 const height=saved.height??(rect.height||260);
 const left=saved.left??clamp(rect.left,8,Math.max(8,innerWidth-width-8));
 // New panels must start below the command bar. The panel's existing inline top
 // otherwise overrides the stylesheet offset and places its handle under LOCK IN.
 const commandBar=document.querySelector('.jx-command-bar');
 const safeTop=Math.max(72,commandBar?Math.ceil(commandBar.getBoundingClientRect().bottom+16):72);
 const top=saved.top??clamp(rect.top,safeTop,Math.max(safeTop,innerHeight-height-90));
 const isV32=type.startsWith('v32-');
 const geometry={left,top,width,height};
 const apply=g=>{
  panel.style.setProperty('position','fixed','important');
  panel.style.setProperty('left',g.left+'px','important');
  panel.style.setProperty('top',g.top+'px','important');
  panel.style.setProperty('width',g.width+'px','important');
  panel.style.setProperty('height',g.height+'px','important');
  panel.style.setProperty('transform','none','important');
 };
 const hasSavedGeometry=saved.left!==undefined||saved.top!==undefined||saved.width!==undefined||saved.height!==undefined;
 if(hasSavedGeometry){panel.classList.add('jx-v31-manual-geometry');apply(geometry);}
 const handle=panel.querySelector('.v29-handle');
 if(handle){handle.textContent='✥ MOVE';handle.setAttribute('aria-label','Move '+type+' panel');}
 if(!panel.querySelector(':scope > .jx-v31-resize')){
  const resize=document.createElement('button');resize.type='button';resize.className='jx-v31-resize';
  resize.textContent='↘';resize.setAttribute('aria-label','Resize '+type+' panel');panel.append(resize);
 }
}
const host=document.querySelector('#v29-panels');
if(!host)return;
host.querySelectorAll('.v29-panel').forEach(attach);
new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(n=>{
 if(n.nodeType===1){if(n.matches?.('.v29-panel'))attach(n);n.querySelectorAll?.('.v29-panel').forEach(attach)}
}))).observe(host,{childList:true,subtree:true});
let gesture=null;
const targetInfo=event=>{
 const path=typeof event.composedPath==='function'?event.composedPath():[event.target];
 const node=path.find(item=>item instanceof Element&&item.matches('.v29-handle, .jx-v31-resize'));
 const panel=node?.closest('.v29-panel');
 if(!node||!panel)return null;
 if(!panel.dataset.jx31Ready)attach(panel);
 return {node,panel,kind:node.classList.contains('jx-v31-resize')?'resize':'move'};
};
const begin=(source,e)=>{
 if(e.button!==undefined&&e.button!==0)return;
 if(gesture)return;
 const info=targetInfo(e);if(!info)return;
 const rect=info.panel.getBoundingClientRect();
 gesture={...info,source,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,
  initial:{left:rect.left,top:rect.top,width:Math.max(260,rect.width),height:Math.max(150,rect.height)}};
 // Once a user resizes, detach this panel from the responsive grid track constraints.
 info.panel.classList.add('jx-v31-manual-geometry');
 info.panel.style.setProperty('position','fixed','important');
 info.panel.style.setProperty('left',Math.round(rect.left)+'px','important');
 info.panel.style.setProperty('top',Math.round(rect.top)+'px','important');
 info.panel.style.setProperty('width',Math.max(260,Math.round(rect.width))+'px','important');
 info.panel.style.setProperty('height',Math.max(150,Math.round(rect.height))+'px','important');
  info.panel.style.setProperty('max-width','none','important');
 // Disable hit-testing on every iframe while dragging, including nested chat frames.
 document.documentElement.classList.add('jx-v31-drag-active');
 e.preventDefault();
 if(source==='pointer'&&Number.isInteger(e.pointerId)){try{document.documentElement.setPointerCapture(e.pointerId)}catch{}}
 info.panel.classList.add('jx-v31-dragging');
};
const move=(source,e)=>{
 if(!gesture||gesture.source!==source)return;
 const dx=e.clientX-gesture.startX,dy=e.clientY-gesture.startY,g=gesture.initial;
 const next={...g};
 if(gesture.kind==='move'){
  next.left=clamp(g.left+dx,0,innerWidth-90);
  next.top=clamp(g.top+dy,0,innerHeight-80);
 }else{
  next.width=clamp(g.width+dx,240,Math.max(240,innerWidth-16));
  // Keep the expanded panel fully inside the viewport; shift left only when needed.
  next.left=clamp(g.left,8,Math.max(8,innerWidth-next.width-8));
  next.height=clamp(g.height+dy,150,Math.max(150,innerHeight-g.top-16));
 }
 const p=gesture.panel;
 p.style.setProperty('position','fixed','important');p.style.setProperty('left',next.left+'px','important');p.style.setProperty('top',next.top+'px','important');
 p.style.setProperty('width',next.width+'px','important');p.style.setProperty('max-width','none','important');p.style.setProperty('height',next.height+'px','important');p.style.setProperty('transform','none','important');
 gesture.current=next;
};
const end=()=>{
 if(!gesture)return;
 const p=gesture.panel,type=p.dataset.type||p.dataset.panelId||'panel';
 const rect=p.getBoundingClientRect();
 const state=read();
 state[type]={left:Math.round(rect.left),top:Math.round(rect.top),width:Math.round(rect.width),height:Math.round(rect.height)};
 write(state);p.classList.remove('jx-v31-dragging');
 document.documentElement.classList.remove('jx-v31-drag-active');
 if(gesture.source==='pointer'){try{document.documentElement.releasePointerCapture?.(gesture.pointerId)}catch{}}
 gesture=null;
};
document.addEventListener('pointerdown',e=>begin('pointer',e),true);
document.addEventListener('pointermove',e=>move('pointer',e),true);
document.addEventListener('pointerup',end,true);
document.addEventListener('pointercancel',end,true);
// Chromium may emit compatibility mouse events as well as pointer events.
// Accept mousemove as a fallback for an active pointer gesture; begin() and
// end() are idempotent because they ignore events when a gesture is active/absent.
document.addEventListener('mousedown',e=>begin('mouse',e),true);
document.addEventListener('mousemove',e=>{if(gesture)move(gesture.source,e)},true);
document.addEventListener('mouseup',end,true);
window.JXObservatoryV31={version:31,active:true,storageKey:KEY};
})();