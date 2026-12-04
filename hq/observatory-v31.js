(()=>{'use strict';
const KEY='jarvis_x_v31_panel_geometry';
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch{return {}}};
const write=v=>{try{localStorage.setItem(KEY,JSON.stringify(v))}catch{}};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const topInset=()=>{const bar=document.querySelector('.jx-command-bar'),pill=document.querySelector('#jx-neural-pill');return Math.max(68,bar?Math.ceil(bar.getBoundingClientRect().bottom+16):68,pill?Math.ceil(pill.getBoundingClientRect().bottom+12):68)};
const bottomInset=()=>Math.max(92,(document.querySelector('.dock')?.getBoundingClientRect().height||0)+24);
const attached=new WeakSet();
function attach(panel){
 if(attached.has(panel))return;
 attached.add(panel);
 panel.dataset.jx31Ready='1';
 panel.classList.add('jx-v31-positioned');
 const type=panel.dataset.type||panel.dataset.panelId||'panel';
 const saved=read()[type]||{};
 const rect=panel.getBoundingClientRect();
 const minTop=topInset(),minBottom=bottomInset();
 const width=clamp(saved.width??Math.min(rect.width||340,innerWidth*.92),260,Math.max(260,innerWidth-16));
 const left=clamp(saved.left??rect.left,8,Math.max(8,innerWidth-width-8));
 const top=clamp(saved.top??rect.top,minTop,Math.max(minTop,innerHeight-minBottom-150));
 const height=clamp(saved.height??(rect.height||260),150,Math.max(150,innerHeight-top-minBottom));
 const geometry={left,top,width,height};
 const apply=g=>{
  panel.style.setProperty('position','fixed','important');
  panel.style.setProperty('transform','none','important');
  // Fixed-position descendants can inherit a non-viewport containing block
  // (for example, an ancestor with filter/transform). Measure its actual
  // zero-origin before converting persisted viewport coordinates.
  panel.style.setProperty('left','0px','important');
  panel.style.setProperty('top','0px','important');
  panel.style.setProperty('width',g.width+'px','important');
  panel.style.setProperty('height',g.height+'px','important');
  panel.style.setProperty('max-height',Math.max(150,innerHeight-g.top-bottomInset())+'px','important');
  const origin=panel.getBoundingClientRect();
  panel.style.setProperty('left',(g.left-origin.left)+'px','important');
  panel.style.setProperty('top',(g.top-origin.top)+'px','important');
 };
 const hasSavedGeometry=saved.left!==undefined||saved.top!==undefined||saved.width!==undefined||saved.height!==undefined;
 if(hasSavedGeometry){panel.classList.add('jx-v31-manual-geometry');apply(geometry);}
 // Keep the initial (responsive-grid) panel inside the space above the fixed dock.
 // Without this bound, tall embedded frames can push the resize target underneath
 // the dock's higher stacking context, so taps land on dock buttons instead.
 // LOCK IN visibility is controlled through a per-panel custom property.
 panel.style.setProperty('display','var(--v31-display, flex)','important');
 panel.style.setProperty('flex-direction','column','important');
 panel.style.setProperty('overflow','hidden','important');
 if(!hasSavedGeometry){
  // The dock can move when its labels wrap in landscape. Clamp against its
  // live top edge rather than a viewport-bottom estimate.
  const dockTop=document.querySelector('.dock')?.getBoundingClientRect().top??(innerHeight-minBottom+24);
  const resizeReach=44+40+8;
  const safeTop=Math.max(minTop,Math.min(rect.top,dockTop-resizeReach));
  const safeHeight=Math.max(150,Math.min(rect.height||260,dockTop-safeTop-16));
  if(safeTop!==rect.top||rect.top+resizeReach>dockTop-8){
   apply({left,width,top:safeTop,height:safeHeight});
  }else{
   panel.style.setProperty('max-height',Math.max(150,dockTop-rect.top-16)+'px','important');
  }
 }
 const panelBody=panel.querySelector(':scope > .v29-panel-body');
 if(panelBody){
  panelBody.style.setProperty('flex','1 1 auto','important');
  panelBody.style.setProperty('min-height','0','important');
  panelBody.style.setProperty('overflow','auto','important');
 }
 // v30 and v31 used to append two resize buttons at the same corner. The older
 // v30 handle intercepted pointer input intended for the persisted v31 geometry.
 panel.querySelectorAll(':scope > .v30-resize').forEach(node=>node.remove());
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
 const minTop=topInset(),minBottom=bottomInset();
 const top=clamp(rect.top,minTop,Math.max(minTop,innerHeight-minBottom-150));
 const height=clamp(rect.height,150,Math.max(150,innerHeight-top-minBottom));
 const width=clamp(rect.width,260,Math.max(260,innerWidth-16));
 gesture={...info,source,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,
  initial:{left:clamp(rect.left,8,Math.max(8,innerWidth-width-8)),top,width,height}};
 // Once a user resizes, detach this panel from the responsive grid track constraints.
 info.panel.classList.add('jx-v31-manual-geometry');
 info.panel.style.setProperty('position','fixed','important');
 info.panel.style.setProperty('left',gesture.initial.left+'px','important');
 info.panel.style.setProperty('top',gesture.initial.top+'px','important');
 info.panel.style.setProperty('width',gesture.initial.width+'px','important');
 info.panel.style.setProperty('height',gesture.initial.height+'px','important');
 info.panel.style.setProperty('max-height',Math.max(150,innerHeight-top-bottomInset())+'px','important');
 info.panel.style.setProperty('max-width','none','important');
 // Disable hit-testing on every iframe while dragging, including nested chat frames.
 document.documentElement.classList.add('jx-v31-drag-active');
 e.preventDefault();
 // Deliberately avoid pointer capture: keep drag events on the normal document stream.
 info.panel.classList.add('jx-v31-dragging');
};
const move=(source,e)=>{
 if(!gesture||gesture.source!==source)return;
 const dx=e.clientX-gesture.startX,dy=e.clientY-gesture.startY,g=gesture.initial;
 const next={...g};
 if(gesture.kind==='move'){
  next.left=clamp(g.left+dx,0,Math.max(0,innerWidth-g.width-24));
  next.top=clamp(g.top+dy,topInset(),Math.max(topInset(),innerHeight-bottomInset()-150));
  // Recompute available height after moving so the resize target cannot slide under the dock.
  next.height=Math.min(g.height,Math.max(150,innerHeight-next.top-bottomInset()));
 }else{
  next.width=clamp(g.width+dx,240,Math.max(240,innerWidth-16));
  next.left=clamp(g.left,8,Math.max(8,innerWidth-next.width-8));
  next.height=clamp(g.height+dy,150,Math.max(150,innerHeight-g.top-bottomInset()));
 }
 const p=gesture.panel;
 p.style.setProperty('position','fixed','important');p.style.setProperty('left',next.left+'px','important');p.style.setProperty('top',next.top+'px','important');
 p.style.setProperty('width',next.width+'px','important');p.style.setProperty('min-width','0','important');p.style.setProperty('max-width','none','important');p.style.setProperty('height',next.height+'px','important');p.style.setProperty('overflow','hidden','important');p.style.setProperty('max-height',Math.max(150,innerHeight-next.top-bottomInset())+'px','important');p.style.setProperty('transform','none','important');
 gesture.current=next;
};
const onPointerMove=e=>{if(gesture?.source==='pointer'){e.preventDefault();move('pointer',e)}};
const onPointerEnd=e=>{if(gesture?.source==='pointer'){if(e.type==='pointerup')move('pointer',e);end()}};
const end=()=>{
 if(!gesture)return;
 const p=gesture.panel,type=p.dataset.type||p.dataset.panelId||'panel';
 const rect=p.getBoundingClientRect();
 // Persist the rendered geometry at release, after the final pointerup position
 // has been applied. Never save an intended width that CSS did not render.
 const state=read();
 state[type]={left:Math.round(rect.left),top:Math.round(rect.top),width:Math.round(rect.width),height:Math.round(rect.height)};
 write(state);p.classList.remove('jx-v31-dragging');
 document.documentElement.classList.remove('jx-v31-drag-active');
 gesture=null;
};
// Keep Pointer Event tracking registered for the full document lifetime.
// This avoids losing the resize stream when pointer capture retargets events.
document.addEventListener('pointermove',onPointerMove,{capture:true,passive:false});
document.addEventListener('pointerup',onPointerEnd,true);
document.addEventListener('pointercancel',onPointerEnd,true);
document.addEventListener('pointerdown',e=>begin('pointer',e),true);
// Mouse fallback is used only where Pointer Events are unavailable.
// Mouse events are a fallback when Pointer Events are absent. In browsers that
// emit both streams, begin() ignores this compatibility event while a pointer
// gesture is already active, so the two paths cannot create duplicate drags.
document.addEventListener('mousedown',e=>begin('mouse',e),true);
window.addEventListener('mousemove',e=>{if(gesture?.source==='mouse')move('mouse',e)},true);
window.addEventListener('mouseup',()=>{if(gesture?.source==='mouse')end()},true);
window.JXObservatoryV31={version:31,active:true,storageKey:KEY};
})();