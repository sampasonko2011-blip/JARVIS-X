import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  // These tests target panel focus/geometry, not the animated cinema intro.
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

test("closing the remembered panel before LOCK IN leaves remaining panels visible", async ({ page }) => {
  await add(page, "chat").click();
  await add(page, "pronote").click();
  const chat = panel(page, "chat");
  await page.frameLocator("iframe.v29-chat-frame").locator("body").click({ position: { x: 24, y: 24 } });
  await chat.locator('header button[aria-label="Close NEURAL CHAT"]').click();
  await lock(page).click();
  await expect(page.locator("#jx-lock-status")).toContainText("NO FOCUSED PANEL");
  await expect(panel(page, "pronote")).toHaveCSS("display", "flex");
});

test("a stale historical marker alone never selects a panel", async ({ page }) => {
  await add(page, "chat").click();
  await add(page, "pronote").click();
  // Reload the persisted panel set so the controller's private in-memory
  // lastInteractedPanel is genuinely empty before injecting historical DOM markers.
  await page.reload();
  await page.waitForFunction(() => window.JXObservatoryV32?.version === 32, null, { timeout: 10000 });
  await page.evaluate(() => document.querySelector("#skip-boot")?.click());
  await expect(page.locator("#jx-cinema-boot")).toBeHidden({ timeout: 5000 });
  await expect(panel(page, "chat")).toBeVisible();
  await expect(panel(page, "pronote")).toBeVisible();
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

test("a persisted portrait panel remains above the dock after rotating to landscape", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await add(page, "chat").click();
  await page.evaluate(() => localStorage.setItem("jarvis_x_v31_panel_geometry", JSON.stringify({
    chat: { left: 24, top: 950, width: 360, height: 200 }
  })));
  await page.reload();
  await page.waitForFunction(() => window.JXObservatoryV32?.version === 32, null, { timeout: 10000 });
  await page.evaluate(() => document.querySelector("#skip-boot")?.click());
  await expect(page.locator("#jx-cinema-boot")).toBeHidden({ timeout: 5000 });
  await expect(panel(page, "chat")).toBeVisible();
  await page.setViewportSize({ width: 1180, height: 820 });
  const handle = panel(page, "chat").locator(".jx-v31-resize");
  await expect.poll(async () => {
    const h = await handle.boundingBox();
    const d = await page.locator(".dock").boundingBox();
    return h && d ? h.y + h.height <= d.y - 8 : false;
  }, { timeout: 3000 }).toBe(true);
});



test("@probe: panel flow, dock stability and Chat iframe identity", async ({ page }) => {
  const probe = await page.evaluate(() => {
    window.__jxProbe = { iframeLoads: [], dockSamples: [] };
    document.addEventListener("load", event => {
      if (event.target instanceof HTMLIFrameElement) {
        window.__jxProbe.iframeLoads.push({
          src: event.target.getAttribute("src"),
          className: event.target.className,
          at: Math.round(performance.now())
        });
      }
    }, true);
    return true;
  });
  expect(probe).toBe(true);

  const sample = async label => page.evaluate(async label => {
    const panel = document.querySelector("#v29-panels .v29-chat-workspace");
    const handle = panel?.querySelector(".jx-v31-resize");
    const dock = document.querySelector(".dock");
    const p = panel?.getBoundingClientRect();
    const h = handle?.getBoundingClientRect();
    const d = dock?.getBoundingClientRect();
    const result = {
      label,
      scrollY,
      position: panel ? getComputedStyle(panel).position : null,
      inlineStyle: panel?.getAttribute("style") || null,
      panel: p?.toJSON() || null,
      handle: h?.toJSON() || null,
      dockTop: d?.top ?? null,
      dockRect: d?.toJSON() || null,
      iframeConnected: Boolean(panel?.querySelector("iframe.v29-chat-frame")?.isConnected),
      iframeMarker: panel?.querySelector("iframe.v29-chat-frame")?.contentWindow?.__jxProbeMarker ?? null
    };
    await new Promise(resolve => {
      const start = performance.now();
      const tick = now => {
        const r = document.querySelector(".dock")?.getBoundingClientRect();
        if (r) window.__jxProbe.dockSamples.push({
          label, at: Math.round(now - start),
          x: r.x, y: r.y, width: r.width, height: r.height
        });
        if (now - start < 1200) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    return result;
  }, label);

  await add(page, "chat").click();
  const frame = page.locator("#v29-panels iframe.v29-chat-frame");
  await expect(frame).toBeAttached();
  await page.waitForFunction(() => {
    const f = document.querySelector("#v29-panels iframe.v29-chat-frame");
    return Boolean(f?.contentDocument && f.contentDocument.readyState === "complete");
  }, null, { timeout: 5000 });

  await frame.evaluate(el => { el.contentWindow.__jxProbeMarker = 1; });
  const firstIdentity = await frame.evaluate(el => ({ connected: el.isConnected, src: el.getAttribute("src") }));
  await add(page, "chat").click();
  const afterRepeat = await frame.evaluate(el => ({
    connected: el.isConnected,
    src: el.getAttribute("src"),
    marker: el.contentWindow.__jxProbeMarker ?? null
  }));
  const afterAdd = await sample("after-add-and-repeat");

  await lock(page).click();
  const afterLock = await sample("after-lock-in");

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const afterScroll = await sample("after-scroll");

  const summary = await page.evaluate(() => {
    const samples = window.__jxProbe.dockSamples;
    const axes = ["x", "y", "width", "height"];
    const ranges = Object.fromEntries(axes.map(axis => {
      const values = samples.map(item => item[axis]);
      return [axis, values.length ? Math.max(...values) - Math.min(...values) : null];
    }));
    return { iframeLoads: window.__jxProbe.iframeLoads, dockSampleCount: samples.length, dockRanges: ranges };
  });

  console.log("[AXION_STEP0_PROBE]", JSON.stringify({
    firstIdentity, afterRepeat, afterAdd, afterLock, afterScroll, summary
  }));
});
