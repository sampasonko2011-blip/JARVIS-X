import { CreateMLCEngine, prebuiltAppConfig } from "@mlc-ai/web-llm";
import { createCloudLocalFallback, DEFAULT_LOCAL_FALLBACK_MODEL } from "./cloud-local-fallback-core.mjs";

const checkbox = document.getElementById("chat-local-fallback-consent");
const status = document.getElementById("chat-local-fallback-status");
if (checkbox && status) {
  const send = document.getElementById("chat-send");
  const fallback = createCloudLocalFallback({
    createEngine: (modelId, options) => CreateMLCEngine(modelId, { ...options, appConfig: prebuiltAppConfig }),
    modelList: prebuiltAppConfig?.model_list,
    navigatorRef: navigator,
    secureContext: window.isSecureContext === true,
    modelId: DEFAULT_LOCAL_FALLBACK_MODEL,
    onStatus: (detail) => {
      const label = detail.status === "READY"
        ? "WebLLM prêt sur cet appareil · " + detail.modelId
        : detail.status === "LOADING"
          ? "Préparation WebLLM · " + (detail.progress == null ? detail.stage : detail.progress + "%")
          : detail.status === "FAILED"
            ? "WebLLM indisponible · " + (detail.error || "initialisation échouée")
            : detail.status === "DISABLED"
              ? "Fallback local désactivé"
              : "Fallback local activé · moteur non chargé";
      status.textContent = label;
      window.dispatchEvent(new CustomEvent("jx:local-fallback-state", { detail }));
      const cloudTag = document.getElementById("chat-connection-tag")?.textContent || "";
      const cloudReady = /LIVE ROUTE READY|MOCK TEST READY/.test(cloudTag);
      if (send && !cloudReady) send.disabled = detail.ready !== true;
    }
  });

  checkbox.addEventListener("change", async () => {
    fallback.setEnabled(checkbox.checked);
    if (!checkbox.checked) return;
    status.textContent = "Téléchargement/initialisation du petit modèle local. Garde Safari ouvert.";
    try {
      await fallback.prepare();
    } catch (error) {
      status.textContent = "Fallback local non prêt : " + String(error?.message || error);
    }
  });

  window.JXCloudLocalFallback = Object.freeze({
    isEnabled: fallback.isEnabled,
    isReady: fallback.isReady,
    modelId: fallback.modelId,
    generate: fallback.generate
  });
}
