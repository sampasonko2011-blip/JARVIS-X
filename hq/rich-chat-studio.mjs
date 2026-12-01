/**
 * Rich Chat Studio: presentation and interaction layer for the on-device chat.
 * It never claims hidden reasoning, remote inference, or external tool execution.
 */
const $ = (id) => document.getElementById(id);
const localHeader = document.querySelector("main.local-chat-shell .brand");
const chatMain = document.querySelector(".jx-chat-main");
const transcript = $("transcript") || $("chat-thread");
const message = $("message") || $("chat-compose");
if ((!localHeader && !chatMain) || !transcript || !message) throw new Error("RichChatStudio requires a supported HQ chat surface.");

const state = { fontTheme: "editorial", persona: "architect", behavior: { mode: "normal", reasons: [] }, engine: "LOCAL WEBLLM · NOT LOADED", model: "UNKNOWN", backend: localHeader ? "LOCAL_WEBLLM" : "CLOUD_GATEWAY", stage: "IDLE" };
const root = document.createElement("section");
root.id = "rich-chat-studio";
root.className = "rcs-studio editorial";
root.setAttribute("aria-label", "Rich Chat Studio");
root.innerHTML = `
  <div class="rcs-topline">
    <span class="rcs-engine" id="rcs-engine" role="status" aria-live="polite">${localHeader ? "LOCAL WEBLLM · NOT LOADED" : "CLOUD GATEWAY · NOT VERIFIED"}</span>
    <span class="rcs-cloud" id="rcs-cloud">CLOUD GATEWAY · SIGN-IN REQUIRED</span>
    <span class="rcs-stage" id="rcs-stage">IDLE</span>
  </div>
  <div class="rcs-controls">
    <label>Style <select id="rcs-style"><option value="editorial">Éditorial clair</option><option value="hud-mono">HUD Mono</option><option value="cinema">Cinéma</option></select></label>
    <label>Persona <select id="rcs-persona"><option value="architect">Architecte visuel</option><option value="audit">Audit chirurgical</option><option value="coach">Coach terrain</option></select></label>
     ${localHeader ? "" : '<button type="button" id="rcs-open-image-studio">Préparer une image ↗</button>'}
  </div>
  <div class="rcs-thinking" id="rcs-thinking" aria-live="polite"><span class="rcs-dot"></span><span id="rcs-thinking-label">Aucune génération en cours</span></div>
  <div class="rcs-selection">
    <button type="button" data-action="simplify">Simplifier</button>
    <button type="button" data-action="study">Mettre en fiche</button>
    <button type="button" data-action="clicky">Envoyer vers Clicky</button>
    <button type="button" data-action="storyboard">Créer storyboard</button>
  </div>
  <div class="rcs-storyboard" id="rcs-storyboard" aria-label="Storyboard visuel" hidden></div>
  <section class="rcs-artifact" id="rcs-artifact" aria-label="Interface générée" hidden>
    <div class="rcs-artifact-head"><strong id="rcs-artifact-title">Mini-app générée</strong><span>IFRAME SANDBOX · SANS RÉSEAU</span></div>
    <iframe id="rcs-artifact-frame" title="Mini-application générée en environnement isolé" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe>
    <div class="rcs-artifact-foot"><span id="rcs-artifact-status" role="status" aria-live="polite">Non sauvegardé · validation L3 requise</span><button type="button" id="rcs-artifact-open">Ouvrir dans Artifact Sandbox</button><button type="button" id="rcs-artifact-reset">Réinitialiser / Stopper</button><button type="button" id="rcs-artifact-save" disabled>Demander sauvegarde L3</button></div>
  </section>
  <p class="rcs-note" id="rcs-note">${localHeader ? "Inférence locale WebLLM uniquement. Le Gateway mémoire n’est pas un moteur de réponse Cloud." : "Le statut Cloud est issu des événements réels de la session HQ. Une vérification de santé ne prouve pas à elle seule une génération."} La préparation d’image ouvre Image Studio avec le prompt transféré ; la génération exige une confirmation explicite et le mode Cloudflare Free activé.</p>
`;
if (localHeader) {
  const localStage = document.querySelector(".jx-chat-stage");
  if (!localStage) throw new Error("RichChatStudio could not find the local conversation stage.");
  // Rich Chat Studio is a conversation tool, not a settings control.
  // Keep selection actions visible in the chat surface while engine controls
  // remain inside the dedicated Réglages IA modal.
  localStage.insertBefore(root, transcript);
} else {
  chatMain.insertBefore(root, transcript);
}
root.querySelector("#rcs-open-image-studio")?.addEventListener("click", () => {
  const prompt = String(message.value || "").trim();
  const imageSubject = $("image-subject");
  if (imageSubject && prompt) imageSubject.value = prompt;
  const imageNavigation = document.querySelector('[data-view="images"]');
  if (imageNavigation) imageNavigation.click();
  else setStage("Image Studio indisponible dans cette vue");
});

