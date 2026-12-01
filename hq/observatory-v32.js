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
/* The single eight-item dock is authored in observatory.html; v32 adds no secondary controls. */
/* Focus timer restored inside the unified command bar; no legacy side panels are created. */
const commandBar=$('.jx-command-bar');
if(commandBar&&!$('.jx-v32-timer')){
 const timer=document.createElement('section');timer.className='jx-v32-timer';timer.setAttribute('aria-label','Deep work focus timer');
 const title=document.createElement('strong');title.textContent='DEEP WORK SESSION';
 const readout=document.createElement('output');readout.className='jx-v32-clock';readout.textContent='25:00';readout.setAttribute('aria-live','off');
 const controls=document.createElement('div');controls.className='jx-v32-actions';
 const makeButton=label=>{const button=document.createElement('button');button.type='button';button.textContent=label;return button};
 const quick=makeButton('15 MIN'),short=makeButton('25 MIN'),long=makeButton('50 MIN'),start=makeButton('START'),stop=makeButton('STOP');
 const status=document.createElement('p');status.className='jx-v32-status';status.setAttribute('role','status');status.textContent='Ready · no session running';
 controls.append(quick,short,long,start,stop);timer.append(title,readout,controls,status);commandBar.append(timer);
 let remaining=1500,interval=0,deadline=0;
 const display=()=>{readout.textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0')};
 const halt=message=>{if(interval)window.clearInterval(interval);interval=0;start.disabled=false;if(message)status.textContent=message;display()};
 const selectMinutes=minutes=>{const value=Number(minutes);if(!Number.isInteger(value)||value<1||value>180)return false;halt(value+'-minute session selected.');remaining=value*60;display();return true};
 window.setQuickTimerMinutes=selectMinutes;
 quick.addEventListener('click',()=>selectMinutes(15));
 short.addEventListener('click',()=>{halt('25-minute session selected.');remaining=1500;display()});
 long.addEventListener('click',()=>{halt('50-minute session selected.');remaining=3000;display()});
 start.addEventListener('click',()=>{if(interval||remaining<=0)return;start.disabled=true;deadline=Date.now()+remaining*1000;status.textContent='Focus session running.';interval=window.setInterval(()=>{remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));display();if(remaining===0)halt('Session complete · timer stopped at 00:00.')},1000)});
 stop.addEventListener('click',()=>halt('Session stopped.'));
 display();window.addEventListener('pagehide',()=>halt(''));
}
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
/* Side-panel agent renderer intentionally removed; v29 owns the workspace panels. */
window.JXObservatoryV32={version:32,panels:'local-only',timer:'25/50-minute'};
})();