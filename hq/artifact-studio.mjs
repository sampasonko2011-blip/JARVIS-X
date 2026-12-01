const $=id=>document.getElementById(id);
const frame=$("rcs-artifact-frame"),status=$("rcs-artifact-status"),runButton=$("as-run"),saveButton=$("as-save");
let sandboxReady=false,lastRenderedHtml="";
function setStatus(value){status.textContent=value;}
function compileArtifact(){
 const html=$("as-html").value,slash=String.fromCharCode(92);
 const css=$("as-css").value.replace(/<\/style/gi,"<"+slash+"/style");
 const js=$("as-js").value.replace(/<\/script/gi,"<"+slash+"/script");
 if(/<script\b/i.test(html))throw new Error("Place le JavaScript dans le panneau dédié, pas dans le HTML.");
 const title=String($("as-title").value||"AXION mini-app").slice(0,80),safeTitle=title.replace(/[&<>"]/g,"");
 const documentHtml='<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+safeTitle+'</title><style>'+css+'</style></head><body>'+html+'<script>'+js+'</script></body></html>';
 if(new TextEncoder().encode(documentHtml).byteLength>150000)throw new Error("Limite sandbox : 150 Ko maximum.");
 return{title,html:documentHtml};
}
function invalidate(){lastRenderedHtml="";saveButton.disabled=true;setStatus("Code modifié · relance l'exécution avant de pouvoir enregistrer.");}
window.addEventListener("message",event=>{
 if(event.source!==frame.contentWindow||event.data?.type!=="jx-artifact-sandbox-status")return;
 if(event.data.status==="READY"){sandboxReady=true;document.body.dataset.jxEmbedStatus="READY";runButton.disabled=false;setStatus("Sandbox prête · aucun script utilisateur exécuté.");window.dispatchEvent(new CustomEvent("jx:artifact-studio-ready"));if(window.parent!==window)window.parent.postMessage({type:"jx:artifact-studio-ready"},location.origin);return;}
 if(event.data.status==="SCRIPT_EXECUTED")setStatus("Exécution terminée dans l'iframe opaque · "+String(event.data.scriptCount||0)+" script(s) · réseau bloqué.");
 else if(event.data.status==="SCRIPT_ERROR")setStatus("Erreur JavaScript dans la sandbox isolée.");
 else if(event.data.status==="REJECTED")setStatus("Artefact refusé par la sandbox · "+String(event.data.reason||"format invalide"));
});
frame.addEventListener("load",()=>{sandboxReady=false;runButton.disabled=true;saveButton.disabled=true;lastRenderedHtml="";setStatus("Sandbox chargée · attente du signal READY…");});
frame.src="./artifact-sandbox.html";
runButton.addEventListener("click",()=>{
 if(!sandboxReady){setStatus("Sandbox pas encore prête.");return;}
 try{const artifact=compileArtifact();lastRenderedHtml=artifact.html;frame.contentWindow.postMessage({type:"jx-artifact-render",title:artifact.title,html:artifact.html},"*");saveButton.disabled=false;setStatus("Exécution demandée · attente du résultat du sandbox…");}
 catch(error){setStatus("Exécution refusée · "+String(error?.message||error));}
});
saveButton.addEventListener("click",()=>{
 if(!lastRenderedHtml){setStatus("Exécute d'abord le code affiché avant de demander la sauvegarde.");return;}
 window.dispatchEvent(new CustomEvent("jx:artifact-save-request",{detail:{title:$("as-title").value,html:lastRenderedHtml,requiresL3:true}}));
});
$("as-reset").addEventListener("click",()=>{sandboxReady=false;lastRenderedHtml="";runButton.disabled=true;saveButton.disabled=true;frame.src="./artifact-sandbox.html";setStatus("Sandbox réinitialisée · attente du signal READY.");});
for(const id of ["as-title","as-html","as-css","as-js"])$(id).addEventListener("input",invalidate);
window.addEventListener("message",event=>{
 if(event.origin!==location.origin||event.source!==window.parent||event.data?.type!=="jx-artifact-relaunch")return;
 const payload=event.data.artifact;
 if(!payload||typeof payload.html!=="string"||new TextEncoder().encode(payload.html).byteLength>150000)return;
 try{
  const parsed=new DOMParser().parseFromString(payload.html,"text/html");
  const scripts=[...parsed.querySelectorAll("script")].map(node=>node.textContent||"");
  parsed.querySelectorAll("script").forEach(node=>node.remove());
  const styles=[...parsed.querySelectorAll("style")].map(node=>node.textContent||"");
  parsed.querySelectorAll("style").forEach(node=>node.remove());
  $("as-title").value=String(payload.title||"Artefact sauvegardé").slice(0,80);
  $("as-html").value=parsed.body?.innerHTML||"";
  $("as-css").value=styles.join("\n");
  $("as-js").value=scripts.join("\n");
  invalidate();
  if(sandboxReady)runButton.click();
  else{setStatus("Artefact chargé · attente du sandbox pour relancer.");window.addEventListener("jx:artifact-studio-ready",()=>runButton.click(),{once:true});}
 }catch(error){setStatus("Relance impossible · "+String(error?.message||error));}
});
