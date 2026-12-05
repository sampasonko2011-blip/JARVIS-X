import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page, browserName }) => {
  if (process.env.WK_REDUCED === "1") await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(({ noBackdrop, noAnim, noCanvas }) => {
    const install = () => {
      if (document.getElementById("__webkit_matrix_override")) return;
      const style = document.createElement("style");
      style.id = "__webkit_matrix_override";
      style.textContent = [
        noBackdrop ? "*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}" : "",
        noAnim ? "*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}" : "",
        noCanvas ? "canvas{visibility:hidden!important}" : ""
      ].join("\\n");
      (document.head || document.documentElement).appendChild(style);
    };
    new MutationObserver(install).observe(document, { childList: true, subtree: true });
    install();
  }, {
    noBackdrop: process.env.WK_NO_BACKDROP === "1",
    noAnim: process.env.WK_NO_ANIM === "1",
    noCanvas: process.env.WK_NO_CANVAS === "1"
  });
  await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  // Keep the panel suite independent from WebKit's parent-document actionability stall.
  await page.waitForFunction(() => window.JXObservatoryV32?.version === 32, null, { timeout: 10000 });
  await page.evaluate(() => document.querySelector("#skip-boot")?.click());
  await expect(page.locator("#jx-cinema-boot")).toBeHidden({ timeout: 5000 });
});

test("@probe: WebKit parent actionability with reduced motion", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "WebKit-only parent-document actionability diagnostic");
  const report = { browserName, cases: [] };
  for (const reducedMotion of ["reduce", "no-preference"]) {
    await page.emulateMedia({ reducedMotion });
    const sample = await page.evaluate(async () => {
      const started = performance.now();
      let ticks = 0;
      const cadence = await Promise.race([
        new Promise(resolve => {
          const step = () => {
            ticks += 1;
            if (ticks >= 4) resolve({ raf: "running", ticks, elapsedMs: Math.round(performance.now() - started) });
            else requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }),
        new Promise(resolve => setTimeout(() => resolve({ raf: "timeout", ticks, elapsedMs: Math.round(performance.now() - started) }), 1200))
      ]);
      return {
        ...cadence,
        animationCount: document.getAnimations().length,
        runningAnimations: document.getAnimations().filter(animation => animation.playState === "running").length,
        bootDisplay: getComputedStyle(document.querySelector("#jx-cinema-boot")).display,
        skipVisible: (() => {
          const el = document.querySelector("#skip-boot");
          return Boolean(el && getComputedStyle(el).display !== "none" && el.getBoundingClientRect().width);
        })()
      };
    });
    const action = { reducedMotion, sample, click: "not-attempted" };
    try {
      await add(page, "chat").click({ timeout: 3000 });
      action.click = "success";
    } catch (error) {
      action.click = "failure";
      action.error = error?.message ?? String(error);
    }
    action.postClick = await page.evaluate(() => ({
      animationCount: document.getAnimations().length,
      bootDisplay: getComputedStyle(document.querySelector("#jx-cinema-boot")).display,
      dockButton: (() => {
        const el = document.querySelector('.dock [data-v29-add="chat"]');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return { rect: r.toJSON(), hit: hit?.className || hit?.tagName || null };
      })()
    }));
    report.cases.push(action);
    if (reducedMotion === "reduce") {
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => window.JXObservatoryV32?.version === 32, null, { timeout: 10000 });
      await page.evaluate(() => document.querySelector("#skip-boot")?.click());
      await expect(page.locator("#jx-cinema-boot")).toBeHidden({ timeout: 5000 });
    }
  }
  console.log("[AXION_WEBKIT_PARENT_ACTIONABILITY]", JSON.stringify(report));
});

