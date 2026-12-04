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
let lastInteractedPanel = null;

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

function rememberObservatoryPanel(panel) {
  const host = document.querySelector("#v29-panels");
  if (!panel || !panel.isConnected || !host?.contains(panel)) return null;
  lastInteractedPanel = panel;
  host.querySelectorAll(".v29-panel").forEach(item => {
    if (item === panel) item.dataset.jxActive = "true";
    else delete item.dataset.jxActive;
    // Historical focus markers are deliberately not a source of truth.
    delete item.dataset.jxFocused;
  });
  return panel;
}

function focusedObservatoryPanel() {
  const host = document.querySelector("#v29-panels");
  const activeElement = document.activeElement;
  const activePanel = activeElement?.closest?.("#v29-panels .v29-panel");
  if (activePanel && host?.contains(activePanel)) return rememberObservatoryPanel(activePanel);
  // A fresh dock selection supersedes an older remembered iframe interaction.
  // observatory-v29.js maintains exactly one marker for the currently selected panel.
  const selected = host ? [...host.querySelectorAll(".v29-panel[data-jx-active='true']")] : [];
  if (selected.length === 1) {
    lastInteractedPanel = selected[0];
    return selected[0];
  }
  if (lastInteractedPanel?.isConnected && host?.contains(lastInteractedPanel)) return lastInteractedPanel;
  return null;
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
  const focusedPanel = active && observatory ? focusedObservatoryPanel() : null;
  activeView = active ? (observatory ? focusedPanel?.dataset.type || null : visibleView()) : null;
  shell?.classList.toggle("jx-lock-in", active);
  shell?.classList.toggle("jx-lock-no-focus", active && observatory && !focusedPanel);
  if (observatory) {
    const panels = [...document.querySelectorAll("#v29-panels .v29-panel")];
    if (focusedPanel) {
      panels.forEach(panel => {
        if (panel === focusedPanel) panel.dataset.jxFocused = "true";
        else delete panel.dataset.jxFocused;
      });
      activeView = focusedPanel.dataset.type || null;
    } else if (active) {
      // No trustworthy live/selected panel: fail open and leave all visible.
      panels.forEach(panel => delete panel.dataset.jxFocused);
    }
    panels.forEach(panel => {
      if (active && focusedPanel && panel !== focusedPanel) panel.dataset.jxFocusHidden = "true";
      else delete panel.dataset.jxFocusHidden;
      if (!active) {
        delete panel.dataset.jxFocused;
        delete panel.dataset.jxActive;
      }
    });
    if (!active) lastInteractedPanel = null;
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
    if (!rememberObservatoryPanel(panel)) return;
    if (active) setMode(true);
  };
  // Parent-document events cover regular panel content and iframe elements.
  panelsHost?.addEventListener("pointerdown", event => focusPanel(event.target.closest(".v29-panel")), true);
  panelsHost?.addEventListener("focusin", event => focusPanel(event.target.closest(".v29-panel")));
  panelsHost?.addEventListener("click", event => focusPanel(event.target.closest(".v29-panel")));
  // A click inside an iframe does not bubble into the parent document. When
  // focus enters that browsing context, the parent window blurs; read its
  // activeElement on the next task to capture the iframe's containing panel.
  window.addEventListener("blur", () => {
    setTimeout(() => {
      const panel = document.activeElement?.closest?.("#v29-panels .v29-panel");
      if (panel) focusPanel(panel);
    }, 0);
  });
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
