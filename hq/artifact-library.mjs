import { OfflineSyncQueue } from "./offline-sync-queue.mjs";

const host=document.querySelector("#v29-panels");
if(host){
 const queue=new OfflineSyncQueue();
 const mounted=new WeakMap(),pending=new WeakMap();
 const byFrame=frame=>[...host.querySelectorAll("iframe")].includes(frame);
 const findFrame=source=>[...host.querySelectorAll("iframe")].find(frame=>frame.contentWindow===source)||null;
 const validArtifact=value=>value&&typeof value==="object"&&typeof value.title==="string"&&value.title.length<=80&&typeof value.html==="string"&&new TextEncoder().encode(value.html).byteLength<=150000;
 async function refresh(panel,section){
  section.replaceChildren();
  const heading=document.createElement("strong");heading.textContent="MES ARTEFACTS SAUVEGARDÉS";
  const status=document.createElement("p");status.className="artifact-library-status";status.setAttribute("role","status");status.textContent="Lecture du coffre local chiffré…";
  const list=document.createElement("div");list.className="artifact-library-list";section.append(heading,status,list);
  try{
   const records=await queue.list();
   const artifacts=records.filter(record=>record.type==="artifact.save"&&record.metadata?.approval==="L3-human-confirmed"&&typeof record.payload?.html==="string"&&record.payload.html.length>0)
    .sort((a,b)=>Number(b.createdAt)-Number(a.createdAt));
   list.replaceChildren();
   if(!artifacts.length){status.textContent="Aucun artefact L3 sauvegardé sur cet appareil.";return;}
   status.textContent=artifacts.length+" artefact(s) déchiffré(s) localement · aucun envoi réseau.";
   for(const record of artifacts.slice(0,30)){
    const item=document.createElement("article");item.className="artifact-library-item";
    const title=document.createElement("strong");title.textContent=String(record.payload.title||"Artefact sans titre").slice(0,80);
    const meta=document.createElement("small");meta.textContent=new Date(record.createdAt).toLocaleString()+" · AES-GCM · "+String(record.status||"local");
    const launch=document.createElement("button");launch.type="button";launch.textContent="Relancer";
    launch.addEventListener("click",()=>{
     const frame=panel.querySelector('iframe[title="AXION Artifact Sandbox editor"]');
     if(!frame||!byFrame(frame)){status.textContent="Artifact Studio n’est plus ouvert.";return;}
     const artifact={title:record.payload.title,html:record.payload.html};
     if(frame.dataset.artifactStudioReady==="true")frame.contentWindow?.postMessage({type:"jx-artifact-relaunch",artifact},location.origin);
     else{pending.set(frame,artifact);status.textContent="Chargement d’Artifact Studio · relance en attente…";}
    });
    item.append(title,meta,launch);list.append(item);
   }
  }catch(error){status.textContent="Coffre local indisponible · "+String(error?.message||error);}
 }
 function mount(panel){
  if(panel.dataset.type!=="artifact"||mounted.has(panel))return;
  const frame=panel.querySelector('iframe[title="AXION Artifact Sandbox editor"]');
  const body=panel.querySelector(".v29-panel-body");
  if(!frame||!body)return;
  const section=document.createElement("section");section.className="artifact-library";
  body.insertBefore(section,frame.nextSibling);mounted.set(panel,section);
  void refresh(panel,section);
  panel.addEventListener("click",event=>{if(event.target.closest(".v29-handle"))return;void refresh(panel,section);},{passive:true});
  window.addEventListener("message",event=>{
   if(event.origin!==location.origin)return;
   const sourceFrame=findFrame(event.source);if(!sourceFrame||!byFrame(sourceFrame))return;
   if(event.data?.type==="jx:artifact-saved"){void refresh(panel,section);return;}
   if(sourceFrame!==frame)return;
   if(event.data?.type==="jx:artifact-studio-ready"){
    frame.dataset.artifactStudioReady="true";
    const artifact=pending.get(frame);if(artifact){pending.delete(frame);frame.contentWindow?.postMessage({type:"jx-artifact-relaunch",artifact},location.origin);}
   }else if(event.data?.type==="jx:artifact-saved"){void refresh(panel,section);}
  });
 }
 window.addEventListener("message",event=>{
  if(event.origin!==location.origin||event.data?.type!=="jx:artifact-open-in-studio")return;
  const source=findFrame(event.source);
  if(!source||!source.classList.contains("v29-chat-frame")||!byFrame(source)||!validArtifact(event.data.artifact))return;
  if(!host.querySelector('.v29-panel[data-type="artifact"]'))document.querySelector('.dock [data-v29-add="artifact"]')?.click();
  const panel=host.querySelector('.v29-panel[data-type="artifact"]');
  const frame=panel?.querySelector('iframe[title="AXION Artifact Sandbox editor"]');
  if(!panel||!frame)return;
  panel.scrollIntoView({block:"nearest",behavior:"instant"});
  if(frame.dataset.artifactStudioReady==="true")frame.contentWindow?.postMessage({type:"jx-artifact-relaunch",artifact:event.data.artifact},location.origin);
  else pending.set(frame,event.data.artifact);
 });
 host.querySelectorAll('.v29-panel[data-type="artifact"]').forEach(mount);
 new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{
  if(node.nodeType!==1)return;
  if(node.matches?.('.v29-panel[data-type="artifact"]'))mount(node);
  node.querySelectorAll?.('.v29-panel[data-type="artifact"]').forEach(mount);
 }))).observe(host,{childList:true,subtree:true});
}
