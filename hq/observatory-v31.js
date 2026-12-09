(()=>{'use strict';
const KEY='jarvis_x_v31_panel_geometry';
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch{return {}}};
const write=v=>{try{localStorage.setItem(KEY,JSON.stringify(v))}catch{}};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const topInset=()=>{const bar=document.querySelector('.jx-command-bar'),pill=document.querySelector('#jx-neural-pill');return Math.max(68,bar?Math.ceil(bar.getBoundingClientRect().bottom+16):68,pill?Math.ceil(pill.getBoundingClientRect().bottom+12):68)};
const attached=new WeakSet(),wantedGeometry=new WeakMap(),fixedPanels=new Set();
const dock=()=>document.querySelector('.dock');
const dockTop=()=>dock()?.getBoundingClientRect().top??(innerHeight-92);
function resizeReach(panel){
 const handle=panel.querySelector(':scope > .jx-v31-resize');
 const borderTop=panel.clientTop||Number.parseFloat(getComputedStyle(panel).borderTopWidth)||0;
 const handleStyle=handle?getComputedStyle(handle):getComputedStyle(panel);
 if(handle&&handle.offsetHeight>0)return handle.offsetTop+handle.offsetHeight+borderTop;
 const top=Number.parseFloat(handleStyle.getPropertyValue('--jx-handle-top'));
 const size=Number.parseFloat(handleStyle.getPropertyValue('--jx-handle-size'));
 return (Number.isFinite(top)?top:0)+(Number.isFinite(size)?size:0)+borderTop;
}
function clampToAvailable(wanted,panel){
 const width=clamp(wanted.width,240,Math.max(240,innerWidth-16));
 const left=clamp(wanted.left,8,Math.max(8,innerWidth-width-8));
 const minTop=topInset(),maxTop=Math.max(minTop,dockTop()-resizeReach(panel)-8);
 const top=clamp(wanted.top,minTop,maxTop);
 const height=clamp(wanted.height,150,Math.max(150,dockTop()-top-16));
 return {left,top,width,height};
}
function attach(panel){
 if(attached.has(panel))return;
 attached.add(panel);panel.dataset.jx31Ready='1';panel.classList.add('jx-v31-positioned');
 const type=panel.dataset.type||panel.dataset.panelId||'panel';
 panel.querySelectorAll(':scope > .v30-resize').forEach(node=>node.remove());
 const moveHandle=panel.querySelector('.v29-handle');
 if(moveHandle){moveHandle.textContent='✥ MOVE';moveHandle.setAttribute('aria-label','Move '+type+' panel')}
 let handle=panel.querySelector(':scope > .jx-v31-resize');
 if(!handle){handle=document.createElement('button');handle.type='button';handle.className='jx-v31-resize';handle.textContent='↘';handle.setAttribute('aria-label','Resize '+type+' panel');panel.append(handle)}
 const rect=panel.getBoundingClientRect(),saved=read()[type]||{};
 const hasSaved=saved.left!==undefined||saved.top!==undefined||saved.width!==undefined||saved.height!==undefined;
 const wanted={left:saved.left??rect.left,top:saved.top??rect.top,width:saved.width??(rect.width||340),height:saved.height??(rect.height||260)};
 wantedGeometry.set(panel,wanted);
 panel.style.setProperty('display','var(--v31-display, flex)','important');
 panel.style.setProperty('flex-direction','column','important');
 panel.style.setProperty('overflow','hidden','important');
 const body=panel.querySelector(':scope > .v29-panel-body');
 if(body){body.style.setProperty('flex','1 1 auto','important');body.style.setProperty('min-height','0','important');body.style.setProperty('overflow','auto','important')}
 if(hasSaved){
  panel.classList.add('jx-v31-manual-geometry');fixedPanels.add(panel);apply(clampToAvailable(wanted,panel));
 }else{
  const rendered=clampToAvailable(wanted,panel);
  const needsClamp=Math.abs(rendered.top-rect.top)>1||Math.abs(rendered.height-rect.height)>1||rect.top+resizeReach(panel)>dockTop()-8;
  if(needsClamp){panel.classList.add('jx-v31-manual-geometry');fixedPanels.add(panel);apply(rendered)}
  else panel.style.setProperty('max-height',Math.max(150,dockTop()-rect.top-16)+'px','important');
 }
 function apply(g){
  panel.style.setProperty('position','fixed','important');panel.style.setProperty('transform','none','important');
  panel.style.setProperty('left','0px','important');panel.style.setProperty('top','0px','important');
  panel.style.setProperty('width',g.width+'px','important');panel.style.setProperty('height',g.height+'px','important');
  panel.style.setProperty('max-height',Math.max(150,dockTop()-g.top-16)+'px','important');
  // Preserve transformed-ancestor compensation from the original apply(g).
  const origin=panel.getBoundingClientRect();
  panel.style.setProperty('left',(g.left-origin.left)+'px','important');
  panel.style.setProperty('top',(g.top-origin.top)+'px','important');
 }
 panel.__jxV31Apply=apply;
}
const host=document.querySelector('#v29-panels');if(!host)return;
host.querySelectorAll('.v29-panel').forEach(attach);
new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(n=>{if(n.nodeType===1){if(n.matches?.('.v29-panel'))attach(n);n.querySelectorAll?.('.v29-panel').forEach(attach)}}))).observe(host,{childList:true,subtree:true});
function revalidateFixedPanels(){
 for(const panel of [...fixedPanels]){
  if(!panel.isConnected){fixedPanels.delete(panel);continue}
  const wanted=wantedGeometry.get(panel);
  if(wanted&&panel.__jxV31Apply)panel.__jxV31Apply(clampToAvailable(wanted,panel));
 }
}
let gesture=null;
const targetInfo=e=>{
 const path=typeof e.composedPath==='function'?e.composedPath():[e.target];
 const node=path.find(item=>item instanceof Element&&item.matches('.v29-handle, .jx-v31-resize'));
 const panel=node?.closest('.v29-panel');if(!node||!panel)return null;
 if(!panel.dataset.jx31Ready)attach(panel);
 return {node,panel,kind:node.classList.contains('jx-v31-resize')?'resize':'move'};
};
const begin=(source,e)=>{
 if(e.button!==undefined&&e.button!==0)return;if(gesture)return;
 const info=targetInfo(e);if(!info)return;
 const r=info.panel.getBoundingClientRect(),initial={left:r.left,top:r.top,width:r.width,height:r.height};
 gesture={...info,source,pointerId:Number.isFinite(e.pointerId)?e.pointerId:null,startX:e.clientX,startY:e.clientY,initial,current:initial,moved:false};
 document.documentElement.classList.add('jx-v31-drag-active');e.preventDefault();info.panel.classList.add('jx-v31-dragging');
};
const move=(source,e)=>{
 if(!gesture||gesture.source!==source)return;
 const dx=e.clientX-gesture.startX,dy=e.clientY-gesture.startY,g=gesture.initial,p=gesture.panel;
 if(!gesture.moved){
  if(Math.hypot(dx,dy)<5)return;
  gesture.moved=true;
  p.classList.add('jx-v31-manual-geometry');fixedPanels.add(p);
  p.style.setProperty('position','fixed','important');p.style.setProperty('left',g.left+'px','important');p.style.setProperty('top',g.top+'px','important');
  p.style.setProperty('width',g.width+'px','important');p.style.setProperty('height',g.height+'px','important');
  p.style.setProperty('max-height',Math.max(150,dockTop()-g.top-16)+'px','important');p.style.setProperty('max-width','none','important');
 }
 const minTop=topInset(),maxTop=Math.max(minTop,dockTop()-resizeReach(p)-8),next={...g};
 if(gesture.kind==='move'){
  next.left=clamp(g.left+dx,8,Math.max(8,innerWidth-g.width-8));next.top=clamp(g.top+dy,minTop,maxTop);
  next.height=Math.min(g.height,Math.max(150,dockTop()-next.top-16));
 }else{
  next.width=clamp(g.width+dx,240,Math.max(240,innerWidth-16));next.left=clamp(g.left,8,Math.max(8,innerWidth-next.width-8));
  next.top=clamp(g.top,minTop,maxTop);next.height=clamp(g.height+dy,150,Math.max(150,dockTop()-next.top-16));
 }
 p.style.setProperty('position','fixed','important');p.style.setProperty('left',next.left+'px','important');p.style.setProperty('top',next.top+'px','important');
 p.style.setProperty('width',next.width+'px','important');p.style.setProperty('min-width','0','important');p.style.setProperty('max-width','none','important');
 p.style.setProperty('height',next.height+'px','important');p.style.setProperty('overflow','hidden','important');p.style.setProperty('max-height',Math.max(150,dockTop()-next.top-16)+'px','important');p.style.setProperty('transform','none','important');
 gesture.current=next;
};
const end=()=>{
 if(!gesture)return;
 const current=gesture;gesture=null;
 const p=current.panel;
 p.classList.remove('jx-v31-dragging');document.documentElement.classList.remove('jx-v31-drag-active');
 if(!current.moved)return;
 const type=p.dataset.type||p.dataset.panelId||'panel',wanted=current.current||current.initial;
 wantedGeometry.set(p,wanted);
 const state=read();state[type]={left:Math.round(wanted.left),top:Math.round(wanted.top),width:Math.round(wanted.width),height:Math.round(wanted.height)};write(state);
 revalidateFixedPanels();
};
const onPointerMove=e=>{
 if(gesture?.source!=='pointer')return;
 if(gesture.pointerId!==null&&(!Number.isFinite(e.pointerId)||e.pointerId!==gesture.pointerId))return;
 e.preventDefault();move('pointer',e);
};
const onPointerEnd=e=>{
 if(gesture?.source!=='pointer')return;
 if(gesture.pointerId!==null&&(!Number.isFinite(e.pointerId)||e.pointerId!==gesture.pointerId))return;
 if(e.type==='pointerup')move('pointer',e);
 end();
};
document.addEventListener('pointermove',onPointerMove,{capture:true,passive:false});document.addEventListener('pointerup',onPointerEnd,true);document.addEventListener('pointercancel',onPointerEnd,true);
document.addEventListener('pointerdown',e=>begin('pointer',e),true);document.addEventListener('mousedown',e=>begin('mouse',e),true);
window.addEventListener('mousemove',e=>{if(gesture?.source==='mouse')move('mouse',e)},true);window.addEventListener('mouseup',()=>{if(gesture?.source==='mouse')end()},true);
window.addEventListener('resize',revalidateFixedPanels,{passive:true});window.addEventListener('orientationchange',revalidateFixedPanels,{passive:true});
window.visualViewport?.addEventListener('resize',revalidateFixedPanels,{passive:true});
if(typeof ResizeObserver!=='undefined'&&dock()){const observer=new ResizeObserver(revalidateFixedPanels);observer.observe(dock())}
window.JXObservatoryV31={version:31,active:true,storageKey:KEY,revalidate:revalidateFixedPanels};
})();