function setStage(stage) {
  state.stage = String(stage || "IDLE");
  const pill = $("rcs-stage");
  const label = $("rcs-thinking-label");
  if (pill) pill.textContent = state.stage.toUpperCase();
  if (label) label.textContent = state.stage === "IDLE" ? "Aucune génération en cours" : state.stage;
  root.classList.toggle("is-thinking", state.stage !== "IDLE" && state.stage !== "READY" && state.stage !== "ERROR");
}
function setEngine(detail = {}) {
  if (typeof detail.status === "string") state.engine = detail.status;
  if (typeof detail.modelId === "string") state.model = detail.modelId;
  if (typeof detail.backend === "string") state.backend = detail.backend;
  const badge = $("rcs-engine");
  if (badge) badge.textContent = state.backend === "CLOUD_GATEWAY" ? state.engine : state.engine === "READY"
    ? "LOCAL WEBLLM · ACTIVE · " + state.model
    : "LOCAL WEBLLM · " + state.engine;
}
function renderArtifact(artifact) {
  if (!artifact || typeof artifact !== "object" || typeof artifact.html !== "string") throw new TypeError("Artifact must contain an HTML string.");
  if (new TextEncoder().encode(artifact.html).byteLength > 150_000) throw new RangeError("Artifact exceeds the 150 KB sandbox limit.");
  if (/<script\b[^>]*\bsrc\s*=|<script\b[^>]*\btype\s*=\s*["']module["']/i.test(artifact.html)) throw new TypeError("External and module scripts are not allowed in generated artifacts.");
  const title = typeof artifact.title === "string" ? artifact.title.slice(0, 80) : "Mini-app générée";
  const frame = $("rcs-artifact-frame"), panel = $("rcs-artifact"), titleNode = $("rcs-artifact-title");
  const status = $("rcs-artifact-status"), save = $("rcs-artifact-save"), reset = $("rcs-artifact-reset"), open = $("rcs-artifact-open");
  if (!frame || !panel || !titleNode || !status || !save || !reset || !open) return false;
  frame.setAttribute("sandbox", "allow-scripts");
  frame.setAttribute("referrerpolicy", "no-referrer");
  titleNode.textContent = title;
  status.textContent = "Chargement de la page sandbox dédiée…";
  save.disabled = false;
  frame.onload = () => frame.contentWindow?.postMessage({ type: "jx-artifact-render", title, html: artifact.html }, "*");
  frame.src = "./artifact-sandbox.html";
  reset.onclick = () => {
    frame.onload = null;
    frame.src = "about:blank";
    status.textContent = "Sandbox réinitialisée. Un script bloquant le thread principal peut empêcher le navigateur de répondre.";
    save.disabled = true;
  };
  open.onclick = () => {
    if (window.parent === window) { status.textContent = "Ouvre cette conversation depuis le Spatial Observatory pour transférer l’artefact."; return; }
    window.parent.postMessage({ type: "jx:artifact-open-in-studio", artifact: { title, html: artifact.html } }, location.origin);
    status.textContent = "Transfert vers Artifact Sandbox demandé · exécution isolée, sans accès réseau.";
  };
  save.onclick = () => {
    window.dispatchEvent(new CustomEvent("jx:artifact-save-request", { detail: { title, html: artifact.html, requiresL3: true } }));
    status.textContent = "Demande de sauvegarde L3 émise · persistance non confirmée";
  };
  panel.hidden = false;
  return true;
}
window.addEventListener("jx:artifact-save-result", (event) => {
  const status = $("rcs-artifact-status");
  if (status && event.detail?.encrypted === true) status.textContent = "Sauvegardé localement · AES-GCM · " + String(event.detail.status || "ENCRYPTED_OUTBOX");
});
window.addEventListener("message", (event) => {
  const frame = $("rcs-artifact-frame");
  if (!frame || event.source !== frame.contentWindow || event.data?.type !== "jx-artifact-sandbox-status") return;
  const status = $("rcs-artifact-status");
  if (!status) return;
  if (event.data.status === "SCRIPT_EXECUTED") status.textContent = "JavaScript isolé actif · " + String(event.data.scriptCount || 0) + " script(s) · réseau bloqué";
  else if (event.data.status === "SCRIPT_ERROR") status.textContent = "Erreur dans le script de l’artefact · sandbox isolée";
  else if (event.data.status === "REJECTED") status.textContent = "Artefact refusé par la sandbox · " + String(event.data.reason || "format invalide");
});
function processAssistantText(text) {
  const source = String(text ?? "");
  const fence = new RegExp("\\x60{3}jx-artifact\\s*([\\s\\S]*?)\\x60{3}", "i");
  const match = source.match(fence);
  if (!match) return source;
  try {
    renderArtifact(JSON.parse(match[1].trim()));
    return source.replace(match[0], "\\n[Interface interactive affichée dans le Studio ci-dessous.]").trim();
  } catch (error) {
    setStage("Bloc artefact refusé : " + String(error?.message || "format invalide"));
    return source;
  }
}

function behaviorPrompt() {
  const mode = state.behavior.mode;
  if (mode === "calm-stepwise") return "Response adaptation: use a calm, concise, step-by-step explanation. Offer one action at a time; avoid pressure and unnecessary verbosity. Do not infer or mention a health condition.";
  if (mode === "focused") return "Response adaptation: be focused, structured and concise; prioritize the next concrete action.";
  return "";
}
window.addEventListener("jx:behavior-adaptation", (event) => {
  const detail = event.detail || {};
  const allowed = new Set(["normal", "focused", "calm-stepwise"]);
  state.behavior = {
    mode: allowed.has(detail.mode) ? detail.mode : "normal",
    reasons: Array.isArray(detail.reasons) ? detail.reasons.filter(x => typeof x === "string").slice(0, 5) : []
  };
});
function personaPrompt() {
  const prompts = {
    architect: "Persona de présentation : architecte visuel. Structure la réponse avec étapes, relations et exemples concrets, sans prétendre générer des visuels.",
    audit: "Persona de présentation : audit chirurgical. Sépare faits observés, validations, hypothèses, inconnues, risques et tests nécessaires.",
    coach: "Persona de présentation : coach terrain. Donne des consignes pédagogiques, progressives et sûres, adaptées à un adolescent."
  };
  const artifactContract = "Quand une mini-app, une simulation, un schéma ou un outil interactif est explicitement demandé, ajoute un bloc jx-artifact contenant du JSON valide avec title et html. Le HTML/CSS/JS doit être autonome, sans réseau, sans ressource externe, sans import module, sans attribut style ni gestionnaire onclick inline, sans accès au parent, et rester sous 150 Ko. N’émets ce bloc que si un artefact interactif est demandé.";
  return prompts[state.persona] + "\n\n" + behaviorPrompt() + "\n\n" + artifactContract;
}
function addStoryboardCard(title, content) {
  const board = $("rcs-storyboard");
  const card = document.createElement("article");
  card.className = "rcs-card";
  const heading = document.createElement("strong");
  heading.textContent = title;
  const body = document.createElement("p");
  body.textContent = content;
  const copy = document.createElement("button");
  copy.type = "button";
  copy.textContent = "Copier";
  copy.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(content); copy.textContent = "Copié"; }
    catch { body.textContent = content + " (Sélectionne le texte pour le copier manuellement.)"; }
  });
  card.append(heading, body, copy);
  board.append(card);
  board.hidden = false;
}
$("rcs-style").addEventListener("change", (event) => {
  state.fontTheme = event.target.value;
  root.classList.remove("editorial", "hud-mono", "cinema");
  root.classList.add(state.fontTheme);
});
$("rcs-persona").addEventListener("change", (event) => { state.persona = event.target.value; });
root.querySelectorAll("[data-action]").forEach((button) => button.addEventListener("click", () => {
  const selected = window.getSelection()?.toString().trim() || "";
  if (!selected) { setStage("Sélectionne d’abord un passage du cours ou de la réponse."); return; }
  const action = button.dataset.action;
  if (action === "storyboard") { addStoryboardCard("Étape du storyboard", selected); return; }
  const prompts = {
    simplify: "Explique ce passage simplement, avec un exemple :\n" + selected,
    study: "Transforme ce passage en fiche de révision structurée avec définitions et questions :\n" + selected,
    clicky: "Aide-moi à comprendre visuellement ce passage :\n" + selected
  };
  if (action === "clicky") window.dispatchEvent(new CustomEvent("jx:clicky-ask", { detail: { text: prompts.clicky } }));
  message.value = prompts[action] || selected;
  message.focus();
}));
window.addEventListener("jx:chat-engine", (event) => setEngine(event.detail || {}));
window.addEventListener("jx:local-fallback-state", (event) => {
  const detail = event.detail || {};
  const cloud = $("rcs-cloud");
  if (cloud) cloud.textContent = detail.ready === true ? "LOCAL WEBLLM ACTIVE · DEVICE ONLY · CLOUD NOT USED" : "LOCAL FALLBACK · " + (detail.status || "NOT READY");
  if (detail.ready === true) setEngine({ backend: "LOCAL_WEBLLM", status: "READY", modelId: detail.modelId || "MODEL NOT REPORTED" });
  else if (state.backend === "LOCAL_WEBLLM") setEngine({ backend: "LOCAL_WEBLLM", status: detail.status === "FAILED" ? "ERROR" : (detail.status || "DISABLED"), modelId: detail.modelId || state.model });
});
window.addEventListener("jx:gateway-state", (event) => {
  const detail = event.detail || {};
  const cloud = $("rcs-cloud");
  if (cloud) cloud.textContent = detail.ready
    ? detail.mode === "mock" ? "MOCK ROUTE READY · 0 MODEL CALLS" : "LIVE ROUTE READY · NO MODEL CALL YET"
    : "CLOUD GATEWAY · " + (detail.reason || "NOT VERIFIED");
  if (detail.ready && detail.mode === "mock") setEngine({ backend: "CLOUD_GATEWAY", status: "MOCK FIXTURE · NOT AI", modelId: "0 MODEL CALLS" });
  else if (detail.ready && detail.mode === "live") setEngine({ backend: "CLOUD_GATEWAY", status: "CLOUD GATEWAY · AUTHENTICATED · LIVE ROUTE READY", modelId: detail.model || "MODEL NOT REPORTED" });
  if (!detail.ready && detail.mode !== "signed-out") setEngine({ backend: "CLOUD_GATEWAY", status: "CLOUD GATEWAY · NOT VERIFIED", modelId: "UNKNOWN" });
});
if (window.JXGatewayState) window.dispatchEvent(new CustomEvent("jx:gateway-state", { detail: window.JXGatewayState }));
window.addEventListener("jx:assistant-request-start", (event) => {
  const mode = event.detail?.mode;
  if (mode === "mock") {
    setEngine({ backend: "CLOUD_GATEWAY", status: "MOCK FIXTURE · NOT AI", modelId: "0 MODEL CALLS" });
    setStage("Exécution du fixture de test · aucun modèle");
  } else {
    setEngine({ backend: "CLOUD_GATEWAY", status: "CLOUD GATEWAY · REQUEST IN FLIGHT", modelId: "WAITING FOR SERVER RECEIPT" });
    setStage("Requête authentifiée envoyée au Gateway");
  }
});
window.addEventListener("jx:assistant-response", (event) => {
  if (event.detail?.artifact) { try { renderArtifact(event.detail.artifact); } catch (error) { setStage("Artefact refusé : " + error.message); } }
  else if (typeof event.detail?.text === "string") processAssistantText(event.detail.text);
  if (event.detail?.mode === "mock") {
    setEngine({ backend: "CLOUD_GATEWAY", status: "MOCK FIXTURE · NOT AI", modelId: "0 MODEL CALLS" });
    setStage("Fixture reçu · aucune inférence");
  } else {
    setEngine({ backend: "CLOUD_GATEWAY", status: "CLOUD GATEWAY · RESPONSE RECEIVED", modelId: event.detail?.model || "MODEL NOT REPORTED" });
    setStage("Réponse Cloud reçue");
  }
});
window.addEventListener("jx:assistant-request-failed", () => {
  setEngine({ backend: "CLOUD_GATEWAY", status: "CLOUD GATEWAY · REQUEST FAILED", modelId: "UNKNOWN" });
  setStage("Échec de la requête · vérifier le reçu avant toute relance");
});
window.addEventListener("jx:chat-stage", (event) => setStage(event.detail?.stage || "IDLE"));
window.addEventListener("jx:artifact-render", (event) => { try { renderArtifact(event.detail); } catch (error) { setStage("Artefact refusé : " + error.message); } });
window.JXRichChatStudio = Object.freeze({ personaPrompt, behaviorPrompt, getPromptContext: () => ({ mode: state.behavior.mode, instruction: behaviorPrompt() }), renderArtifact, processAssistantText, getState: () => ({ ...state, behavior: { ...state.behavior } }) });
