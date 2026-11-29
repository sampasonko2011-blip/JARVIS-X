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
 const top=saved.top??clamp(rect.top,72,Math.max(72,innerHeight-height-90));
 const isV32=type.startsWith('v32-');
 const geometry={left,top,width,height};
 const apply=g=>{
  panel.style.position='fixed';panel.style.left=g.left+'px';panel.style.top=g.top+'px';
  panel.style.width=g.width+'px';panel.style.height=g.height+'px';panel.style.transform='none';
 };
 if(!isV32||saved.left!==undefined||saved.top!==undefined||saved.width!==undefined||saved.height!==undefined)apply(geometry);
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
const diag=(...args)=>console.log('[JX31-DIAG]',...args);
const targetInfo=event=>{
 const path=typeof event.composedPath==='function'?event.composedPath():[event.target];
 const node=path.find(item=>item instanceof Element&&item.matches('.v29-handle, .jx-v31-resize'));
 const panel=node?.closest('.v29-panel');
 diag('targetInfo',{event:event.type,target:event.target?.tagName,targetClass:event.target?.className,path:path.slice(0,8).map(x=>({tag:x?.tagName,id:x?.id,className:typeof x?.className==='string'?x.className:''})),node:node?.className,panel:panel?.dataset?.type});
 if(!node||!panel)return null;
 if(!panel.dataset.jx31Ready)attach(panel);
 return {node,panel,kind:node.classList.contains('jx-v31-resize')?'resize':'move'};
};
const begin=(source,e)=>{
 diag('begin:enter',{source,type:e.type,button:e.button,buttons:e.buttons,pointerId:e.pointerId,target:e.target?.className,gestureActive:!!gesture});
 if(e.button!==undefined&&e.button!==0){diag('begin:reject-button',e.button);return;}
 if(gesture){diag('begin:reject-active-gesture');return;}
 const info=targetInfo(e);if(!info){diag('begin:reject-no-target');return;}
 const rect=info.panel.getBoundingClientRect();
 gesture={...info,source,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,
  initial:{left:rect.left,top:rect.top,width:rect.width,height:rect.height}};
 // Disable hit-testing on every iframe while dragging, including nested chat frames.
 document.documentElement.classList.add('jx-v31-drag-active');
 e.preventDefault();
 if(source==='pointer'&&Number.isInteger(e.pointerId)){try{document.documentElement.setPointerCapture(e.pointerId)}catch{}}
 info.panel.classList.add('jx-v31-dragging');
 diag('begin:accepted',{source,kind:info.kind,panel:info.panel.dataset.type,startX:e.clientX,startY:e.clientY,initial:gesture.initial});
};
const move=(source,e)=>{
 if(!gesture||gesture.source!==source){diag('move:ignored',{source,gestureSource:gesture?.source,active:!!gesture,type:e.type,buttons:e.buttons});return;}
 const dx=e.clientX-gesture.startX,dy=e.clientY-gesture.startY,g=gesture.initial;
 if(!gesture.debugMoved){gesture.debugMoved=true;diag('move:first',{source,type:e.type,buttons:e.buttons,dx,dy,kind:gesture.kind});}
 const next={...g};
 if(gesture.kind==='move'){
  next.left=clamp(g.left+dx,0,innerWidth-90);
  next.top=clamp(g.top+dy,0,innerHeight-80);
 }else{
  next.width=clamp(g.width+dx,240,innerWidth-g.left-8);
  next.height=clamp(g.height+dy,150,innerHeight-g.top-90);
 }
 const p=gesture.panel;
 p.style.position='fixed';p.style.left=next.left+'px';p.style.top=next.top+'px';
 p.style.width=next.width+'px';p.style.height=next.height+'px';p.style.transform='none';
 gesture.current=next;
};
const end=e=>{
 if(!gesture){diag('end:ignored',{type:e?.type});return;}
 diag('end:enter',{type:e?.type,source:gesture.source,panel:gesture.panel.dataset.type,current:gesture.current});
 const p=gesture.panel,type=p.dataset.type||p.dataset.panelId||'panel';
 const rect=p.getBoundingClientRect();
 const state=read();
 state[type]={left:Math.round(rect.left),top:Math.round(rect.top),width:Math.round(rect.width),height:Math.round(rect.height)};
 write(state);diag('end:storage-written',{key:KEY,value:state[type],raw:localStorage.getItem(KEY)});p.classList.remove('jx-v31-dragging');
 document.documentElement.classList.remove('jx-v31-drag-active');
 if(gesture.source==='pointer'){try{document.documentElement.releasePointerCapture?.(gesture.pointerId)}catch{}}
 gesture=null;
};
for(const type of ['pointerdown','mousedown','pointermove','mousemove','pointerup','mouseup','pointercancel'])document.addEventListener(type,e=>{if(type.endsWith('down')||type.endsWith('up')||type==='pointercancel')diag('event',{type,target:e.target?.tagName,targetClass:e.target?.className,buttons:e.buttons,button:e.button,x:e.clientX,y:e.clientY,hit:document.elementFromPoint(e.clientX,e.clientY)?.className,path:(e.composedPath?.()||[]).slice(0,6).map(x=>({tag:x?.tagName,id:x?.id,className:typeof x?.className==='string'?x.className:''}))})},true);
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