import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const skipBoot = page.locator("#skip-boot"); if (await skipBoot.isVisible().catch(() => false)) await skipBoot.click({ timeout: 1500 });
});

test("v32 keeps the cinematic boot but no longer injects floating side panels", async ({ page }) => {
  await expect(page.locator("#v29-panels [data-type^='v32-']")).toHaveCount(0);
  await expect(page.locator(".jx-workspace-grid button")).toHaveCount(8);
  await expect(page.locator("#astrolabe")).toHaveCount(0);
  await expect(page.locator(".jx-v54-shell")).toHaveCount(1);
  await expect(page.locator("#jx54-diagnostics")).toBeAttached();
  await expect(page.locator("#jx54-cloud")).toBeAttached();
  await expect(page.locator(".dock [data-v29-add]")).toHaveCount(8);
  expect(await page.evaluate(() => window.JXObservatoryV32?.version)).toBe(32);
});

test("v32 focus timer supports 25/50-minute sessions and stops at zero", async ({ page }) => {
  await expect(page.locator(".dock")).toHaveCSS("position", "fixed");
  const dockBottom = await page.locator(".dock").evaluate(el => getComputedStyle(el).bottom);
  expect(["8px", "14px"]).toContain(dockBottom);
  const clock = page.locator(".jx-v32-clock");
  await expect(clock).toHaveText("25:00");
  await page.locator(".jx-v32-timer .jx-v32-actions button", { hasText: "50 MIN" }).click();
  await expect(clock).toHaveText("50:00");
  await page.locator(".jx-v32-timer .jx-v32-actions button", { hasText: "25 MIN" }).click();
  await expect(clock).toHaveText("25:00");
  await page.locator(".jx-v32-timer .jx-v32-actions button", { hasText: "START" }).click();
  await page.clock.fastForward(25 * 60 * 1000);
  await expect(clock).toHaveText("00:00");
  await expect(page.locator(".jx-v32-timer .jx-v32-status")).toContainText("Session complete");
  await expect(page.locator(".jx-v32-timer .jx-v32-actions button", { hasText: "START" })).toBeEnabled();
});

test("iPad portrait and landscape keep the unified grid and dock within the viewport", async ({ page }) => {
  for (const viewport of [{ width: 820, height: 1180 }, { width: 1180, height: 820 }]) {
    await page.setViewportSize(viewport);
    await page.reload();
    const skipBoot = page.locator("#skip-boot"); if (await skipBoot.isVisible().catch(() => false)) await skipBoot.click({ timeout: 1500 });
    const dimensions = await page.evaluate(() => ({
      client: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
      columns: getComputedStyle(document.querySelector(".jx-workspace-grid")).gridTemplateColumns.split(" ").length
    }));
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.client);
    expect(dimensions.columns).toBe(viewport.width <= 900 ? 2 : 4);
    await expect(page.locator(".dock")).toBeVisible();
    await expect(page.locator(".jx-workspace-grid button")).toHaveCount(8);
  }
});

test("Sunset mode persists while opening the real local chat workspace", async ({ page }) => {
  await page.locator('.modes [data-mode="sun"]').click();
  expect(await page.evaluate(() => localStorage.getItem("jarvis_x_active_mode"))).toBe("sun");
  await page.locator('.dock [data-v29-add="chat"]').click();
  await expect(page.locator("body")).toHaveClass(/mode-sun/);
  const panel = page.locator(".v29-panel[data-type='chat']");
  await expect(panel).toBeVisible();
  await expect(panel.locator("iframe")).toHaveAttribute("src", "./local-chat.html?embedded=observatory");
});
