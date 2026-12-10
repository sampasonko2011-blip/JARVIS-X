import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page, browserName }) => {
  await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  // Keep the panel suite independent from WebKit's parent-document actionability stall.
  await page.waitForFunction(() => window.JXObservatoryV32?.version === 32, null, { timeout: 10000 });
  await page.evaluate(() => document.querySelector("#skip-boot")?.click());
  await expect(page.locator("#jx-cinema-boot")).toBeHidden({ timeout: 5000 });
});

async function interactInsideChat(page) {
  const chat = page.frameLocator("iframe.v29-chat-frame");
  const target = chat.getByRole("button", { name: /AXION M1 \/ CLOUD/ });
  await expect(target).toBeVisible({ timeout: 15000 });
  await target.click();
}

const panel = (page, type) => page.locator(`#v29-panels .v29-${type}-workspace`);
const add = (page, type) => page.locator(`.dock [data-v29-add="${type}"]`);
const lock = page => page.locator("#jx-lock-in");

test("a real click inside Chat wins over a stale PRONOTE focus marker", async ({ page }) => {
  test.slow();
  await add(page, "chat").click();
  await add(page, "pronote").click();
  const chat = panel(page, "chat");
  const pronote = panel(page, "pronote");
  await pronote.evaluate(el => { el.dataset.jxFocused = "true"; });
  await interactInsideChat(page);
  await lock(page).click();
  await expect(chat).toHaveCSS("display", "flex");
  await expect(pronote).toHaveCSS("display", "none");
  const computed = await page.evaluate(() => ({
    chat: getComputedStyle(document.querySelector("#v29-panels .v29-chat-workspace")).display,
    pronote: getComputedStyle(document.querySelector("#v29-panels .v29-pronote-workspace")).display
  }));
  expect(computed).toEqual({ chat: "flex", pronote: "none" });
});

test("the last explicitly selected dock panel is used when LOCK IN is clicked immediately", async ({ page }) => {
  await add(page, "chat").click();
  await add(page, "pronote").click();
  await add(page, "chat").click();
  await lock(page).click();
  await expect(panel(page, "chat")).toHaveCSS("display", "flex");
  await expect(panel(page, "pronote")).toHaveCSS("display", "none");
});

test("a new dock selection supersedes an older remembered iframe interaction", async ({ page }) => {
  await add(page, "chat").click();
  await add(page, "pronote").click();
  await page.frameLocator("iframe.v29-chat-frame").locator("body").click({ position: { x: 24, y: 24 } });
  await add(page, "pronote").click();
  await lock(page).click();
  await expect(panel(page, "pronote")).toHaveCSS("display", "flex");
  await expect(panel(page, "chat")).toHaveCSS("display", "none");
});

test("closing the newest interacted panel falls back to the surviving connected dock selection", async ({ page }) => {
  await add(page, "chat").click();
  await add(page, "pronote").click();
  const chat = panel(page, "chat");
  await page.frameLocator("iframe.v29-chat-frame").locator("body").click({ position: { x: 24, y: 24 } });
  await chat.locator('header button[aria-label="Close NEURAL CHAT"]').click();
  await lock(page).click();
  await expect(page.locator("#jx-lock-status")).toContainText("pronote");
  await expect(chat).toHaveCount(0);
  await expect(panel(page, "pronote")).toHaveCSS("display", "flex");
});

test("a stale historical marker alone never selects a panel", async ({ page }) => {
  await add(page, "chat").click();
  await add(page, "pronote").click();
  await expect(panel(page, "chat")).toBeVisible();
  await expect(panel(page, "pronote")).toBeVisible();
  // Clear the controller's private selection state through its real public flow.
  await lock(page).click();
  await page.locator("#jx-stop").click();
  await expect(page.locator("#jx-lock-status")).toContainText("STOP acknowledged");
  await page.evaluate(() => {
    document.querySelectorAll("#v29-panels .v29-panel").forEach(el => {
      delete el.dataset.jxActive;
      el.dataset.jxFocused = "true";
    });
    document.activeElement?.blur?.();
  });
  await lock(page).click();
  await expect(page.locator("#jx-lock-status")).toContainText("NO FOCUSED PANEL");
  await expect(panel(page, "chat")).toHaveCSS("display", "flex");
  await expect(panel(page, "pronote")).toHaveCSS("display", "flex");
});

