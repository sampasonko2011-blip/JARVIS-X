(() => {
  "use strict";
  const params = new URLSearchParams(location.search);
  const requestedView = params.get("jx-embed");
  const embeddedViews = Object.freeze({ pronote: "workspace", clicky: "clicky" });

  function initializeEmbeddedView() {
    const view = embeddedViews[requestedView];
    if (!view) return;
    document.body.classList.add("jx-embedded-panel");
    document.querySelector("#jx-arrival")?.remove();
    document.querySelector(".jx-observatory-launch")?.remove();
    const navigation = document.querySelector('.nav [data-view="' + view + '"]');
    if (navigation) navigation.click();
    const active = document.querySelector("#view-" + view);
    if (!active || active.classList.contains("hide")) {
      document.body.dataset.jxEmbedStatus = "VIEW_UNAVAILABLE";
      return;
    }
    document.body.dataset.jxEmbedStatus = "READY";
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
    if (event.origin !== location.origin || event.data?.type !== "jx:stop") return;
    window.dispatchEvent(new CustomEvent("jx:stop", { detail: { reason: "parent_stop" } }));
  });

  window.addEventListener("message", event => {
    if (event.origin !== location.origin || event.data?.type !== "jx:workload-snapshot") return;
    const frames = [...document.querySelectorAll("#v29-panels iframe")];
    if (!frames.some(frame => frame.contentWindow === event.source)) return;
    const detail = event.data.detail;
    if (!detail || detail.source !== "pronote+football-import" || typeof detail.importedAt !== "string") return;
    window.dispatchEvent(new CustomEvent("jx:workload-snapshot", { detail }));
  });
})();
