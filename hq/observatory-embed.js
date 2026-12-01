(() => {
  "use strict";
  const params = new URLSearchParams(location.search);
  const requestedView = params.get("jx-embed");
  const embeddedViews = Object.freeze({ pronote: "workspace", clicky: "clicky", images: "images", perception: "perception", forge: "forge", p5: "p5", sync: "sync", upgrades: "upgrades" });

  function initializeEmbeddedView() {
    const view = embeddedViews[requestedView];
    if (!view) return;
    document.body.classList.add("jx-embedded-panel");
    document.querySelector("#jx-arrival")?.remove();
    document.querySelector(".jx-observatory-launch")?.remove();
    const active = document.querySelector("#view-" + view);
    if (!active) { document.body.dataset.jxEmbedStatus = "VIEW_UNAVAILABLE"; return; }
    // Deterministic embedded routing: never fall back to Conversation nexus.
    document.querySelectorAll(".main > .view").forEach(node => node.classList.toggle("hide", node !== active));
    document.querySelectorAll('.nav [data-view]').forEach(node => {
      node.classList.toggle("active", node.dataset.view === view);
      node.setAttribute("aria-current", node.dataset.view === view ? "page" : "false");
    });
    const titles = {
      clicky: ["Clicky · Apple Pencil", "Dedicated Apple Pencil canvas and visual guidance."],
      perception: ["Perception & Oral Coach", "Local support import, microphone and oral practice."],
      images: ["Image Studio · FLUX", "Prepare an image brief; generation remains explicitly gated."],
      forge: ["Capability Forge", "Governed capabilities and approval evidence."],
      p5: ["Memory P5", "Encrypted local queue and offline memory."],
      sync: ["Secure Vault", "Local encrypted backup and portability."],
      upgrades: ["Upgrade Center", "Human-approved changes and release evidence."],
      workspace: ["PRONOTE × Football", "Local academic and training workspace."]
    };
    const title = document.querySelector("#page-title"), subtitle = document.querySelector("#page-sub");
    if (title) title.textContent = titles[view]?.[0] || view;
    if (subtitle) subtitle.textContent = titles[view]?.[1] || "Dedicated AXION workspace.";
    document.body.dataset.jxEmbedStatus = "READY";
    requestAnimationFrame(() => window.dispatchEvent(new CustomEvent("jx:embedded-view-ready", { detail: { view } })));
  }

  if (requestedView && document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeEmbeddedView, { once: true });
  } else if (requestedView) {
    initializeEmbeddedView();
  }

  if (window.parent !== window) {
    window.addEventListener("jx:workload-snapshot", event => {
      const value = event.detail;
      if (!value || value.source !== "pronote+football-import" || typeof value.importedAt !== "string") return;
      const detail = {
        source: "pronote+football-import",
        importedAt: value.importedAt,
        academicDeadlinesNext24h: Number.isInteger(value.academicDeadlinesNext24h) ? value.academicDeadlinesNext24h : undefined,
        trainingSessionsNext24h: Number.isInteger(value.trainingSessionsNext24h) ? value.trainingSessionsNext24h : undefined,
        latestTrainingEndHourLocal: Number.isFinite(value.latestTrainingEndHourLocal) ? value.latestTrainingEndHourLocal : undefined
      };
      window.parent.postMessage({ type: "jx:workload-snapshot", detail }, location.origin);
    });
  }

  window.addEventListener("message", event => {
    if (event.origin !== location.origin || event.data?.type !== "jx:workload-snapshot") return;
    const frames = [...document.querySelectorAll("#v29-panels iframe")];
    if (!frames.some(frame => frame.contentWindow === event.source)) return;
    const detail = event.data.detail;
    if (!detail || detail.source !== "pronote+football-import" || typeof detail.importedAt !== "string") return;
    window.dispatchEvent(new CustomEvent("jx:workload-snapshot", { detail }));
  });
})();
