(() => {
"use strict";
const $=id=>document.getElementById(id);
const shell=document.querySelector("main.local-chat-shell");
const stage=document.querySelector(".jx-chat-stage");
const header=shell?.querySelector(".brand");
const transcript=$("transcript"),message=$("message"),send=$("send-message"),voice=$("voice-dictation");
if(!shell||!stage||!header||!transcript||!message||!send)return;
const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const button=(cls,label,fn)=>{const b=make("button",cls,label);b.type="button";b.addEventListener("click",fn);return b};
const modal=(id,title)=>{const back=make("div","jx42-modal-backdrop");back.id=id;back.hidden=true;back.setAttribute("aria-hidden","true");const panel=make("section","jx42-modal");panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label",title);const head=make("div","jx42-modal-head");const h=make("h2","",title);const close=button("jx42-modal-close","×",()=>closeModal(back));close.setAttribute("aria-label","Fermer les réglages IA");head.append(h,close);const body=make("div","jx42-modal-body");panel.append(head,body);back.append(panel);document.body.append(back);back.addEventListener("click",e=>{if(e.target===back)closeModal(back)});return{back,body,close,panel}};
const closeModal=back=>{back.hidden=true;back.setAttribute("aria-hidden","true");document.body.classList.remove("jx42-modal-open");};
const openModal=(m,trigger)=>{for(const x of [engineModal,memoryModal,upgradeModal,agentModal])closeModal(x.back);m.back.hidden=false;m.back.setAttribute("aria-hidden","false");document.body.classList.add("jx42-modal-open");m.close.focus();m.trigger=trigger||document.activeElement;};
const engineModal=modal("jx42-engine-modal","ENGINE & MODEL");
engineModal.panel.id="jx42-engine-dialog";
const localBenchmark=$("p4-local-benchmark");if(localBenchmark)engineModal.body.append(localBenchmark);
const memoryModal=modal("jx42-memory-modal","XMEMO · MEMORY VAULT");
const upgradeModal=modal("jx42-upgrade-modal","UPGRADE APPROVAL");
const agentModal=modal("jx42-agent-modal","CREATE CUSTOM AGENT");
const hud=make("div","jx42-hud-actions");
const enginePill=button("jx42-pill primary","Réglages IA",()=>openModal(engineModal,enginePill));enginePill.setAttribute("aria-label","AXION M1 / CLOUD · Réglages IA");
const memoryPill=button("jx42-pill","🧠 XMEMO",()=>openModal(memoryModal,memoryPill));
const upgradePill=button("jx42-pill","🧬 UPGRADES",()=>openModal(upgradeModal,upgradePill));
const count=make("span","jx42-count","0");count.setAttribute("aria-label","propositions en attente");upgradePill.append(count);hud.append(memoryPill,upgradePill);header.insertBefore(enginePill,header.children[2]||null);header.append(hud);
const dock=make("section","jx42-dock");dock.setAttribute("aria-label","Command dock");
const agentStrip=make("div","jx42-agent-strip");agentStrip.setAttribute("aria-label","Agents disponibles");
const quickBar=make("div","jx42-quickbar");quickBar.setAttribute("role","group");quickBar.setAttribute("aria-label","Actions rapides AXION");
for(const [label,prompt] of [["/RÉSUMER","Résume notre conversation avec les décisions et prochaines étapes."],["/PLAN-FOOT","Propose un plan de football progressif et équilibré avec récupération."],["/QUIZ-COURS","Transforme le cours ou le texte fourni en quiz progressif."]]){
 const b=button("jx42-quick-action",label,()=>{message.value=prompt+(message.value.trim()?"\n\nContexte :\n"+message.value.trim():"");message.focus();message.setSelectionRange(message.value.length,message.value.length)});quickBar.append(b);
}
const quickAgent=button("jx42-quick-action create","+ Créer Agent",()=>openModal(agentModal,quickAgent));quickBar.append(quickAgent);
const composer=make("div","jx42-composer");
const actions=message.parentElement?.querySelector(":scope > .actions");
const actionButtons=["voice-dictation","send-message","clear-chat"].map(id=>$(id)).filter(Boolean);
composer.append(message,...actionButtons);if(actions)actions.remove();const voiceStatus=$("voice-dictation-status");
const slash=stage.querySelector(".jx-slash-bar");dock.append(quickBar,composer);if(voiceStatus)dock.append(voiceStatus);shell.append(dock);
const drawer=$("jx-inspector-drawer");
const modelRail=$("jx-model-select")?.closest("aside")||document.querySelector(".jx-model-rail");
const controlRail=document.querySelector(".jx-control-rail");
if(modelRail)engineModal.body.append(modelRail);const loadButton=$("load-model");const loadActions=loadButton?.closest(".actions");if(loadActions&&!engineModal.body.contains(loadActions))engineModal.body.append(loadActions);if(loadButton&&!engineModal.panel.contains(loadButton))engineModal.body.append(loadButton);
if(controlRail){const provider=controlRail.querySelector(".jx-status-panel");const focus=controlRail.querySelector(".jx-focus-panel");const memory=controlRail.querySelector(".jx-memory-panel");if(provider)engineModal.body.append(provider);if(focus)engineModal.body.append(focus);if(memory)memoryModal.body.append(memory)}
const providerGovernancePanel=document.querySelector('[aria-labelledby="jx-provider-heading"]');if(providerGovernancePanel&&!engineModal.body.contains(providerGovernancePanel))engineModal.body.append(providerGovernancePanel);const focusPanel=document.querySelector(".jx-focus-panel");if(focusPanel&&!engineModal.body.contains(focusPanel))engineModal.body.append(focusPanel);const memoryPanel=document.querySelector(".jx-memory-panel");if(memoryPanel&&!memoryModal.body.contains(memoryPanel))memoryModal.body.append(memoryPanel);if(slash)engineModal.body.append(slash);engineModal.body.append(agentStrip);
const agentPanel=document.querySelector('[aria-labelledby="jx-agent-heading"]');
const upgradePanel=document.querySelector('[aria-labelledby="jx-upgrade-heading"]');
const vault=document.querySelector(".jx-vault-list");const xmemoStatus=$("jx-xmemo-sync-status");
if(agentPanel){agentModal.body.append(agentPanel);agentPanel.classList.add("jx42-agent-create")}
if(upgradePanel)upgradeModal.body.append(upgradePanel);
if(xmemoStatus)memoryModal.body.append(xmemoStatus);if(vault)memoryModal.body.append(vault);
if(drawer){drawer.hidden=true;drawer.classList.remove("is-open")}
const status=make("p","jx42-statusline","Sélectionne un agent pour les prochains tours.");agentModal.body.prepend(status);
const agentSelect=$("jx-agent-select-chat")||$("jx-agent-select");
const refreshAgents=()=>{agentStrip.replaceChildren();const opts=agentSelect?[...agentSelect.options]:[];for(const opt of opts){const b=button("jx42-agent",opt.textContent,()=>{if(agentSelect){agentSelect.value=opt.value;agentSelect.dispatchEvent(new Event("change",{bubbles:true}))}refreshAgents();});b.dataset.agent=opt.value;b.setAttribute("aria-pressed",String(agentSelect?.value===opt.value));agentStrip.append(b)}const create=button("jx42-agent create","+ Créer Agent",()=>openModal(agentModal,create));agentStrip.append(create)};
refreshAgents();
const selectObserver=agentSelect?new MutationObserver(refreshAgents):null;if(selectObserver)selectObserver.observe(agentSelect,{childList:true,subtree:true});
const agentForm=$("jx-agent-form");if(agentForm)agentForm.addEventListener("submit",()=>window.setTimeout(()=>{refreshAgents();closeModal(agentModal.back)},0));
const upgradeBox=$("jx-upgrade-proposals");
const refreshCount=()=>{const pending=upgradeBox?[...upgradeBox.querySelectorAll(".jx-upgrade-card")].filter(c=>/PENDING/.test(c.textContent)).length:0;count.textContent=String(pending);count.hidden=pending===0;upgradePill.setAttribute("aria-label","UPGRADES · "+pending+" propositions en attente");};
if(upgradeBox)new MutationObserver(refreshCount).observe(upgradeBox,{childList:true,subtree:true,characterData:true});
const upgradeForm=$("jx-upgrade-form");if(upgradeForm)upgradeForm.addEventListener("submit",()=>window.setTimeout(refreshCount,0));refreshCount();
const statusNode=$("jx-xmemo-sync-status");if(statusNode){const sync=()=>{memoryPill.dataset.state=statusNode.textContent||"local";};new MutationObserver(sync).observe(statusNode,{childList:true,subtree:true,characterData:true});sync()}
for(const b of [enginePill,memoryPill,upgradePill])b.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();b.click()}});
window.addEventListener("keydown",e=>{if(e.key==="Escape"){for(const m of [engineModal,memoryModal,upgradeModal,agentModal])if(!m.back.hidden){closeModal(m.back);m.trigger?.focus?.();break}}});
const firstControl=modelRail?.querySelector("#load-model");if(firstControl)firstControl.setAttribute("aria-label","Load selected model");
const xmemoConsent=$("local-memory-consent");if(xmemoConsent){const label=xmemoConsent.closest("label");if(label)label.classList.add("jx42-memory-consent")}
const focus=$("jx-local-focus-toggle");if(focus)focus.addEventListener("click",()=>{const on=focus.getAttribute("aria-pressed")==="true";focus.setAttribute("aria-pressed",String(!on));focus.textContent=on?"ENTER LOCKED-IN MODE":"EXIT LOCKED-IN MODE"});
if(voice)voice.setAttribute("aria-label","Voice dictation");
const syncDisabled=()=>{if(message.disabled)send.disabled=true;};new MutationObserver(syncDisabled).observe(message,{attributes:true,attributeFilter:["disabled"]});
const oldClear=$("clear-chat");if(oldClear){oldClear.textContent="Clear";oldClear.setAttribute("aria-label","Clear chat")}
refreshAgents();refreshCount();
if(new URLSearchParams(location.search).get('jx-auth')==='1')window.addEventListener('load',()=>openModal(engineModal),{once:true});
})();