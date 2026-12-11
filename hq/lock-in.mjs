import { selectPanel } from "./lock-in-select.mjs";

/**
 * LOCK IN controller: isolate the newest trustworthy panel intent and expose
 * one global STOP. Selection state is ephemeral and is never persisted.
 */
const shell = document.querySelector(".shell, .jx-spatial-observatory");
const observatory = document.body.classList.contains("jx-spatial-observatory");
const lockButton = document.querySelector("#jx-lock-in");
const stopButton = document.querySelector("#jx-stop");
const status = document.querySelector("#jx-lock-status");
let active = false;
let activeView = null;
let seq = 0;
let dockSelection = null;
let userInteraction = null;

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

function resetSelection() {
  dockSelection = null;
  userInteraction = null;
}

function recordUserInteraction(panel) {
  const host = document.querySelector("#v29-panels");
  if (!panel || !panel.isConnected || !host?.contains(panel)) return null;
  const id = panel.dataset.type;
  if (!id) return null;
  userInteraction = { id, seq: ++seq };
  host.querySelectorAll(".v29-panel").forEach(item => {
    if (item === panel) item.dataset.jxActive = "true";
    else delete item.dataset.jxActive;
  });
  if (active) setMode(true);
  return panel;
}

function focusedObservatoryPanel() {
  const host = document.querySelector("#v29-panels");
  if (!host) return null;
  const connectedIds = [...host.querySelectorAll(".v29-panel[data-type]")]
    .filter(panel => panel.isConnected)
    .map(panel => panel.dataset.type);
  const selectedId = selectPanel({ dockSelection, userInteraction, connectedIds });
  if (!selectedId) return null;
  return [...host.querySelectorAll(".v29-panel[data-type]")]
    .find(panel => panel.dataset.type === selectedId && panel.isConnected) || null;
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
  if (!active) resetSelection();
  const focusedPanel = active && observatory ? focusedObservatoryPanel() : null;
  activeView = active ? (observatory ? focusedPanel?.dataset.type || null : visibleView()) : null;
  shell?.classList.toggle("jx-lock-in", active);
  shell?.classList.toggle("jx-lock-no-focus", active && observatory && !focusedPanel);
  if (observatory) {
    const panels = [...document.querySelectorAll("#v29-panels .v29-panel")];
    if (focusedPanel) {
      panels.forEach(panel => {
        // Required by interstellar-v31.css: this marker is an output consumed
        // by CSS, never an input to selectPanel().
        if (panel === focusedPanel) panel.dataset.jxFocused = "true";
        else delete panel.dataset.jxFocused;
      });
      activeView = focusedPanel.dataset.type || null;
    } else if (active) {
      // No trustworthy live intent: fail open and leave every panel visible.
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
  if (observatory && !active) window.JXObservatoryV31?.revalidate?.();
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
  const observedDocuments = new WeakSet();

  const observeSameOriginFrame = frame => {
    if (!frame || frame.tagName !== "IFRAME") return;
    let frameDocument;
    try {
      frameDocument = frame.contentDocument;
      if (!frameDocument?.documentElement) return;
    } catch {
      return;
    }
    if (observedDocuments.has(frameDocument)) return;
    observedDocuments.add(frameDocument);
    const onRealInput = event => {
      if (!event.isTrusted) return;
      recordUserInteraction(frame.closest("#v29-panels .v29-panel"));
    };
    frameDocument.addEventListener("pointerdown", onRealInput, true);
    frameDocument.addEventListener("keydown", onRealInput, true);
  };

  // Same-origin iframe documents provide definitive user-input signals.
  // Capture load so newly inserted/reloaded panel frames are observed.
  panelsHost?.addEventListener("load", event => {
    observeSameOriginFrame(event.target);
  }, true);
  panelsHost?.querySelectorAll("iframe").forEach(observeSameOriginFrame);

  // Parent-document input is also a direct, trusted interaction signal.
  const onParentInput = event => {
    if (!event.isTrusted) return;
    recordUserInteraction(event.target?.closest?.(".v29-panel"));
  };
  panelsHost?.addEventListener("pointerdown", onParentInput, true);
  panelsHost?.addEventListener("keydown", onParentInput, true);

  // Same-origin frames already observed use their own trusted input listeners.
  // A same-origin frame entered before its load observer exists is observed and
  // its initial interaction is recorded here; cross-origin frames use this fallback.
  window.addEventListener("blur", () => {
    const isUserDriven = Boolean(navigator.userActivation?.isActive);
    if (!isUserDriven) return;
    setTimeout(() => {
      const frame = document.activeElement;
      if (frame?.tagName !== "IFRAME") return;
      let frameDocument = null;
      try {
        frameDocument = frame.contentDocument;
      } catch {
        // Access denied: this is a cross-origin browsing context.
      }
      if (frameDocument?.documentElement) {
        if (observedDocuments.has(frameDocument)) return;
        observeSameOriginFrame(frame);
      }
      recordUserInteraction(frame.closest?.("#v29-panels .v29-panel"));
    }, 0);
  });
}

// Capture explicit dock intent before observatory-v29.js mutates the panel DOM.
// If LOCK IN is active, STOP/reset first, then record this newer dock choice.
document.addEventListener("click", event => {
  const addButton = event.target?.closest?.("[data-v29-add], [data-v29-launcher-add]");
  if (addButton) {
    if (active) setMode(false);
    const id = addButton.dataset.v29Add || addButton.dataset.v29LauncherAdd;
    if (id) dockSelection = { id, seq: ++seq };
    return;
  }
  const nav = event.target?.closest?.("[data-view], [data-go]");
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
