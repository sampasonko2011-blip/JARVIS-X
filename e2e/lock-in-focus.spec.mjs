import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const skipBoot = page.locator("#skip-boot");
  if (await skipBoot.isVisible().catch(() => false)) await skipBoot.click({ timeout: 1500 });
});

const panel = (page, type) => page.locator(`#v29-panels .v29-${type}-workspace`);
const add = (page, type) => page.locator(`.dock [data-v29-add="${type}"]`);
const lock = page => page.locator("#jx-lock-in");

test("a real click inside Chat wins over a stale PRONOTE focus marker", async ({ page }) => {
  await add(page, "chat").click();
  await add(page, "pronote").click();
  const chat = panel(page, "chat");
  const pronote = panel(page, "pronote");
  await pronote.evaluate(el => { el.dataset.jxFocused = "true"; });
  await page.frameLocator("iframe.v29-chat-frame").locator("body").click({ position: { x: 24, y: 24 } });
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
    expect(handleBox.y + handleBox.height).toBeLessThanOrEqual(dockBox.y);
    await expect(panel(page, "pronote")).toHaveCSS("display", "none");
  });
}
