/**
 * LOCK IN controller: view isolation + explicit global STOP.
 * STOP aborts registered requests and broadcasts to same-origin workspaces.
 */
const shell = document.querySelector(".shell, .jx-spatial-observatory");
const observatory = document.body.classList.contains("jx-spatial-observatory");
const lockButton = document.querySelector("#jx-lock-in");
const stopButton = document.querySelector("#jx-stop");
const status = document.querySelector("#jx-lock-status");
let active = false;
let activeView = null;

const controllers = window.__jxAbortControllers instanceof Set ? window.__jxAbortControllers : new Set();
window.__jxAbortControllers = controllers;
window.jxRegisterAbortController = controller => {
  if (!(controller instanceof AbortController)) return () => {};
  controllers.add(controller);
  return () => controllers.delete(controller);
};
window.jxAbortAll = reason => {
  for (const controller of [...controllers]) {
    try { controller.abort(reason || "JX_STOP"); } catch {}
  }
  controllers.clear();
};

function focusedObservatoryPanel() {
  // The parent document's activeElement is the iframe when focus is inside
  // an embedded workspace. Prefer this live browser signal over the marker,
  // which can be stale after another iframe receives programmatic focus.
  const activeElement = document.activeElement;
  const activePanel = activeElement?.closest?.("#v29-panels .v29-panel");
  if (activePanel) return activePanel;
  // The marker remains a fallback for panels focused through non-iframe UI.
  return document.querySelector("#v29-panels .v29-panel[data-jx-focused='true']");
}
function visibleView() {
  const legacy = document.querySelector(".main > .view:not(.hide)");
  if (legacy) return legacy.id || "VIEW_UNKNOWN";
  const focused = focusedObservatoryPanel();
  const lastPanel = document.querySelector("#v29-panels .v29-panel:last-child");
  return focused?.dataset.type || lastPanel?.dataset.type || "OBSERVATORY_CORE";
}
function setMode(next) {
  active = Boolean(next);
  activeView = active ? (observatory ? focusedObservatoryPanel()?.dataset.type || null : visibleView()) : null;
  shell?.classList.toggle("jx-lock-in", active);
  shell?.classList.toggle("jx-lock-no-focus", active && observatory && !focusedObservatoryPanel());
  let focusedPanel = null;
  if (observatory) {
    const panels = [...document.querySelectorAll("#v29-panels .v29-panel")];
    focusedPanel = active ? focusedObservatoryPanel() : null;
    if (focusedPanel) {
      panels.forEach(panel => {
        if (panel === focusedPanel) panel.dataset.jxFocused = "true";
        else delete panel.dataset.jxFocused;
      });
      activeView = focusedPanel.dataset.type || null;
    } else if (active) {
      // No live focus and no trustworthy marker: keep every panel visible.
      panels.forEach(panel => delete panel.dataset.jxFocused);
    }
    panels.forEach(panel => {
      if (active && focusedPanel && panel !== focusedPanel) panel.dataset.jxFocusHidden = "true";
      else delete panel.dataset.jxFocusHidden;
    });
    const launcher = document.querySelector("#v29-launcher");
    launcher?.classList.remove("open");
    launcher?.setAttribute("aria-hidden", "true");
  }
  lockButton?.setAttribute("aria-pressed", String(active));
  if (lockButton) lockButton.textContent = active ? "⚡ LOCKED IN" : "⚡ LOCK IN";
  if (status) status.textContent = active
    ? (observatory && !focusedPanel
      ? "LOCKED · NO FOCUSED PANEL · ALL PANELS VISIBLE"
      : "LOCKED · VIEW ISOLATION · " + (activeView || "VIEW_UNKNOWN"))
    : "NORMAL";
}
lockButton?.addEventListener("click", () => setMode(!active));
stopButton?.addEventListener("click", () => {
  window.jxAbortAll("JX_STOP");
  document.querySelectorAll("iframe").forEach(frame => {
    try { frame.contentWindow?.postMessage({ type: "jx:stop", reason: "user_stop" }, location.origin); } catch {}
  });
  setMode(false);
  window.dispatchEvent(new CustomEvent("jx:stop", { detail: { reason: "user_stop" } }));
  if (status) status.textContent = "NORMAL · STOP acknowledged; registered operations aborted and same-origin workspaces notified.";
});
if (observatory) {
  const panelsHost = document.querySelector("#v29-panels");
  const focusPanel = panel => {
    if (!panel) return;
    document.querySelectorAll("#v29-panels .v29-panel").forEach(item => {
      if (item === panel) item.dataset.jxFocused = "true";
      else delete item.dataset.jxFocused;
    });
    if (active) setMode(true);
  };
  panelsHost?.addEventListener("click", event => focusPanel(event.target.closest(".v29-panel")));
  panelsHost?.addEventListener("focusin", event => focusPanel(event.target.closest(".v29-panel")));
}
document.addEventListener("click", event => {
  const nav = event.target.closest("[data-view], [data-go], [data-v29-add]");
  if (active && nav) setMode(false);
}, true);
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && active) setMode(false);
});
window.addEventListener("jx:stop", () => setMode(false));
window.addEventListener("message", event => {
  if (event.origin !== location.origin || event.data?.type !== "jx:stop") return;
  window.jxAbortAll("PARENT_JX_STOP");
  window.dispatchEvent(new CustomEvent("jx:stop", { detail: { reason: "parent_stop" } }));
});
