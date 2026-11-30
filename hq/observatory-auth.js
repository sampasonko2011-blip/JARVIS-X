(() => {
  "use strict";
  const badge=document.getElementById("jx-session-badge");
  if(!badge)return;
  const AUTH_URL="https://xfewajxkqntflfntisut.supabase.co";
  const PUBLISHABLE_KEY="sb_publishable_QBs3Y2uByK2kSWXCPg54CQ_oEYapzLg";
  function show(label,state,title){badge.textContent=label;badge.dataset.sessionState=state;badge.title=title;}
  function readSession(){
    try{
      const s=JSON.parse(sessionStorage.getItem("jx-auth-session")||"null");
      if(!s||typeof s.access_token!=="string"||typeof s.refresh_token!=="string"||
        !Number.isFinite(Number(s.expires_at))||Number(s.expires_at)<=Math.floor(Date.now()/1000))return null;
      return s;
    }catch{return null;}
  }
  function notifyChatFrames(){
    document.querySelectorAll("#v29-panels iframe.v29-chat-frame").forEach(frame=>{
      try{frame.contentWindow?.postMessage({type:"jx:auth-session-state"},location.origin)}catch{}
    });
  }
  function maskEmail(email){
    if(typeof email!=="string"||!email.includes("@"))return "COMPTE VÉRIFIÉ";
    const [local,domain]=email.split("@");
    return (local.length>2?local.slice(0,2)+"•••":"•••")+"@"+domain;
  }
  async function refresh(){
    const session=readSession();
    if(!session){show("STANDBY · SIGN IN REQUIRED","signed-out","Open the existing HQ sign-in drawer.");return;}
    show("SESSION : VÉRIFICATION…","checking","Verifying the existing HQ tab session.");
    try{
      const response=await fetch(AUTH_URL+"/auth/v1/user",{method:"GET",cache:"no-store",
        headers:{apikey:PUBLISHABLE_KEY,Authorization:"Bearer "+session.access_token},signal:AbortSignal.timeout(5000)});
      if(!response.ok){show("STANDBY · SIGN IN REQUIRED","signed-out","The saved HQ session is not accepted. Open HQ to refresh or sign in.");return;}
      const user=await response.json();
      if(!user||typeof user.id!=="string"||user.is_anonymous===true){show("STANDBY · SIGN IN REQUIRED","signed-out","Supabase Auth did not return a verified user.");return;}
      show("SESSION : CONNECTÉ · "+maskEmail(user.email),"connected","Authenticated by Supabase Auth using the existing HQ session in this browser tab.");
      notifyChatFrames();
    }catch{show("SESSION : ÉTAT INDISPONIBLE","unknown","Session verification failed; no connected state is claimed.");}
  }
  badge.addEventListener("click",()=>{location.href="./hq/index.html?jx-auth=1";});
  window.addEventListener("jx:auth-session-state",refresh);
  window.addEventListener("focus",refresh);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
  refresh();
})();
