(()=>{'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const safeRead=(key,fallback)=>{try{const value=localStorage.getItem(key);return value===null?fallback:JSON.parse(value)}catch{return fallback}};
const safeWrite=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}};
const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false;
const host=$('#v29-panels'),dock=$('.dock'),boot=$('#jx-cinema-boot');
if(!host||!dock)return;
document.documentElement.dataset.jxVersion='32';
/* Full-screen, skippable three-act cinema. Existing v31 entry points remain intact. */
if(boot){
 boot.id='jx-cinema-boot';boot.classList.add('jx-v32-cinema');
 const collapse=document.createElement('i'),burst=document.createElement('i'),lock=document.createElement('i');
 collapse.className='jx-v32-collapse';burst.className='jx-v32-supernova';lock.className='jx-v32-lock';
 [collapse,burst,lock].forEach(n=>{n.setAttribute('aria-hidden','true');boot.prepend(n)});
 const skipButton=$('#skip-boot');
 if(skipButton){skipButton.classList.add('jx-v32-skip-portal');document.body.append(skipButton)}
 let skipped=false;
 const skip=()=>{if(skipped)return;skipped=true;try{sessionStorage.setItem('jx_boot_seen','1');sessionStorage.setItem('jx_v54_boot_seen','1')}catch{}skipButton?.remove();boot.classList.add('done');boot.classList.remove('jx-v32-act-1','jx-v32-act-2','jx-v32-act-3');boot.classList.add('boot-dismissed')};
 boot.addEventListener('pointerdown',e=>{if(e.target.closest('#skip-boot'))return;skip()},{passive:true});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')skip()});
 skipButton?.addEventListener('click',skip);
 if(boot.classList.contains('done'))skip();
 else if(!reduced){boot.classList.add('jx-v32-act-1');window.setTimeout(()=>{if(!skipped){boot.classList.remove('jx-v32-act-1');boot.classList.add('jx-v32-act-2')}},600);window.setTimeout(()=>{if(!skipped){boot.classList.remove('jx-v32-act-2');boot.classList.add('jx-v32-act-3')}},1200);window.setTimeout(skip,2050)}else skip();
}
/* One canvas prism and one set of three canvas rings: retire the legacy DOM duplicates. */
$('.astrolabe>.crystal')?.setAttribute('aria-hidden','true');
$$('.astrolabe>.orbit').forEach(node=>node.setAttribute('aria-hidden','true'));
/* The unified workspace owns the center. Keep .v29-panel as the shared module contract for LOCK IN. */
/* Dock: retain existing forge buttons and add reliable touch targets for all requested destinations. */
const entries=[
 ['FOOT PRO','foot-pro'],['RESET HUD','reset']
];
entries.forEach(([label,key])=>{if(dock.querySelector('[data-jx-v32="'+key+'"]'))return;const b=document.createElement(key==='foot-pro'?'a':'button');if(key==='foot-pro'){b.href=location.pathname.includes('/hq/')?'../career/index.html':'./career/index.html';b.setAttribute('aria-label','Open APEX CAREER OS / SAMPA.CO')}else b.type='button';b.dataset.jxV32=key;b.textContent=label;dock.append(b)});
dock.querySelectorAll('[data-v29-add="agents"]').forEach(b=>{b.textContent='AGENTS IA'});
dock.querySelectorAll('[data-v29-add="briefs"]').forEach(b=>{b.textContent='OBJECTIFS'});
dock.querySelectorAll('[data-v29-add="vault"]').forEach(b=>{b.textContent='MÉMOIRE'});
dock.querySelectorAll('[data-v29-add="recovery"]').forEach(b=>{b.textContent='RECOVERY'});
dock.querySelectorAll('[data-v29-add="telemetry"]').forEach(b=>{b.textContent='SYSTÈME'});
dock.querySelectorAll('a[href="./local-chat.html"]').forEach(a=>{a.textContent='CHAT IA'});
function showInfo(title,bodyText){
 let overlay=$('#jx-v32-info');if(!overlay){overlay=document.createElement('section');overlay.id='jx-v32-info';overlay.className='jx-v32-info';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-labelledby','jx-v32-info-title');const card=document.createElement('div');card.className='jx-v32-info-card';const h=document.createElement('h2');h.id='jx-v32-info-title';const p=document.createElement('p');const close=document.createElement('button');close.type='button';close.textContent='CLOSE';close.addEventListener('click',()=>overlay.classList.remove('open'));card.append(h,p,close);overlay.append(card);overlay.addEventListener('click',e=>{if(e.target===overlay)overlay.classList.remove('open')});document.body.append(overlay);overlay._title=h;overlay._copy=p}
 overlay._title.textContent=title;overlay._copy.textContent=bodyText;overlay.classList.add('open');overlay.querySelector('button')?.focus();
}

dock.querySelector('[data-jx-v32="reset"]')?.addEventListener('click',()=>{try{localStorage.removeItem('jarvis_x_v31_panel_geometry');localStorage.removeItem('jarvis_x_v30_panel_sizes');localStorage.removeItem('jarvis_x_v29_positions')}catch{}showInfo('HUD GEOMETRY RESET','Saved panel positions and sizes were cleared. Reload the Observatory to restore the default layout.')});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#jx-v32-info')?.classList.remove('open')});
/* Opt-in 40 Hz binaural pulse, only after a user gesture and only in Focus mode. */
let pulseContext=null,lastPulse=0;
function pulse40(){
 if(localStorage.getItem('jarvis_x_auto_audio')!=='true'||localStorage.getItem('jarvis_x_active_mode')!=='focus')return;
 const now=Date.now();if(now-lastPulse<180)return;lastPulse=now;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
  if(!pulseContext)pulseContext=new Audio();
  if(pulseContext.state==='suspended')pulseContext.resume().catch(()=>{});
  if(pulseContext.state!=='running')return;
  [200,240].forEach(freq=>{const osc=pulseContext.createOscillator(),gain=pulseContext.createGain();osc.type='sine';osc.frequency.value=freq;gain.gain.setValueAtTime(.0001,pulseContext.currentTime);gain.gain.linearRampToValueAtTime(.018,pulseContext.currentTime+.025);gain.gain.setTargetAtTime(.0001,pulseContext.currentTime+.13,.025);osc.connect(gain);gain.connect(pulseContext.destination);osc.start();osc.stop(pulseContext.currentTime+.24);osc.addEventListener('ended',()=>{osc.disconnect();gain.disconnect()},{once:true})});
 }catch{}
}
document.addEventListener('pointerdown',pulse40,{passive:true});document.addEventListener('keydown',pulse40);
window.addEventListener('storage',e=>{if(e.key==='jarvis_x_custom_agents')renderAgents()});
window.JXObservatoryV32={version:32,panels:'local-only',timer:'25/50-minute'};
})();