async function interactInsideChat(page, timings) {
  const chat = page.frameLocator("iframe.v29-chat-frame");
  const target = chat.getByRole("button", { name: /AXION M1 \/ CLOUD/ });
  const visibleStarted = Date.now();
  await expect(target).toBeVisible({ timeout: 15000 });
  timings.iframeVisibleWaitMs = Date.now() - visibleStarted;
  const clickStarted = Date.now();
  await target.click();
  timings.iframeClickMs = Date.now() - clickStarted;
}

const panel = (page, type) => page.locator(`#v29-panels .v29-${type}-workspace`);
const add = (page, type) => page.locator(`.dock [data-v29-add="${type}"]`);
const lock = page => page.locator("#jx-lock-in");

test("a real click inside Chat wins over a stale PRONOTE focus marker", async ({ page }, testInfo) => {
  const started = Date.now();
  const timings = { addChatMs: null, addPronoteMs: null, iframeVisibleWaitMs: null, iframeClickMs: null, lockClickMs: null };
  try {
    let step = Date.now();
    await add(page, "chat").click();
    timings.addChatMs = Date.now() - step;
    step = Date.now();
    await add(page, "pronote").click();
    timings.addPronoteMs = Date.now() - step;
    const chat = panel(page, "chat");
    const pronote = panel(page, "pronote");
    await pronote.evaluate(el => { el.dataset.jxFocused = "true"; });
    await interactInsideChat(page, timings);
    step = Date.now();
    await lock(page).click();
    timings.lockClickMs = Date.now() - step;
    await expect(chat).toHaveCSS("display", "flex");
    await expect(pronote).toHaveCSS("display", "none");
    const computed = await page.evaluate(() => ({
      chat: getComputedStyle(document.querySelector("#v29-panels .v29-chat-workspace")).display,
      pronote: getComputedStyle(document.querySelector("#v29-panels .v29-pronote-workspace")).display
    }));
    expect(computed).toEqual({ chat: "flex", pronote: "none" });
  } finally {
    timings.totalMs = Date.now() - started;
    await testInfo.attach("cold-start-timings.json", {
      body: JSON.stringify(timings, null, 2),
      contentType: "application/json"
    });
    console.log("[AXION_CHAT_COLD_START_TIMINGS]", JSON.stringify(timings));
  }
});test("the last explicitly selected dock panel is used when LOCK IN is clicked immediately", async ({ page }) => {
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



test("@probe: Chromium programmatic LOCK IN click does not auto-scroll", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Chromium-only control for Playwright actionability scrolling");
  await page.setViewportSize({ width: 1180, height: 820 });
  await add(page, "chat").click();
  await page.evaluate(() => window.scrollTo(0, 627));
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(627);
  await page.evaluate(() => {
    window.__jxProgrammaticLock = [];
    document.querySelector("#jx-lock-in")?.addEventListener("click", event => {
      window.__jxProgrammaticLock.push({ trusted: event.isTrusted, scrollY });
    }, true);
  });
  await lock(page).evaluate(el => el.click(), undefined, { timeout: 5000 });
  const result = await page.evaluate(() => ({
    event: window.__jxProgrammaticLock?.[0] ?? null,
    scrollY
  }));
  console.log("[AXION_PROGRAMMATIC_LOCK_CONTROL]", JSON.stringify(result));
  expect(result.event?.trusted).toBe(false);
  expect(result.event?.scrollY).toBe(627);
  expect(result.scrollY).toBe(627);
});

test("@probe: WebKit immediate real iframe click after add", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "WebKit-only immediate iframe click diagnostic");
  const report = { action: "immediate-iframe-click", result: "not-started" };
  try {
    await add(page, "chat").click();
    const target = page.frameLocator("iframe.v29-chat-frame")
      .getByRole("button", { name: /AXION M1 \/ CLOUD/ });    await target.click({ timeout: 5000 });
    report.result = "success";
  } catch (error) {
    report.result = "failure";
    report.error = error?.message ?? String(error);
  } finally {
    console.log("[AXION_WEBKIT_IMMEDIATE_CLICK]", JSON.stringify(report));
  }
});

