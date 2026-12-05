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
