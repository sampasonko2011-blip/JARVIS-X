(()=>{'use strict';
const KEY='jarvis_x_v31_panel_geometry';
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch{return {}}};
const write=v=>{try{localStorage.setItem(KEY,JSON.stringify(v))}catch{}};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function attach(panel){
 if(panel.dataset.jx31Ready)return;
 panel.dataset.jx31Ready='1';
 panel.classList.add('jx-v31-positioned');
 const type=panel.dataset.type||'panel',all=read(),saved=all[type]||{};
 const rect=panel.getBoundingClientRect();
 const w=saved.width||Math.min(rect.width||340,innerWidth*.92),h=saved.height||rect.height||260;
 const left=saved.left??clamp(rect.left,8,Math.max(8,innerWidth-w-8));
 const top=saved.top??clamp(rect.top,72,Math.max(72,innerHeight-h-90));
 const isV32=type.startsWith('v32-');
 const set=(x,y,width,height)=>{
  panel.style.position='fixed';panel.style.left=x+'px';panel.style.top=y+'px';
  panel.style.width=width+'px';panel.style.height=height+'px';panel.style.transform='none';
 };
 let g={left,top,width:w,height:h};
 // v32 owns its initial layout; v31 writes inline geometry only after an explicit gesture.
 if(!isV32||saved.left!==undefined||saved.top!==undefined||saved.width!==undefined||saved.height!==undefined)
  set(g.left,g.top,g.width,g.height);
 const handle=panel.querySelector('.v29-handle');
 if(handle){handle.textContent='✥ MOVE';handle.setAttribute('aria-label','Move '+type+' panel');}
 const resize=document.createElement('button');resize.type='button';resize.className='jx-v31-resize';
 resize.textContent='↘';resize.setAttribute('aria-label','Resize '+type+' panel');panel.append(resize);
 let action=null,start=null,initial=null,captureTarget=null,pointerMouseGuardUntil=0;
 const begin=(kind,e)=>{
  if(e.button!==undefined&&e.button!==0)return;
  e.preventDefault();e.stopPropagation();
  action=kind;start={x:e.clientX,y:e.clientY};initial={...g};
  captureTarget=kind==='move'?handle:resize;
  if(e.pointerId!==undefined)try{captureTarget?.setPointerCapture?.(e.pointerId)}catch{}
  panel.classList.add('jx-v31-dragging');
 };
 const move=e=>{
  if(!action)return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;
  if(action==='move'){
   g.left=clamp(initial.left+dx,0,innerWidth-90);
   g.top=clamp(initial.top+dy,0,innerHeight-80);
  }else{
   g.width=clamp(initial.width+dx,240,innerWidth-g.left-8);
   g.height=clamp(initial.height+dy,150,innerHeight-g.top-90);
  }
  set(g.left,g.top,g.width,g.height);
 };
 const end=e=>{
  if(!action)return;
  action=null;panel.classList.remove('jx-v31-dragging');
  const state=read();state[type]={...g};write(state);
  if(e?.pointerId!==undefined)try{captureTarget?.releasePointerCapture?.(e.pointerId)}catch{}
  captureTarget=null;
 };
 const kindForTarget=target=>{
  const node=target?.closest?.('.v29-handle, .jx-v31-resize');
  if(!node||!panel.contains(node))return null;
  return node.classList.contains('jx-v31-resize')?'resize':'move';
 };
 // Delegate start events from document so late-created/replaced handles remain draggable.
 document.addEventListener('pointerdown',e=>{
  const kind=kindForTarget(e.target);if(!kind)return;
  pointerMouseGuardUntil=Date.now()+400;begin(kind,e);
 },true);
 document.addEventListener('mousedown',e=>{
  if(Date.now()<pointerMouseGuardUntil)return;
  const kind=kindForTarget(e.target);if(kind)begin(kind,e);
 },true);
 document.addEventListener('pointermove',move,true);
 document.addEventListener('pointerup',end,true);
 document.addEventListener('pointercancel',end,true);
 document.addEventListener('mousemove',e=>{if(Date.now()>=pointerMouseGuardUntil)move(e)},true);
 document.addEventListener('mouseup',e=>{if(Date.now()>=pointerMouseGuardUntil)end(e)},true);
}
const host=document.querySelector('#v29-panels');if(!host)return;
host.querySelectorAll('.v29-panel').forEach(attach);
new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(n=>{
 if(n.nodeType===1){if(n.matches?.('.v29-panel'))attach(n);n.querySelectorAll?.('.v29-panel').forEach(attach)}
}))).observe(host,{childList:true});
document.querySelectorAll('.dock [data-v29-add]').forEach(b=>{
 b.addEventListener('click',()=>{const modal=document.querySelector('#v29-launcher');if(modal?.classList.contains('open'))return;});
});
window.JXObservatoryV31={version:31,active:true,storageKey:KEY};
})();