for (const viewport of [{ width: 820, height: 1180 }, { width: 1180, height: 820 }]) {
  test(`LOCK IN resize target stays above the dock at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await add(page, "chat").click();
    await add(page, "pronote").click();
    await add(page, "chat").click();
    await lock(page).click();
    const handle = panel(page, "chat").locator(".jx-v31-resize");
    const dock = page.locator(".dock");
    await expect(handle).toBeVisible();
    const handleBox = await handle.boundingBox();
    const dockBox = await dock.boundingBox();
    expect(handleBox).not.toBeNull();
    expect(dockBox).not.toBeNull();
    const probe = await page.evaluate(({ handleSelector, dockSelector }) => {
      const handle = document.querySelector(handleSelector);
      const dock = document.querySelector(dockSelector);
      if (!handle || !dock) return null;
      const h = handle.getBoundingClientRect();
      const d = dock.getBoundingClientRect();
      const hit = document.elementFromPoint(h.x + h.width / 2, h.y + h.height / 2);
      return { viewport: [innerWidth, innerHeight], handle: h.toJSON(), dock: d.toJSON(), hit: hit?.className || hit?.tagName };
    }, { handleSelector: "#v29-panels .v29-chat-workspace .jx-v31-resize", dockSelector: ".dock" });
    console.log("[LOCK_IN_GEOMETRY_PROBE]", JSON.stringify(probe));
    expect(handleBox.y + handleBox.height).toBeLessThanOrEqual(dockBox.y - 8);
    await expect(panel(page, "pronote")).toHaveCSS("display", "none");
  });
}

test("a pointer tap without a 5px drag does not promote or persist panel geometry", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await add(page, "chat").click();
  const target = panel(page, "chat");
  const handle = target.locator(".jx-v31-resize");
  const beforeStorage = await page.evaluate(() => localStorage.getItem("jarvis_x_v31_panel_geometry"));
  await target.evaluate(el => el.classList.remove("jx-v31-manual-geometry"));
  const box = await handle.boundingBox();
  expect(box).not.toBeNull();
  await handle.evaluate((el, point) => {
    const x = point.x + point.width / 2;
    const y = point.y + point.height / 2;
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 17, pointerType: "touch", button: 0, clientX: x, clientY: y }));
    el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 17, pointerType: "touch", button: 0, clientX: x + 2, clientY: y + 2 }));
  }, box);
  await expect(target).not.toHaveClass(/jx-v31-manual-geometry/);
  await expect(target).not.toHaveClass(/jx-v31-dragging/);
  expect(await page.evaluate(() => document.documentElement.classList.contains("jx-v31-drag-active"))).toBe(false);
  expect(await page.evaluate(() => localStorage.getItem("jarvis_x_v31_panel_geometry"))).toBe(beforeStorage);
});

test("a wanted portrait panel is clamped in landscape and restored without rewriting storage", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  const wanted = { chat: { left: 24, top: 700, width: 360, height: 200 } };
  const serialized = JSON.stringify(wanted);
  await page.evaluate(value => localStorage.setItem("jarvis_x_v31_panel_geometry", value), serialized);
  await add(page, "chat").click();
  const panelBox = panel(page, "chat");
  await expect(panelBox).toBeVisible();
  await expect(panelBox).toHaveClass(/jx-v31-manual-geometry/);
  const handle = panelBox.locator(".jx-v31-resize");
  await expect.poll(async () => (await panelBox.boundingBox())?.y ?? -1).toBe(700);
  await page.setViewportSize({ width: 1180, height: 820 });
  const rotationProbe = () => page.evaluate(() => {
    const handle = document.querySelector("#v29-panels .v29-chat-workspace .jx-v31-resize");
    const dock = document.querySelector(".dock");
    if (!handle || !dock) return null;
    const h = handle.getBoundingClientRect();
    const d = dock.getBoundingClientRect();
    const hit = document.elementFromPoint(h.x + h.width / 2, h.y + h.height / 2);
    return {
      handleBottom: h.bottom,
      limit: d.top - 8,
      gap: d.top - 8 - h.bottom,
      topOk: h.top >= 68,
      hitResize: Boolean(hit && (hit === handle || handle.contains(hit)))
    };
  });
  await expect.poll(async () => (await rotationProbe())?.gap ?? -Infinity, { timeout: 5000 }).toBeGreaterThanOrEqual(0);
  expect(await rotationProbe()).toMatchObject({ topOk: true, hitResize: true });
  expect(await page.evaluate(() => localStorage.getItem("jarvis_x_v31_panel_geometry"))).toBe(serialized);
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect.poll(async () => (await panelBox.boundingBox())?.y ?? -1, { timeout: 5000 }).toBe(700);
  expect(await page.evaluate(() => localStorage.getItem("jarvis_x_v31_panel_geometry"))).toBe(serialized);
});


test("RED-1: STOP remains visible and hit-testable after the page scrolls", async ({ page }) => {
  await add(page, "chat").click();
  await lock(page).click();
  await page.evaluate(() => {
    document.documentElement.style.minHeight = "1800px";
    document.body.style.minHeight = "1800px";
    window.scrollTo(0, 600);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(500);
  const probe = await page.evaluate(() => {
    const stop = document.querySelector("#jx-stop");
    if (!stop) return null;
    const rect = stop.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    return {
      top: rect.top,
      hitStop: Boolean(hit && (hit === stop || stop.contains(hit))),
      viewportHeight: innerHeight
    };
  });
  expect(probe).not.toBeNull();
  expect(probe.top).toBeGreaterThanOrEqual(0);
  expect(probe.hitStop).toBe(true);
});

test("RED-2: landscape reload without saved v31 geometry does not auto-promote Chat to fixed", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.evaluate(() => {
    localStorage.setItem("jarvis_x_v29_panels", JSON.stringify(["chat"]));
    localStorage.removeItem("jarvis_x_v31_panel_geometry");
  });
  await page.reload();
  await page.waitForFunction(() => window.JXObservatoryV32?.version === 32, null, { timeout: 10000 });
  const chat = panel(page, "chat");
  await expect(chat).toBeVisible();
  const position = await chat.evaluate(el => getComputedStyle(el).position);
  expect(position).not.toBe("fixed");
});

test("RED-3: a trusted Chat interaction before iframe load is retained by LOCK IN", async ({ page }) => {
  let release;
  const loadGate = new Promise(resolve => { release = resolve; });
  await page.route("**/local-chat-sw-register.js*", route => loadGate.then(() => route.continue()));
  try {
    await add(page, "chat").click();
    await add(page, "pronote").click();
    await page.evaluate(() => {
      window.__chatIframeLoaded = false;
      const frame = document.querySelector("#v29-panels iframe.v29-chat-frame");
      if (!frame) throw new Error("Chat iframe was not inserted");
      frame.addEventListener("load", () => { window.__chatIframeLoaded = true; }, { once: true });
    });
    const chatFrame = page.frameLocator("iframe.v29-chat-frame");
    const visibleControl = chatFrame.getByRole("button", { name: /AXION M1 \/ CLOUD/i });
    await expect(visibleControl).toBeVisible({ timeout: 15000 });
    const loadedBeforeClick = await page.evaluate(() => window.__chatIframeLoaded);
    expect(loadedBeforeClick).toBe(false);
    await panel(page, "pronote").evaluate(el => { el.dataset.jxFocused = "true"; });
    await visibleControl.click();
    const loadedAtClick = await page.evaluate(() => window.__chatIframeLoaded);
    expect(loadedAtClick).toBe(false);
    await lock(page).click();
    await expect(panel(page, "chat")).toHaveCSS("display", "flex");
    await expect(panel(page, "pronote")).toHaveCSS("display", "none");
  } finally {
    release();
  }
});

test("RED-4: a secondary pointer cannot move or terminate the primary panel gesture", async ({ page }) => {
  await add(page, "chat").click();
  const target = panel(page, "chat");
  const handle = target.locator(".jx-v31-resize");
  await expect(handle).toBeVisible();
  const probe = await page.evaluate(() => {
    const handle = document.querySelector("#v29-panels .v29-chat-workspace .jx-v31-resize");
    const panel = handle?.closest(".v29-panel");
    if (!handle || !panel) return null;
    const rect = panel.getBoundingClientRect();
    const x = rect.left + 80;
    const y = rect.top + 80;
    const dispatch = (target, type, pointerId, clientX, clientY, isPrimary) => target.dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: "touch",
      isPrimary,
      button: 0,
      clientX,
      clientY
    }));
    dispatch(handle, "pointerdown", 1, x, y, true);
    dispatch(document, "pointermove", 2, x + 40, y + 30, false);
    dispatch(document, "pointerup", 2, x + 40, y + 30, false);
    const afterSecondary = panel.getBoundingClientRect();
    const activeAfterSecondary = document.documentElement.classList.contains("jx-v31-drag-active");
    const draggingAfterSecondary = panel.classList.contains("jx-v31-dragging");
    dispatch(document, "pointermove", 1, x + 80, y + 60, true);
    const afterPrimaryMove = panel.getBoundingClientRect();
    const primaryContinued =
      Math.abs(afterPrimaryMove.width - afterSecondary.width) > 0.5 ||
      Math.abs(afterPrimaryMove.height - afterSecondary.height) > 0.5 ||
      Math.abs(afterPrimaryMove.left - afterSecondary.left) > 0.5 ||
      Math.abs(afterPrimaryMove.top - afterSecondary.top) > 0.5;
    dispatch(document, "pointerup", 1, x + 80, y + 60, true);
    return { activeAfterSecondary, draggingAfterSecondary, primaryContinued };
  });
  expect(probe).not.toBeNull();
  expect(probe).toEqual({
    activeAfterSecondary: true,
    draggingAfterSecondary: true,
    primaryContinued: true
  });
});


test("RED-4: primary pointerId 0 remains authoritative after threshold and isolates localStorage", async ({ page }) => {
  await add(page, "chat").click();
  const target = panel(page, "chat");
  const handle = target.locator(".jx-v31-resize");
  await expect(handle).toBeVisible();
  const beforeStorage = await page.evaluate(() => localStorage.getItem("jarvis_x_v31_panel_geometry"));
  const probe = await page.evaluate(() => {
    const handle = document.querySelector("#v29-panels .v29-chat-workspace .jx-v31-resize");
    const panel = handle?.closest(".v29-panel");
    if (!handle || !panel) return null;
    const rect = panel.getBoundingClientRect();
    const handleRect = handle.getBoundingClientRect();
    const x = handleRect.left + handleRect.width / 2;
    const y = handleRect.top + handleRect.height / 2;
    const dispatch = (target, type, pointerId, clientX, clientY, isPrimary) => target.dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: "touch",
      isPrimary,
      button: 0,
      clientX,
      clientY
    }));
    const geometry = () => {
      const r = panel.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    };
    dispatch(handle, "pointerdown", 0, x, y, true);
    dispatch(document, "pointermove", 0, x + 20, y, true);
    const afterPrimaryThreshold = geometry();
    const storageAfterPrimaryMove = localStorage.getItem("jarvis_x_v31_panel_geometry");
    dispatch(handle, "pointerdown", 2, x + 100, y + 100, false);
    dispatch(document, "pointermove", 2, x + 120, y + 120, false);
    dispatch(document, "pointercancel", 2, x + 120, y + 120, false);
    const afterSecondary = geometry();
    const activeAfterSecondary = document.documentElement.classList.contains("jx-v31-drag-active");
    const draggingAfterSecondary = panel.classList.contains("jx-v31-dragging");
    dispatch(document, "pointermove", 0, x + 40, y, true);
    const afterPrimaryContinues = geometry();
    const storageBeforePrimaryUp = localStorage.getItem("jarvis_x_v31_panel_geometry");
    dispatch(document, "pointerup", 0, x + 40, y, true);
    const afterPrimaryUp = geometry();
    const stored = JSON.parse(localStorage.getItem("jarvis_x_v31_panel_geometry") || "{}").chat || null;
    return {
      initial: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      afterPrimaryThreshold,
      afterSecondary,
      afterPrimaryContinues,
      afterPrimaryUp,
      activeAfterSecondary,
      draggingAfterSecondary,
      storageAfterPrimaryMove,
      storageBeforePrimaryUp,
      stored,
      activeAfterPrimaryUp: document.documentElement.classList.contains("jx-v31-drag-active"),
      draggingAfterPrimaryUp: panel.classList.contains("jx-v31-dragging")
    };
  });
  expect(probe).not.toBeNull();
  expect(probe.afterPrimaryThreshold.width).toBeGreaterThan(probe.initial.width + 5);
  expect(probe.activeAfterSecondary).toBe(true);
  expect(probe.draggingAfterSecondary).toBe(true);
  expect(probe.afterSecondary.width).toBeCloseTo(probe.afterPrimaryThreshold.width, 1);
  expect(probe.afterSecondary.height).toBeCloseTo(probe.afterPrimaryThreshold.height, 1);
  expect(probe.afterPrimaryContinues.width).toBeGreaterThan(probe.afterSecondary.width + 5);
  expect(probe.storageAfterPrimaryMove).toBe(beforeStorage);
  expect(probe.storageBeforePrimaryUp).toBe(beforeStorage);
  expect(probe.activeAfterPrimaryUp).toBe(false);
  expect(probe.draggingAfterPrimaryUp).toBe(false);
  expect(probe.stored).not.toBeNull();
  expect(probe.stored.width).toBe(Math.round(probe.afterPrimaryUp.width));
  expect(probe.stored.height).toBe(Math.round(probe.afterPrimaryUp.height));
  expect(probe.stored.left).toBe(Math.round(probe.afterPrimaryUp.left));
  expect(probe.stored.top).toBe(Math.round(probe.afterPrimaryUp.top));
});

test("RED-4: primary pointercancel cleans up, persists the last geometry, and permits a new gesture", async ({ page }) => {
  await add(page, "chat").click();
  const target = panel(page, "chat");
  const handle = target.locator(".jx-v31-resize");
  await expect(handle).toBeVisible();
  const probe = await page.evaluate(() => {
    const handle = document.querySelector("#v29-panels .v29-chat-workspace .jx-v31-resize");
    const panel = handle?.closest(".v29-panel");
    if (!handle || !panel) return null;
    const handleRect = handle.getBoundingClientRect();
    const x = handleRect.left + handleRect.width / 2;
    const y = handleRect.top + handleRect.height / 2;
    const dispatch = (target, type, pointerId, clientX, clientY, isPrimary) => target.dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: "touch",
      isPrimary,
      button: 0,
      clientX,
      clientY
    }));
    const geometry = () => {
      const r = panel.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    };
    dispatch(handle, "pointerdown", 3, x, y, true);
    dispatch(document, "pointermove", 3, x + 24, y, true);
    const beforeCancel = geometry();
    dispatch(document, "pointercancel", 3, x + 24, y, true);
    const afterCancel = geometry();
    const storedAfterCancel = JSON.parse(localStorage.getItem("jarvis_x_v31_panel_geometry") || "{}").chat || null;
    const activeAfterCancel = document.documentElement.classList.contains("jx-v31-drag-active");
    const draggingAfterCancel = panel.classList.contains("jx-v31-dragging");
    dispatch(handle, "pointerdown", 4, x + 24, y, true);
    dispatch(document, "pointermove", 4, x + 40, y, true);
    const afterNewMove = geometry();
    dispatch(document, "pointerup", 4, x + 40, y, true);
    const afterNewUp = geometry();
    const storedAfterNewUp = JSON.parse(localStorage.getItem("jarvis_x_v31_panel_geometry") || "{}").chat || null;
    return {
      beforeCancel,
      afterCancel,
      storedAfterCancel,
      activeAfterCancel,
      draggingAfterCancel,
      afterNewMove,
      afterNewUp,
      storedAfterNewUp,
      activeAfterNewUp: document.documentElement.classList.contains("jx-v31-drag-active"),
      draggingAfterNewUp: panel.classList.contains("jx-v31-dragging")
    };
  });
  expect(probe).not.toBeNull();
  expect(probe.beforeCancel.width).toBeGreaterThan(0);
  expect(probe.afterCancel.width).toBeCloseTo(probe.beforeCancel.width, 1);
  expect(probe.storedAfterCancel).not.toBeNull();
  expect(Math.abs(probe.storedAfterCancel.left - probe.afterCancel.left)).toBeLessThanOrEqual(1);
  expect(Math.abs(probe.storedAfterCancel.top - probe.afterCancel.top)).toBeLessThanOrEqual(1);
  expect(Math.abs(probe.storedAfterCancel.width - probe.afterCancel.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(probe.storedAfterCancel.height - probe.afterCancel.height)).toBeLessThanOrEqual(1);
  expect(probe.activeAfterCancel).toBe(false);
  expect(probe.draggingAfterCancel).toBe(false);
  expect(probe.afterNewMove.width).toBeGreaterThan(probe.afterCancel.width + 5);
  expect(probe.activeAfterNewUp).toBe(false);
  expect(probe.draggingAfterNewUp).toBe(false);
  expect(probe.storedAfterNewUp.width).toBe(Math.round(probe.afterNewUp.width));
  expect(probe.storedAfterNewUp.height).toBe(Math.round(probe.afterNewUp.height));
});


async function installRed3Probe(page, variant) {
  page.on("console", message => {
    const value = message.text();
    if (value.includes("[PROBE]")) console.log(value);
  });

  page.on("response", response => {
    const url = response.url();
    if (!/local-chat-sw-register\.js|local-chat\.html/.test(url)) return;
    let fromServiceWorker = null;
    let frameURL = null;
    try { fromServiceWorker = response.fromServiceWorker(); } catch {}
    try { frameURL = response.request().frame().url(); } catch {}
    console.log("[PROBE]", JSON.stringify({
      variant,
      kind: "response",
      timestamp: Date.now(),
      url,
      status: response.status(),
      fromServiceWorker,
      frameURL
    }));
  });

  page.on("frameattached", frame => {
    console.log("[PROBE]", JSON.stringify({
      variant, kind: "frame-attached", timestamp: Date.now(), url: frame.url()
    }));
  });
  page.on("framenavigated", frame => {
    console.log("[PROBE]", JSON.stringify({
      variant, kind: "frame-navigated", timestamp: Date.now(), url: frame.url()
    }));
  });

  await page.addInitScript(() => {
    if (window !== window.top) {
      document.addEventListener("pointerdown", event => {
        console.log("[PROBE]", JSON.stringify({
          kind: "iframe-pointerdown",
          timestamp: performance.timeOrigin + performance.now(),
          isTrusted: event.isTrusted,
          href: location.href,
          readyState: document.readyState
        }));
      }, { capture: true, passive: true });
    }
  });

  await page.evaluate(({ variant }) => {
    const stamp = () => performance.timeOrigin + performance.now();
    const log = (kind, details = {}) => console.log("[PROBE]", JSON.stringify({
      variant, kind, timestamp: stamp(), ...details
    }));
    window.__chatIframeLoaded = false;
    window.__red3EarlyChatLoads = [];
    document.addEventListener("load", event => {
      const target = event.target;
      if (!(target instanceof HTMLIFrameElement) || !target.matches("iframe.v29-chat-frame")) return;
      const loadedAt = stamp();
      window.__chatIframeLoaded = true;
      window.__red3EarlyChatLoads.push(loadedAt);
      log("early-chat-load", {
        loadTimestamp: loadedAt,
        contentDocumentURL: target.contentDocument?.URL ?? null,
        contentDocumentReadyState: target.contentDocument?.readyState ?? null
      });
    }, { capture: true, passive: true });
    log("early-witness-installed", { iframePresent: Boolean(document.querySelector("#v29-panels iframe.v29-chat-frame")) });
  }, { variant });
}

async function logRed3ServiceWorkerState(page, variant, phase) {
  const parent = await page.evaluate(async () => ({
    controllerScriptURL: navigator.serviceWorker?.controller?.scriptURL ?? null,
    controllerState: navigator.serviceWorker?.controller?.state ?? null,
    registrations: navigator.serviceWorker
      ? (await navigator.serviceWorker.getRegistrations()).map(registration => ({
          scope: registration.scope,
          activeScriptURL: registration.active?.scriptURL ?? null,
          activeState: registration.active?.state ?? null
        }))
      : []
  })).catch(error => ({ error: String(error) }));

  const childFrame = page.frames().find(frame => frame.url().includes("local-chat.html"));
  const child = childFrame
    ? await childFrame.evaluate(async () => ({
        controllerScriptURL: navigator.serviceWorker?.controller?.scriptURL ?? null,
        controllerState: navigator.serviceWorker?.controller?.state ?? null,
        registrations: navigator.serviceWorker
          ? (await navigator.serviceWorker.getRegistrations()).map(registration => ({
              scope: registration.scope,
              activeScriptURL: registration.active?.scriptURL ?? null,
              activeState: registration.active?.state ?? null
            }))
          : []
      })).catch(error => ({ error: String(error) }))
    : { frameFound: false };

  console.log("[PROBE]", JSON.stringify({
    variant,
    kind: "service-worker-state",
    phase,
    timestamp: Date.now(),
    parent,
    iframe: child
  }));
}

async function logRed3ProbeState(page, variant, phase) {
  const state = await page.evaluate(({ variant, phase }) => {
    const chat = document.querySelector("#v29-panels .v29-chat-workspace");
    const pronote = document.querySelector("#v29-panels .v29-pronote-workspace");
    const frame = document.querySelector("#v29-panels iframe.v29-chat-frame");
    const rect = frame?.getBoundingClientRect();
    const active = document.activeElement;
    return {
      variant,
      phase,
      timestamp: performance.timeOrigin + performance.now(),
      chatActive: chat?.getAttribute("data-jx-active") ?? null,
      pronoteActive: pronote?.getAttribute("data-jx-active") ?? null,
      activeElementClassName: typeof active?.className === "string" ? active.className : null,
      chatIframeLoaded: window.__chatIframeLoaded ?? null,
      earlyChatLoads: window.__red3EarlyChatLoads ?? [],
      iframeReadyState: frame?.contentDocument?.readyState ?? null,
      iframeRect: rect ? {
        x: rect.x, y: rect.y, width: rect.width, height: rect.height,
        top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left
      } : null,
      iframeLoading: frame?.getAttribute("loading") ?? null
    };
  }, { variant, phase });
  console.log("[PROBE]", JSON.stringify({ kind: "state", ...state }));
  return state;
}

async function runInstrumentedRed3Probe(page, variant) {
  let releaseGate;
  let routeHits = 0;
  const pendingRoutes = [];
  const gate = new Promise(resolve => { releaseGate = resolve; });

  await page.route("**/local-chat-sw-register.js*", async route => {
    routeHits += 1;
    let frameURL = null;
    try { frameURL = route.request().frame().url(); } catch {}
    console.log("[PROBE]", JSON.stringify({
      variant,
      kind: "route-hit",
      timestamp: Date.now(),
      hit: routeHits,
      url: route.request().url(),
      frameURL
    }));
    const pending = (async () => {
      try {
        await gate;
        await route.continue();
        console.log("[PROBE]", JSON.stringify({
          variant, kind: "route-released", timestamp: Date.now(), hit: routeHits
        }));
      } catch (error) {
        console.log("[PROBE]", JSON.stringify({
          variant, kind: "route-release-error", timestamp: Date.now(), error: String(error)
        }));
      }
    })();
    pendingRoutes.push(pending);
    await pending;
  });

  try {
    await installRed3Probe(page, variant);
    await logRed3ServiceWorkerState(page, variant, "before-add");

    await add(page, "chat").click();
    await add(page, "pronote").click();

    // Deliberately install the second witness at the original RED-3 test's
    // post-add location, after both Chat and PRONOTE have been added.
    await page.evaluate(({ variant }) => {
      const stamp = () => performance.timeOrigin + performance.now();
      const log = (kind, details = {}) => console.log("[PROBE]", JSON.stringify({
        variant, kind, timestamp: stamp(), ...details
      }));
      const frame = document.querySelector("#v29-panels iframe.v29-chat-frame");
      const installedAt = stamp();
      const readyStateAtInstall = frame?.contentDocument?.readyState ?? null;
      log("late-witness-installed", {
        installedAt,
        framePresent: Boolean(frame),
        readyStateAtInstall,
        earlyLoadTimestamps: window.__red3EarlyChatLoads ?? []
      });
      if (frame) {
        frame.addEventListener("load", () => {
          log("late-chat-load", {
            loadTimestamp: stamp(),
            contentDocumentURL: frame.contentDocument?.URL ?? null,
            contentDocumentReadyState: frame.contentDocument?.readyState ?? null
          });
        }, { once: true, passive: true });
      }
    }, { variant });

    await logRed3ServiceWorkerState(page, variant, "after-add");
    await logRed3ProbeState(page, variant, "before-visibleControl-click");

    const chatFrame = page.frameLocator("iframe.v29-chat-frame");
    const visibleControl = chatFrame.getByRole("button", { name: /AXION M1 \/ CLOUD/i });
    await expect(visibleControl).toBeVisible({ timeout: 15000 });
    await visibleControl.click();

    await logRed3ProbeState(page, variant, "after-visibleControl-click");
    await logRed3ServiceWorkerState(page, variant, "after-visibleControl-click");

    await lock(page).click();
    const finalDisplay = await page.evaluate(({ variant }) => {
      const chat = document.querySelector("#v29-panels .v29-chat-workspace");
      const pronote = document.querySelector("#v29-panels .v29-pronote-workspace");
      const result = {
        variant,
        timestamp: performance.timeOrigin + performance.now(),
        chatDisplay: chat ? getComputedStyle(chat).display : null,
        pronoteDisplay: pronote ? getComputedStyle(pronote).display : null,
        chatActive: chat?.getAttribute("data-jx-active") ?? null,
        pronoteActive: pronote?.getAttribute("data-jx-active") ?? null
      };
      console.log("[PROBE]", JSON.stringify({ kind: "final-display", ...result }));
      return result;
    }, { variant });
    return finalDisplay;
  } finally {
    releaseGate();
    await Promise.all(pendingRoutes);
    await page.waitForFunction(() => window.__chatIframeLoaded === true, null, { timeout: 5000 }).catch(() => {});
    await logRed3ServiceWorkerState(page, variant, "after-gate-release");
    await page.unroute("**/local-chat-sw-register.js*").catch(() => {});
    console.log("[PROBE]", JSON.stringify({
      variant, kind: "route-summary", timestamp: Date.now(), routeHits
    }));
  }
}

test("PROBE-RED3: network-gated instrumented", async ({ page }) => {
  await runInstrumentedRed3Probe(page, "network-gated-instrumented");
});

test.describe("PROBE-RED3: network-gated + serviceWorkers block", () => {
  test.use({ serviceWorkers: "block" });

  test("network gate with Service Workers blocked", async ({ page }) => {
    await runInstrumentedRed3Probe(page, "network-gated-service-workers-blocked");
  });
});