test("@probe: landscape panel flow, iframe identity and dock stability", async ({ page, browserName }) => {
  const report = { actions: [], phases: [], iframeLoads: [], errors: [] };
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.evaluate(() => {
    window.__jxProbe = { actions: [], phases: [], iframeLoads: [], lockClicks: [] };
    const lockButton = document.querySelector("#jx-lock-in");
    lockButton?.addEventListener("click", event => {
      const ancestors = [];
      let node = lockButton;
      while (node && ancestors.length < 6) {
        const style = getComputedStyle(node);
        const rect = node.getBoundingClientRect();
        ancestors.push({ tag: node.tagName, id: node.id || null,
          className: typeof node.className === "string" ? node.className : null,
          position: style.position, overflow: style.overflow, overflowY: style.overflowY,
          top: rect.top, bottom: rect.bottom });
        node = node.parentElement;
      }
      window.__jxProbe.lockClicks.push({ trusted: event.isTrusted, scrollY,
        scrollTop: document.scrollingElement?.scrollTop ?? null,
        scrollHeight: document.scrollingElement?.scrollHeight ?? null,
        clientHeight: document.scrollingElement?.clientHeight ?? null,
        lockPosition: getComputedStyle(lockButton).position, ancestors });
    }, true);
    document.addEventListener("load", event => {
      if (event.target instanceof HTMLIFrameElement) {
        window.__jxProbe.iframeLoads.push({
          src: event.target.getAttribute("src"),
          loading: event.target.loading,
          at: Math.round(performance.now()),
          connected: event.target.isConnected
        });
      }
    }, true);
  });

  const recordAction = async (name, action) => {
    const started = Date.now();
    await page.evaluate(name => window.__jxProbe.actions.push({ name, phase: "start", at: performance.now() }), name);
    await action();
    await page.evaluate(({ name, elapsed }) => window.__jxProbe.actions.push({ name, phase: "end", elapsed, at: performance.now() }), { name, elapsed: Date.now() - started });
  };

  const sample = async label => page.evaluate(async label => {
    const panel = document.querySelector("#v29-panels .v29-chat-workspace");
    const handle = panel?.querySelector(".jx-v31-resize");
    const dock = document.querySelector(".dock");
    const frame = panel?.querySelector("iframe.v29-chat-frame");
    const p = panel?.getBoundingClientRect();
    const h = handle?.getBoundingClientRect();
    const d = dock?.getBoundingClientRect();
    const button = document.querySelector('.dock [data-v29-add="chat"]');
    const b = button?.getBoundingClientRect();
    const boot = document.querySelector("#jx-cinema-boot");
    const hit = b ? document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) : null;
    const result = {
      label,
      viewport: { width: innerWidth, height: innerHeight },
      scrollY,
      position: panel ? getComputedStyle(panel).position : null,
      panelClass: panel?.className ?? null,
      inlineStyle: panel?.getAttribute("style") || null,
      panel: p?.toJSON() || null,
      handle: h?.toJSON() || null,
      dockTop: d?.top ?? null,
      dockRect: d?.toJSON() || null,
      dockScrollWidth: dock?.scrollWidth ?? null,
      dockClientWidth: dock?.clientWidth ?? null,
      dockVerticalOverflow: dock ? dock.offsetHeight - dock.clientHeight : null,
      fontsStatus: document.fonts?.status ?? null,
      iframe: frame ? {
        connected: frame.isConnected,
        loading: frame.loading,
        src: frame.getAttribute("src"),
        top: frame.getBoundingClientRect().top,
        bottom: frame.getBoundingClientRect().bottom,
        nodeMarker: frame.__probeId ?? null,
        windowMarker: frame.contentWindow?.__jxProbeMarker ?? null,
        url: (() => { try { return frame.contentDocument?.URL ?? null; } catch { return "cross-origin"; } })()
      } : null,
      dockButton: b?.toJSON() || null,
      dockButtonHit: hit ? { tag: hit.tagName, className: hit.className } : null,
      boot: boot ? {
        display: getComputedStyle(boot).display,
        pointerEvents: getComputedStyle(boot).pointerEvents,
        opacity: getComputedStyle(boot).opacity
      } : null
    };
    const samples = [];
    await new Promise(resolve => {
      const started = performance.now();
      const tick = now => {
        const rect = document.querySelector(".dock")?.getBoundingClientRect();
        if (rect) samples.push({ at: Math.round(now - started), x: rect.x, y: rect.y, width: rect.width, height: rect.height });
        if (now - started < 500) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    const axes = ["x", "y", "width", "height"];
    const ranges = Object.fromEntries(axes.map(axis => {
      const values = samples.map(item => item[axis]);
      return [axis, values.length ? Math.max(...values) - Math.min(...values) : null];
    }));
    result.dockStability = { sampleCount: samples.length, ranges };
    window.__jxProbe.phases.push(result);
    return result;
  }, label);

  try {
    await recordAction("add-chat-first", () => browserName === "webkit" ? add(page, "chat").dispatchEvent("click") : add(page, "chat").click());
    await page.locator("#v29-panels iframe.v29-chat-frame").evaluate(frame => {
      window.__jxFirstFrame = frame;
      frame.__probeId = "same-dom-node";
    });
    await recordAction("add-pronote", () => browserName === "webkit" ? add(page, "pronote").dispatchEvent("click") : add(page, "pronote").click());
    await recordAction("reselect-chat", () => browserName === "webkit" ? add(page, "chat").dispatchEvent("click") : add(page, "chat").click());

    const frame = page.locator("#v29-panels iframe.v29-chat-frame");
    await expect(frame).toBeAttached();
    await page.waitForTimeout(1500);
    await frame.evaluate(el => {
      if (el.contentDocument?.URL?.includes("local-chat.html")) el.contentWindow.__jxProbeMarker = "loaded-window";
    });

    // Separate trusted WebKit click diagnostics from the page's actions array:
    // Object.assign(report, finalState) below intentionally replaces report.actions.
    if (browserName === "webkit") {
      const target = page.frameLocator("iframe.v29-chat-frame")
        .getByRole("button", { name: /AXION M1 \/ CLOUD/ });
      let pre = null;
      let parentHit = null;
      try {
        pre = await target.evaluate(el => Promise.race([
          new Promise(resolve => {
            const a = el.getBoundingClientRect();
            requestAnimationFrame(() => requestAnimationFrame(() => {
              const b = el.getBoundingClientRect();
              const hit = el.ownerDocument.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
              resolve({
                moved: a.x !== b.x || a.y !== b.y || a.width !== b.width || a.height !== b.height,
                anims: el.ownerDocument.getAnimations().length,
                hit: hit === el || el.contains(hit),
                rectBefore: { x: a.x, y: a.y, width: a.width, height: a.height },
                rectAfter: { x: b.x, y: b.y, width: b.width, height: b.height }
              });
            }));
          }),
          new Promise(resolve => setTimeout(() => resolve({ rafTimeout: true }), 3000))
        ]), undefined, { timeout: 5000 });
        const box = await target.boundingBox();
        if (box) {
          parentHit = await page.evaluate(({ x, y }) => {
            const hit = document.elementFromPoint(x, y);
            return hit ? {
              tag: hit.tagName,
              id: hit.id || null,
              className: typeof hit.className === "string" ? hit.className : null
            } : "outside-parent-viewport";
          }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
        } else {
          parentHit = "no-frame-target-bounding-box";
        }
      } catch (error) {
        pre = { measurementError: error?.message ?? String(error) };
      }
      try {
        await target.click({ timeout: 5000 });
        report.webkitRealClick = { pre, parentHit, result: "success" };
      } catch (error) {
        report.webkitRealClick = {
          pre,
          parentHit,
          result: "failure",
          error: error?.message ?? String(error)        };
      }
    }

    await sample("after-chat-pronote-chat");
    await recordAction("lock-in", () => browserName === "webkit" ? lock(page).dispatchEvent("click") : lock(page).click());
    await sample("after-lock-in");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await sample("after-scroll");
  } catch (error) {
    report.errors.push(String(error));
    throw error;
  } finally {
    try {
      const finalState = await page.evaluate(() => {
        const current = document.querySelector("#v29-panels iframe.v29-chat-frame");
        return {
          actions: window.__jxProbe?.actions ?? [],
          phases: window.__jxProbe?.phases ?? [],
          iframeLoads: window.__jxProbe?.iframeLoads ?? [],
          lockClicks: window.__jxProbe?.lockClicks ?? [],
          iframeIdentitySame: Boolean(current && current === window.__jxFirstFrame),
          currentNodeMarker: current?.__probeId ?? null,
          currentWindowMarker: current?.contentWindow?.__jxProbeMarker ?? null
        };
      });
      Object.assign(report, finalState);
    } catch (error) {
      report.errors.push("Could not collect final page state: " + String(error));
    }
    console.log("[AXION_STEP0_PROBE]", JSON.stringify(report));
  }
});


test("@probe: WebKit parent and Chat iframe rAF cadence after add", async ({ page, browserName }, testInfo) => {
  test.skip(browserName !== "webkit", "WebKit-only rendering cadence diagnostic");
  const probeReport = { browserName, samples: [], actions: [], errors: [] };

  const withNodeTimeout = async (promise, phase, context, timeoutMs = 3000) => {
    let timer;
    try {
      return await Promise.race([
        promise,
        new Promise(resolve => {
          timer = setTimeout(() => resolve({ phase, context, timedOutAtNode: true, timeoutMs }), timeoutMs);
        })
      ]);
    } finally {
      clearTimeout(timer);
    }
  };

  const measureRaf = (frameOrPage, phase, context) => {
    if (!frameOrPage) return Promise.resolve({ phase, context, unavailable: true });
    const measurement = frameOrPage.evaluate(async phaseLabel => {
      const started = performance.now();
      let ticks = 0;
      let finished = false;
      const result = await new Promise(resolve => {
        const timer = setTimeout(() => {
          finished = true;
          resolve({ timedOutInPage: true });
        }, 600);
        const step = () => {
          if (finished) return;
          ticks += 1;
          if (ticks >= 5) {
            finished = true;
            clearTimeout(timer);
            resolve({ timedOutInPage: false });
          } else {
            requestAnimationFrame(step);
          }
        };
        requestAnimationFrame(step);
      });
      return {
        phase: phaseLabel,
        context: "browser",
        ticks,
        elapsedMs: Math.round(performance.now() - started),
        timedOutInPage: result.timedOutInPage,
        visibilityState: document.visibilityState,
        hasFocus: document.hasFocus()
      };
    }, phase);
    return withNodeTimeout(measurement, phase, context, 3000).catch(error => ({
      phase, context, evaluationError: error?.message ?? String(error)
    }));
  };

  const target = page.frameLocator("iframe.v29-chat-frame")
    .getByRole("button", { name: /AXION M1 \/ CLOUD/ });

  const capturePhase = async (phase, chatFrame) => {
    const [parentCadence, iframeCadence] = await Promise.all([
      measureRaf(page, phase, "parent"),
      measureRaf(chatFrame, phase, "chat-iframe")
    ]);
    let targetBox = null;
    let dockTop = null;
    let parentHit = null;
    try { targetBox = await target.boundingBox(); } catch (error) {
      probeReport.errors.push(phase + " target boundingBox: " + (error?.message ?? String(error)));
    }
    try {
      dockTop = await page.locator(".dock").evaluate(el => el.getBoundingClientRect().top);
    } catch (error) {
      probeReport.errors.push(phase + " dockTop: " + (error?.message ?? String(error)));
    }
    if (targetBox) {
      try {
        parentHit = await page.evaluate(({ x, y }) => {
          const hit = document.elementFromPoint(x, y);
          return hit ? { tag: hit.tagName, id: hit.id || null,
            className: typeof hit.className === "string" ? hit.className : null } : null;
        }, { x: targetBox.x + targetBox.width / 2, y: targetBox.y + targetBox.height / 2 });
      } catch (error) {
        parentHit = { error: error?.message ?? String(error) };
      }
    }
    probeReport.samples.push({
      phase, parentCadence, iframeCadence, targetBox, dockTop, parentHit,
      targetBottom: targetBox ? targetBox.y + targetBox.height : null,
      belowDock: targetBox && dockTop !== null ? targetBox.y + targetBox.height > dockTop : null
    });
  };

  try {
    await add(page, "chat").click();
    const frameHandle = await page.locator("iframe.v29-chat-frame")
      .elementHandle({ timeout: 3000 }).catch(() => null);
    const chatFrame = frameHandle ? await frameHandle.contentFrame() : null;
    await capturePhase("0ms-after-add", chatFrame);
    await new Promise(resolve => setTimeout(resolve, 1500));
    await capturePhase("1500ms-after-add", chatFrame);

    const recordAction = async (name, action, timeoutMs = 3000) => {
      try {
        const result = await withNodeTimeout(action(), name, "action", timeoutMs);
        probeReport.actions.push({ name, result: result?.timedOutAtNode ? "node-timeout" : "completed", detail: result });
      } catch (error) {
        probeReport.actions.push({ name, result: "failed", error: error?.message ?? String(error) });
      }
    };

    await recordAction("scrollIntoViewIfNeeded", () => target.scrollIntoViewIfNeeded({ timeout: 3000 }), 3500);
    await recordAction("parent-panel-scrollIntoView", () => panel(page, "chat").evaluate(el => {
      el.scrollIntoView({ block: "center", behavior: "instant" });
      return el.getBoundingClientRect().toJSON();
    }));
    await recordAction("iframe-target-scrollIntoView", () => target.evaluate(el => {
      el.scrollIntoView({ block: "center", behavior: "instant" });
      return el.getBoundingClientRect().toJSON();
    }));
    await recordAction("trusted-click-after-scroll-steps", () => target.click({ timeout: 3000 }), 3500);
  } catch (error) {
    probeReport.errors.push("probe execution: " + (error?.message ?? String(error)));
  } finally {
    await testInfo.attach("webkit-raf-probe.json", {
      body: JSON.stringify(probeReport, null, 2),
      contentType: "application/json"
    });
    console.log("[AXION_WEBKIT_RAF_PROBE]", JSON.stringify(probeReport));
  }
});

test("AXION modal A/B/C parent LOCK IN actionability probe", async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== "webkit-lock-in" ||
    process.env.WK_DPR !== "1" ||
    process.env.WK_REDUCED === "1",
    "Run only in the workers1 and dpr1 WebKit matrix jobs"
  );
  test.setTimeout(60_000);

  const report = {
    project: testInfo.project.name,
    wkDpr: process.env.WK_DPR ?? null,
    wkReduced: process.env.WK_REDUCED ?? null,
    cases: []
  };
  const frameForChat = () => page.frameLocator("iframe.v29-chat-frame");

  const readModalState = async frame => frame.locator("#jx42-engine-modal").evaluate(backdrop => ({
    hidden: backdrop.hidden,
    ariaHidden: backdrop.getAttribute("aria-hidden"),
    bodyModalOpen: document.body.classList.contains("jx42-modal-open"),
    dialogRole: backdrop.querySelector('[role="dialog"]')?.getAttribute("aria-label") ?? null
  }));

  const resetPage = async () => {
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: "domcontentloaded", timeout: 10_000 });
    await page.waitForFunction(() => window.JXObservatoryV32?.version === 32, null, { timeout: 15_000 });
    await page.evaluate(() => document.querySelector("#skip-boot")?.click());
    await expect(page.locator("#jx-cinema-boot")).toBeHidden({ timeout: 10_000 });
  };

  const beginCase = async name => {
    const entry = { name, setup: "pending", interaction: "not-attempted", modalMatchesExpected: false };
    report.cases.push(entry);
    try {
      await add(page, "chat").click({ timeout: 15_000 });
      await add(page, "pronote").click({ timeout: 15_000 });
      const frame = frameForChat();
      const axion = frame.getByRole("button", { name: /AXION M1 \/ CLOUD/ });
      await expect(axion).toBeVisible({ timeout: 15_000 });
      entry.setup = "success";
      return { entry, frame, axion };
    } catch (error) {
      entry.setup = "failure";
      entry.setupError = error?.message ?? String(error);
      return { entry, frame: null, axion: null };
    }
  };

  const measureLock = async (entry, frame) => {
    const lockButton = lock(page);
    const sample = {
      before: null,
      afterScroll: null,
      scrollIntoViewMs: null,
      scrollIntoViewError: null,
      clickMs: null,
      clickResult: "not-attempted",
      clickError: null,
      lockPressed: null,
      lockStatus: null,
      modalAfterLock: null
    };
    entry.lock = sample;

    try {
      sample.before = await lockButton.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const hit = document.elementFromPoint(x, y);
        return {
          rect: rect.toJSON(),
          scrollY,
          viewport: { width: innerWidth, height: innerHeight },
          computedDisplay: getComputedStyle(el).display,
          elementFromPoint: hit ? {
            tag: hit.tagName,
            id: hit.id || null,
            className: typeof hit.className === "string" ? hit.className : null,
            isLockOrChild: hit === el || el.contains(hit)
          } : null,
          animations: document.getAnimations().map(animation => ({
            playState: animation.playState,
            currentTime: animation.currentTime
          }))
        };
      });

      let started = Date.now();
      try {
        await lockButton.scrollIntoViewIfNeeded({ timeout: 5_000 });
        sample.scrollIntoViewMs = Date.now() - started;
      } catch (error) {
        sample.scrollIntoViewMs = Date.now() - started;
        sample.scrollIntoViewError = error?.message ?? String(error);
      }

      sample.afterScroll = await lockButton.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const hit = document.elementFromPoint(x, y);
        return {
          rect: rect.toJSON(),
          scrollY,
          viewport: { width: innerWidth, height: innerHeight },
          elementFromPoint: hit ? {
            tag: hit.tagName,
            id: hit.id || null,
            className: typeof hit.className === "string" ? hit.className : null,
            isLockOrChild: hit === el || el.contains(hit)
          } : null
        };
      });

      started = Date.now();
      try {
        await lockButton.click({ timeout: 15_000 });
        sample.clickMs = Date.now() - started;
        sample.clickResult = "success";
        sample.lockPressed = await lockButton.getAttribute("aria-pressed");
        sample.lockStatus = await page.locator("#jx-lock-status").textContent();
      } catch (error) {
        sample.clickMs = Date.now() - started;
        sample.clickResult = "failure";
        sample.clickError = error?.message ?? String(error);
      }

      try {
        sample.modalAfterLock = await readModalState(frame);
      } catch (error) {
        sample.modalAfterLockError = error?.message ?? String(error);
      }
    } catch (error) {
      sample.measurementError = error?.message ?? String(error);
    }

    console.log("[AXION_MODAL_ABC_PROBE]", JSON.stringify(entry));
  };

  try {
    // A: trusted interaction inside Chat, with the custom modal remaining closed.
    const a = await beginCase("A-chat-body-no-modal");
    if (a.frame) {
      try {
        await a.frame.locator("body").click({ position: { x: 24, y: 24 }, timeout: 5_000 });
        a.entry.interaction = "success";
      } catch (error) {
        a.entry.interaction = "failure";
        a.entry.interactionError = error?.message ?? String(error);
      }
      try {
        a.entry.modalBeforeLock = await readModalState(a.frame);
        a.entry.modalMatchesExpected =
          a.entry.modalBeforeLock.hidden === true &&
          a.entry.modalBeforeLock.ariaHidden === "true" &&
          a.entry.modalBeforeLock.bodyModalOpen === false;
      } catch (error) {
        a.entry.modalReadError = error?.message ?? String(error);
      }
      await measureLock(a.entry, a.frame);
    }

    // B: open the custom modal, close it through the real Escape handler, then LOCK IN.
    await resetPage();
    const b = await beginCase("B-modal-open-then-escape-closed");
    if (b.frame) {
      try {
        await b.axion.click({ timeout: 15_000 });
        b.entry.interaction = "success";
      } catch (error) {
        b.entry.interaction = "failure";
        b.entry.interactionError = error?.message ?? String(error);
      }
      try {
        b.entry.modalBeforeEscape = await readModalState(b.frame);
        b.entry.modalOpened =
          b.entry.modalBeforeEscape.hidden === false &&
          b.entry.modalBeforeEscape.ariaHidden === "false" &&
          b.entry.modalBeforeEscape.bodyModalOpen === true;
      } catch (error) {
        b.entry.modalReadError = error?.message ?? String(error);
      }
      try {
        await page.keyboard.press("Escape");
        const backdrop = b.frame.locator("#jx42-engine-modal");
        await expect(backdrop).toBeHidden({ timeout: 5_000 });
        b.entry.modalAfterEscape = await readModalState(b.frame);
        b.entry.modalClosed =
          b.entry.modalAfterEscape.hidden === true &&
          b.entry.modalAfterEscape.ariaHidden === "true" &&
          b.entry.modalAfterEscape.bodyModalOpen === false;
      } catch (error) {
        b.entry.escapeError = error?.message ?? String(error);
      }
      b.entry.modalMatchesExpected = b.entry.modalOpened === true && b.entry.modalClosed === true;
      await measureLock(b.entry, b.frame);
    }

    // C: open the custom modal and deliberately leave it open during LOCK IN.
    await resetPage();
    const c = await beginCase("C-modal-left-open");
    if (c.frame) {
      try {
        await c.axion.click({ timeout: 15_000 });
        c.entry.interaction = "success";
      } catch (error) {
        c.entry.interaction = "failure";
        c.entry.interactionError = error?.message ?? String(error);
      }
      try {
        c.entry.modalBeforeLock = await readModalState(c.frame);
        c.entry.modalMatchesExpected =
          c.entry.modalBeforeLock.hidden === false &&
          c.entry.modalBeforeLock.ariaHidden === "false" &&
          c.entry.modalBeforeLock.bodyModalOpen === true;
      } catch (error) {
        c.entry.modalReadError = error?.message ?? String(error);
      }
      await measureLock(c.entry, c.frame);
    }
  } catch (error) {
    report.fatalError = error?.message ?? String(error);
  } finally {
    await testInfo.attach("modal-abc-actionability.json", {
      body: JSON.stringify(report, null, 2),
      contentType: "application/json"
    });
    console.log("[AXION_MODAL_ABC_REPORT]", JSON.stringify(report));
  }

  const failures = report.cases.filter(entry =>
    entry.setup !== "success" ||
    entry.interaction !== "success" ||
    entry.modalMatchesExpected !== true ||
    entry.lock?.clickResult !== "success" ||
    entry.lock?.lockPressed !== "true" ||
    !String(entry.lock?.lockStatus ?? "").includes("chat")
  );
  expect(failures, JSON.stringify(report, null, 2)).toEqual([]);
});
