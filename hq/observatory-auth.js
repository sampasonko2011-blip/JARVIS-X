(()=>{"use strict";
const badge=document.getElementById("jx-session-badge");if(!badge)return;
const backend=document.querySelector('[data-signal="backend"]');
const AUTH="https://xfewajxkqntflfntisut.supabase.co",KEY="sb_publishable_QBs3Y2uByK2kSWXCPg54CQ_oEYapzLg",GATEWAY=AUTH+"/functions/v1/hq-gateway-v12";
const SESSION="jx-auth-session",SB="sb-xfewajxkqntflfntisut-auth-token";let busy=false;
function show(label,state,title){badge.textContent=label;badge.dataset.sessionState=state;badge.title=title;badge.setAttribute("aria-label",title)}
function backendState(label,state,title){if(backend){backend.textContent=label;backend.dataset.backendState=state;backend.title=title}}
function normalize(v){let s=v;if(typeof s==="string"){try{s=JSON.parse(s)}catch{return null}}if(s?.currentSession)s=s.currentSession;if(s?.session?.access_token)s=s.session;if(!s||typeof s.access_token!=="string"||typeof s.refresh_token!=="string")return null;return{access_token:s.access_token,refresh_token:s.refresh_token,expires_at:Number(s.expires_at)||Math.floor(Date.now()/1000)+Number(s.expires_in||3600)}}
function read(){for(const storage of [sessionStorage,localStorage])try{const s=normalize(storage.getItem(SESSION));if(s)return s}catch{}for(const storage of [localStorage,sessionStorage])try{const s=normalize(storage.getItem(SB));if(s)return s}catch{}return null}
function save(s){const v=JSON.stringify(s);try{sessionStorage.setItem(SESSION,v)}catch{}try{localStorage.setItem(SESSION,v)}catch{}}
function clear(){for(const storage of [sessionStorage,localStorage])try{storage.removeItem(SESSION);storage.removeItem(SB);storage.removeItem("axion_cached_email");storage.removeItem("axion_operator_attested")}catch{}}
async function req(url,options={}){const c=new AbortController(),t=setTimeout(()=>c.abort(),6000);try{return await fetch(url,{...options,cache:"no-store",signal:c.signal})}finally{clearTimeout(t)}}
async function fresh(s){if(s.expires_at>Math.floor(Date.now()/1000)+20)return s;const r=await req(AUTH+"/auth/v1/token?grant_type=refresh_token",{method:"POST",headers:{apikey:KEY,"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({refresh_token:s.refresh_token})});if(!r.ok)return null;const next=normalize(await r.json().catch(()=>null));if(next)save(next);return next}
function notify(){document.querySelectorAll("#v29-panels iframe.v29-chat-frame").forEach(frame=>{try{frame.contentWindow?.postMessage({type:"jx:auth-session-state"},location.origin)}catch{}})}
function mask(e){if(typeof e!=="string"||!e.includes("@"))return"COMPTE VÉRIFIÉ";const [a,b]=e.split("@");return(a.length>2?a.slice(0,2)+"•••":"•••")+"@"+b}
function signIn(){const opened=window.open("./local-chat.html?jx-auth=1","_blank");if(opened){try{opened.opener=null}catch{}}else location.href="./local-chat.html?jx-auth=1"}
async function refresh(){if(busy)return;busy=true;show("SESSION : VÉRIFICATION…","checking","Vérification réelle de la session Supabase.");backendState("VERIFYING","checking","Vérification indépendante du gateway.");let authOK=false;try{
let s=read();if(!s){clear();show("STANDBY · SIGN IN REQUIRED","signed-out","Aucune session Supabase valide. Ouvrir la connexion AXION.");backendState("NOT CONNECTED","offline","Aucune session Auth à présenter au gateway.");notify();return}
s=await fresh(s);if(!s){clear();show("STANDBY · SIGN IN REQUIRED","signed-out","Session expirée et renouvellement impossible.");backendState("NOT CONNECTED","offline","Session Supabase invalide.");notify();return}
const ar=await req(AUTH+"/auth/v1/user",{headers:{apikey:KEY,Authorization:"Bearer "+s.access_token,Accept:"application/json"}}),u=await ar.json().catch(()=>({}));
if(!ar.ok||typeof u.id!=="string"||!u.id||u.is_anonymous===true){clear();show("STANDBY · SIGN IN REQUIRED","signed-out","Supabase Auth n'a pas validé cette session.");backendState("NOT CONNECTED","offline","Session Auth non vérifiée.");notify();return}
authOK=true;show("SESSION : CONNECTÉ · "+mask(u.email)+" · SE DÉCONNECTER","connected","Session vérifiée par Supabase Auth. Appuyer pour se déconnecter de cet appareil.");
const hr=await req(GATEWAY+"/health?identity=jarvis-x&orchestration_mode=support",{headers:{apikey:KEY,Authorization:"Bearer "+s.access_token,Accept:"application/json"}}),h=await hr.json().catch(()=>({}));
if(!hr.ok||h.ok!==true||h.auth!=="verified-supabase-session")backendState("UNAVAILABLE","unavailable","Session Auth valide ; état du gateway non confirmé.");
else if(h.chatEnabled===true)backendState("CONNECTED","ready","Gateway authentifié et sain ; chaque message cloud reste soumis à un consentement séparé et aux contrôles serveur.");
else if(String(h.lockReason||"").includes("adult_operator_billing_attestation_required"))backendState("CONNECTED · OWNER APPROVAL","locked","Gateway joignable ; fonctions cloud verrouillées en attente d'une approbation légitime du propriétaire du compte. Aucune attestation n'est simulée.");
else backendState("CONNECTED · CLOUD LOCKED","locked","Gateway authentifié ; chat hébergé désactivé par la politique serveur.");
notify();
}catch{if(authOK)backendState("UNAVAILABLE","unavailable","Session Auth vérifiée ; vérification gateway indisponible.");else{show("SESSION : ÉTAT INDISPONIBLE","unknown","Échec de vérification Supabase ; aucun état connecté revendiqué.");backendState("UNKNOWN","unknown","Impossible de vérifier le gateway.")}}finally{busy=false}}
async function signOut(){if(busy)return;const s=read();show("DÉCONNEXION…","checking","Déconnexion de cette session AXION.");let revoked=false;if(s?.access_token)try{const r=await req(AUTH+"/auth/v1/logout?scope=local",{method:"POST",headers:{apikey:KEY,Authorization:"Bearer "+s.access_token,Accept:"application/json"}});revoked=r.ok}catch{}clear();show("STANDBY · SIGN IN REQUIRED","signed-out",revoked?"Session locale révoquée par Supabase. Appuyer pour se reconnecter.":"Session locale effacée ; révocation serveur non confirmée.");backendState("NOT CONNECTED","offline","Aucune session Auth active.");notify()}
badge.addEventListener("click",()=>badge.dataset.sessionState==="connected"?signOut():signIn());
window.addEventListener("jx:auth-session-state",refresh);window.addEventListener("focus",refresh);window.addEventListener("pageshow",refresh);
window.addEventListener("storage",e=>{if(e.key===null||[SESSION,SB].includes(e.key))refresh()});document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh()});refresh();
})();