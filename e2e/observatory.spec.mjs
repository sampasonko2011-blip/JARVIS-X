import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const skipBoot = page.locator("#skip-boot"); if (await skipBoot.isVisible().catch(() => false)) await skipBoot.click({ timeout: 1500 });
});

test("mode and opt-in audio preference persist into Local Chat without a second enable button", async ({ page }) => {
  await page.locator('.modes [data-mode="focus"]').click();
  await page.locator("#audio-toggle").click();
  await expect(page.locator("#audio-toggle")).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => localStorage.getItem("jarvis_x_active_mode"))).toBe("focus");
  expect(await page.evaluate(() => localStorage.getItem("jarvis_x_auto_audio"))).toBe("true");

  await page.locator('.dock [data-v29-add="chat"]').click();
  const chatFrame = page.frameLocator('iframe[title="AXION Rich Chat Studio"]');
  await expect(chatFrame.locator('#jx-audio-status')).toContainText("AUTO-SYNC");
  await expect(chatFrame.locator('#jx-audio-toggle')).toHaveCount(0);
  await expect(page.locator("body")).toHaveClass(/mode-focus/);
});

test("viewport touch creates a ripple and audio remains opt-in", async ({ page }) => {
  await page.evaluate(() => window.__jxAudioProfile = null);
  await page.locator("body").click({ position: { x: 30, y: 30 } });
  expect(await page.evaluate(() => window.__jxAudioProfile)).toBe(null);
  await page.locator("#audio-toggle").click();
  await page.locator('.modes [data-mode="focus"]').click();
  await page.locator("body").click({ position: { x: 35, y: 40 } });
  await expect(page.locator("#jx-ripple-layer")).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => window.JXSpatial?.enabled)).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem("jarvis_x_auto_audio"))).toBe("true");
  await expect(page.locator("#audio-toggle")).toHaveAttribute("aria-pressed", "true");
});

test("Focus mode keeps the v31 canvas starburst and unified workspace visible", async ({ page }) => {
  await page.locator('.modes [data-mode="focus"]').click();
  await expect(page.locator("body")).toHaveClass(/mode-focus/);
  await expect(page.locator("#jx-interstellar-v30")).toBeAttached();
  await expect(page.locator("#jx-interstellar-v30")).toHaveCSS("visibility", "visible");
  await expect(page.locator("#jx-interstellar-v30")).toHaveCSS("opacity", "0.34");
  await expect(page.locator("#jx-interstellar-v30")).toHaveCSS("pointer-events", "none");
  await expect(page.locator("#astrolabe")).toHaveCount(0);
  await expect(page.locator(".wing")).toHaveCount(0);
  await expect(page.locator(".sanctuary")).toBeVisible();
});

test("Neural Chat mini-app opens in Artifact Sandbox, passes L3 approval and appears in the saved library", async ({ page }) => {
  test.setTimeout(90000);
  await page.locator('.dock [data-v29-add="chat"]').click();
  const chat = page.frameLocator('iframe.v29-chat-frame');
  await expect(chat.locator("#rich-chat-studio")).toBeVisible();
  await chat.locator("body").evaluate(() => {
    window.dispatchEvent(new CustomEvent("jx:artifact-render", {
      detail: { title: "AXION E2E mini-app", html: "<main><h1>Artifact transfer verified</h1><p>Isolated preview</p></main>" }
    }));
  });
  await expect(chat.locator("#rcs-artifact")).toBeVisible();
  await chat.locator("#rcs-artifact-open").click();

  const artifactPanel = page.locator('.v29-panel[data-type="artifact"]');
  await expect(artifactPanel).toBeVisible();
  const studio = page.frameLocator('iframe[title="AXION Artifact Sandbox editor"]');
  await expect(studio.locator("#as-title")).toHaveValue("AXION E2E mini-app", { timeout: 20000 });
  await expect(studio.locator("#as-html")).toHaveValue(/Artifact transfer verified/);
  await expect(studio.locator("#as-save")).toBeEnabled({ timeout: 20000 });
  await studio.locator("#as-save").click();
  await expect(studio.locator("#jx-artifact-approve")).toBeVisible();
  await studio.locator("#jx-artifact-approve").check();
  await studio.getByRole("button", { name: "Approuver et enregistrer" }).click();
  await expect(studio.locator("#rcs-artifact-status")).toContainText("Artefact enregistré dans la file locale AES-GCM", { timeout: 20000 });
  await expect(artifactPanel.locator(".artifact-library-status")).toContainText("1 artefact", { timeout: 20000 });
  await expect(artifactPanel.getByRole("button", { name: "Relancer" })).toBeVisible();
  await artifactPanel.getByRole("button", { name: "Relancer" }).click();
  await expect(studio.locator("#as-html")).toHaveValue(/Artifact transfer verified/, { timeout: 20000 });
  await expect(studio.locator("#rcs-artifact-status")).toContainText("Exécution terminée", { timeout: 20000 });
  await expect(studio.frameLocator("#rcs-artifact-frame").locator("h1")).toHaveText("Artifact transfer verified", { timeout: 20000 });
});

test("Clicky and Perception embedded routes activate their dedicated tools", async ({ page }) => {
  test.setTimeout(90000);
  await page.locator('.dock [data-v29-add="clicky"]').click();
  const clicky = page.frameLocator('.v29-panel[data-type="clicky"] iframe');
  await expect(clicky.locator("body")).toHaveAttribute("data-jx-embed-status", "READY", { timeout: 20000 });
  await expect(clicky.locator("#view-clicky")).toBeVisible();
  await expect(clicky.locator("#view-chat")).toBeHidden();
  await expect(clicky.locator("#p4-canvas")).toBeVisible();
  await expect(clicky.locator("#p4-pen-color")).toBeVisible();
  await expect(clicky.locator("#p4-eraser")).toBeVisible();
  await clicky.locator("#p4-pen-color").evaluate(input => { input.value = "#ff3355"; input.dispatchEvent(new Event("input", { bubbles: true })); });
  await expect(clicky.locator("#p4-status")).toContainText("Stylo actif · couleur personnalisée.");
  await clicky.locator("#p4-eraser").click();
  await expect(clicky.locator("#p4-eraser")).toHaveAttribute("aria-pressed", "true");

  await page.locator('.dock [data-v29-add="perception"]').click();
  const perception = page.frameLocator('.v29-panel[data-type="perception"] iframe');
  await expect(perception.locator("body")).toHaveAttribute("data-jx-embed-status", "READY", { timeout: 20000 });
  await expect(perception.locator("#view-perception")).toBeVisible();
  await expect(perception.locator("#view-chat")).toBeHidden();
  await expect(perception.locator("#p4-listen")).toBeVisible();
  await expect(perception.locator("#p4-language")).toBeVisible();
});

test("Sunset mode exposes a warm breathing cue and explicit Shortcut handoff", async ({ page }) => {
  await page.locator('.modes [data-mode="sun"]').click();
  await expect(page.locator("body")).toHaveClass(/mode-sun/);
  await expect(page.locator("#breath-cue")).toContainText("5s");
  const duration = await page.locator("#breath-halo").evaluate(el => getComputedStyle(el).animationDuration);
  expect(duration).toBe("10s");
  await page.locator("#alarm-time").fill("06:35");
  await page.evaluate(() => {
    window.addEventListener("jx-shortcut-handoff", event => {
      window.__capturedShortcutUrl = event.detail.url;
      event.preventDefault();
    }, { once: true });
  });
  await page.locator("#open-shortcut").click();
  await expect.poll(() => page.evaluate(() => window.__capturedShortcutUrl || "")).toContain("06%3A35");
});

test("TIRED and STRESSED states apply explicit low-motion timer and 4:6 visual cue", async ({ page }) => {
  await page.locator('[data-jx-user-state="tired"]').click();
  await expect(page.locator("body")).toHaveAttribute("data-axion-behavior", "tired");
  await expect(page.locator(".jx-v32-timer")).toBeVisible();
  await expect(page.locator(".jx-v32-clock")).toHaveText("15:00");
  expect(await page.evaluate(() => window.__AXION_ASTROLABE_SPEED)).toBe(0.2);
  await page.locator('[data-jx-user-state="stressed"]').click();
  await expect(page.locator("body")).toHaveAttribute("data-axion-behavior", "stressed");
  await expect(page.locator("#breath-cue")).toContainText("4s INHALE / 6s EXHALE");
  expect(await page.evaluate(() => window.__AXION_ASTROLABE_SPEED)).toBe(0.65);
  await expect(page.locator("#breath-halo")).toHaveCSS("animation-name", "axionVagalBreath");
});

test("all embedded Observatory modalities resolve dedicated views without recursive Observatory frames", async ({ page }) => {
  test.setTimeout(120000);
  const routes = [
    ["clicky", "clicky", "clicky"], ["image", "images", "images"],
    ["pronote", "pronote", "workspace"], ["perception", "perception", "perception"],
    ["memory", "p5", "p5"], ["governance", "upgrades", "upgrades"]
  ];
  for (const [type, route, view] of routes) {
    await page.locator('.dock [data-v29-add="' + type + '"]').click();
    const panel = page.locator('.v29-panel[data-type="' + type + '"]');
    const frame = panel.locator("iframe");
    await expect(frame).toBeVisible();
    await expect(frame).toHaveAttribute("src", new RegExp("jx-embed=" + route));
    const embedded = page.frameLocator('.v29-panel[data-type="' + type + '"] iframe');
    await expect(embedded.locator("body")).toHaveAttribute("data-jx-embed-status", "READY", { timeout: 20000 });
    await expect(embedded.locator("body")).toHaveClass(/jx-embedded-panel/);
    await expect(embedded.locator(".main > .view:not(.hide)")).toHaveCount(1);
    await expect(embedded.locator("#page-title")).not.toContainText("OBSERVATORY");
    const recursive = await embedded.locator("iframe").evaluateAll(nodes => nodes.some(node => /observatory\.html/i.test(node.getAttribute("src") || "")));
    expect(recursive, type + " must not embed Observatory again").toBe(false);
  }
  for (const type of ["chat", "artifact"]) {
    await page.locator('.dock [data-v29-add="' + type + '"]').click();
    const panel = page.locator('.v29-panel[data-type="' + type + '"]');
    await expect(panel.locator("iframe")).toBeVisible();
    const src = await panel.locator("iframe").getAttribute("src");
    expect(src).not.toContain("observatory.html");
  }
});

test("unified HUD modules open from the dock and neither page links to the legacy index", async ({ page }) => {
  test.setTimeout(60000);
  for (const type of ["chat", "clicky", "image", "pronote", "perception", "artifact", "memory", "governance"]) {
    const control = page.locator('.dock [data-v29-add="' + type + '"]');
    await expect(control).toBeVisible();
    await control.click();
    await expect(page.locator('.v29-panel[data-type="' + type + '"]')).toBeVisible();
    await expect(control).toBeVisible();
  }
  const legacyLinks = await page.locator('a[href="../index.html"],a[href="./index.html"]').count();
  expect(legacyLinks).toBe(0);
  await page.locator('.dock [data-v29-add="chat"]').click();
  await expect(page.locator('iframe[title="AXION Rich Chat Studio"]')).toBeVisible();
  expect(await page.locator('a[href="../index.html"],a[href="./index.html"]').count()).toBe(0);
  await expect(page.locator('a[href="./observatory.html"]')).toBeVisible();
});

test("iPad portrait and landscape layouts stay within viewport", async ({ page }) => {
  for (const viewport of [{ width: 820, height: 1180 }, { width: 1180, height: 820 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
    const width = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
    expect(width.scroll).toBeLessThanOrEqual(width.client);
    await expect(page.locator(".sanctuary")).toBeVisible();
  }
});


test("v54 exposes honest UNKNOWN telemetry and bounded Monte Carlo simulation", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
  await expect(page.locator("#jx54-local")).toContainText("UNKNOWN");
  await expect(page.locator("#jx54-cloud")).toContainText("UNKNOWN");
  await expect(page.locator("#jx54-agents")).toContainText("UNKNOWN");
  await expect(page.locator("#jx54-xmemo")).toContainText("UNKNOWN");
  await page.locator("#jx54-simulate").click();
  await expect(page.locator("#jx54-sim-result")).toContainText("SIMULATION_ONLY_NOT_LIVE_SYSTEM_PROBABILITY");
  const dimensions = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.client);
});

test("v54 diagnostics report browser capabilities without claiming hardware readiness", async ({ page }) => {
  await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
  await page.locator("#jx54-diagnostics").click();
  await expect(page.locator("#jx54-diagnostic-result")).toContainText("serviceWorker");
  await expect(page.locator("#jx54-diagnostic-result")).toContainText("AVAILABLE_NOT_TESTED");
});

test("v56 Observatory registers its service worker and caches v54 assets", async ({ page }) => {
  await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) {
    await page.reload({ waitUntil: "domcontentloaded", timeout: 5000 });
  }
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 10000 }).toBe(true);
  const result = await page.evaluate(async () => {
    const keys = await caches.keys();
    const key = keys.find(value => /^jarvis-x-hq-shell-v\d+$/.test(value));
    const cache = key ? await caches.open(key) : null;
    return { key, core: Boolean(await cache?.match(new URL("./v54-harmony-core.js", location.href).href)), css: Boolean(await cache?.match(new URL("./v54-harmony.css", location.href).href)) };
  });
  expect(result.key).toMatch(/^jarvis-x-hq-shell-v\d+$/);
  expect(result.core).toBe(true);
  expect(result.css).toBe(true);
});

 
test("v54 Observatory receives live producer telemetry updates without inventing unavailable subsystems", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
  await page.evaluate(() => {
    window.JXHarmonyCore.publishSystemState({
      localEngine: { modelId: "Qwen2.5-3B-Instruct-q4f16_1-MLC", status: "READY", backend: "WebGPU", tokensPerSec: null },
      cloudGateway: { health: "HEALTHY", chatEnabled: false, lockReason: "BUDGET_DISABLED", latencyMs: 42 },
      agents: { localCount: null, liveConnected: null },
      xmemo: { connected: null, consent: null, syncStatus: "UNKNOWN" }
    }, "local-chat-engine+v46-apex");
  });
  await expect(page.locator("#jx54-local")).toContainText("Qwen2.5-3B-Instruct-q4f16_1-MLC");
  await expect(page.locator("#jx54-local")).toContainText("READY");
  await expect(page.locator("#jx54-cloud")).toContainText("BUDGET_DISABLED");
  await expect(page.locator("#jx54-agents")).toContainText("UNKNOWN");
  await expect(page.locator("#jx54-xmemo")).toContainText("UNKNOWN");
});


test("Neural Chat HUD mounts the real Local Chat / Rich Chat Studio surface", async ({ page }) => {
  await page.locator('.dock [data-v29-add="chat"]').click();
  const panel = page.locator('#v29-panels .v29-chat-workspace');
  await expect(panel).toBeVisible();
  const frame = panel.locator('iframe[title="AXION Rich Chat Studio"]');
  await expect(frame).toHaveAttribute('src', /local-chat\.html\?embedded=observatory/);
  await expect(frame).toBeVisible();
  const chat = page.frameLocator('iframe[title="AXION Rich Chat Studio"]');
  await chat.getByRole("button", { name: /AXION.*M1.*CLOUD/ }).click();
  await expect(chat.locator('#rich-chat-studio')).toBeVisible({ timeout: 10000 });
  await expect(chat.locator('#transcript, #chat-thread').first()).toBeVisible();
});

test("Observatory labels UI readiness separately from backend connectivity", async ({ page }) => {
  await expect(page.locator('.topline .live')).toContainText('OBSERVATORY UI READY');
  await expect(page.locator('[data-signal="backend"]')).toContainText('NOT CONNECTED');
});


test("Embedded Rich Chat Studio wires artifact save requests into the L3 approval and encrypted local queue gate", async ({ page }) => {
  await page.locator('.dock [data-v29-add="chat"]').click();
  const chat = page.frameLocator('iframe[title="AXION Rich Chat Studio"]');
  await chat.getByRole("button", { name: /AXION.*M1.*CLOUD/ }).click();
  await expect(chat.locator('#rich-chat-studio')).toBeVisible({ timeout: 10000 });
  await chat.locator('body').evaluate(() => {
    window.dispatchEvent(new CustomEvent('jx:artifact-save-request', { detail: { title: 'Structural test', html: '<main>safe artifact</main>', requiresL3: true } }));
  });
  await expect(chat.locator('.jx-artifact-approval')).toBeVisible({ timeout: 10000 });
  const cancel = chat.locator('.jx-artifact-approval button').filter({ hasText: 'Annuler' });
  const cancelBox = await cancel.boundingBox();
  if (!cancelBox) throw new Error('L3 cancel button has no layout box');
  // Child-frame coordinates are relative to the main frame. Confirm the
  // approval action remains inside the visible host iframe, without relying on
  // parent document hit-testing across an opaque-origin sandbox boundary.
  const hostFrameBox = await page.locator('iframe[title="AXION Rich Chat Studio"]').boundingBox();
  expect(hostFrameBox).not.toBeNull();
  expect(cancelBox.x).toBeGreaterThanOrEqual(hostFrameBox.x);
  expect(cancelBox.y).toBeGreaterThanOrEqual(hostFrameBox.y);
  expect(cancelBox.x + cancelBox.width).toBeLessThanOrEqual(hostFrameBox.x + hostFrameBox.width);
  expect(cancelBox.y + cancelBox.height).toBeLessThanOrEqual(hostFrameBox.y + hostFrameBox.height);
  await cancel.click();
  await expect(chat.locator('.jx-artifact-approval')).toHaveCount(0);
});


test("Spatial Observatory mounts the existing PRONOTE × Football workspace as a native module", async ({ page }) => {
  await page.locator('.dock [data-v29-add="pronote"]').click();
  const panel = page.locator('#v29-panels .v29-pronote-workspace');
  await expect(panel).toBeVisible();
  const frame = panel.locator('iframe[title="AXION PRONOTE × Football workspace"]');
  await expect(frame).toHaveAttribute('src', /index\.html\?jx-embed=pronote/);
  const workspace = page.frameLocator('iframe[title="AXION PRONOTE × Football workspace"]');
  await expect(workspace.locator('#calendar-workspace')).toBeVisible();
  await expect(workspace.locator('#pronote-token-create')).toBeVisible();
  await workspace.locator('body').evaluate(() => window.dispatchEvent(new CustomEvent('jx:workload-snapshot', { detail: {
    source: 'pronote+football-import', importedAt: new Date().toISOString(),
    academicDeadlinesNext24h: 1, trainingSessionsNext24h: 1, latestTrainingEndHourLocal: 20
  } })));
  await expect.poll(() => page.evaluate(() => window.__jxBehavioralContext?.workloadEvidence)).toBe('fresh-import');
});

test("Spatial Observatory mounts the existing Clicky Apple Pencil companion as a native module", async ({ page }) => {
  await page.locator('.dock [data-v29-add="clicky"]').click();
  const panel = page.locator('#v29-panels .v29-clicky-workspace');
  await expect(panel).toBeVisible();
  const frame = panel.locator('iframe[title="AXION Clicky Apple Pencil workspace"]');
  await expect(frame).toHaveAttribute('src', /index\.html\?jx-embed=clicky/);
  const clicky = page.frameLocator('iframe[title="AXION Clicky Apple Pencil workspace"]');
  await expect(clicky.locator('#view-clicky')).toBeVisible();
  await expect(clicky.locator('#clicky-enable')).toBeVisible();
  await expect(clicky.locator('#p4-canvas')).toBeAttached();
});

test("Spatial Observatory LOCK IN isolates the active panel and STOP releases and broadcasts abort", async ({ page }) => {
  await page.locator('.dock [data-v29-add="chat"]').click();
  await page.locator('#jx-lock-in').click();
  await expect(page.locator('body')).toHaveClass(/jx-lock-in/);
  await expect(page.locator('#jx-lock-status')).toContainText('LOCKED');
  const chat = page.frameLocator('iframe[title="AXION Rich Chat Studio"]');
  await chat.locator('body').evaluate(() => {
    window.__jxStopReceived = false;
    window.addEventListener('jx:stop', () => { window.__jxStopReceived = true; }, { once: true });
  });
  await page.locator('#jx-stop').click();
  await expect(page.locator('body')).not.toHaveClass(/jx-lock-in/);
  await expect(page.locator('#jx-lock-status')).toContainText('STOP acknowledged');
  await expect.poll(() => chat.locator('body').evaluate(() => window.__jxStopReceived)).toBe(true);
});

test("Spatial Observatory emits BehavioralEngine adaptation from explicit state controls", async ({ page }) => {
  await page.evaluate(() => { window.__jxAdaptationEvents = []; window.addEventListener('jx:behavior-adaptation', e => window.__jxAdaptationEvents.push(e.detail)); });
  await page.locator('[data-jx-user-state="focus"]').click();
  await expect(page.locator('#jx-behavior-status')).toContainText('FOCUS');
  await expect.poll(() => page.evaluate(() => window.__jxAdaptationEvents.at(-1)?.mode)).toBe('focused');
  await expect.poll(() => page.evaluate(() => window.JXSpatial?.mode)).toBe('focus');
  await expect(page.locator('.modes [data-mode="focus"]')).toHaveClass(/active/);
  await expect(page.locator("#mode-status")).toContainText("FOCUS DISPLAY");
  await page.locator('[data-jx-user-state="tired"]').click();
  await expect.poll(() => page.evaluate(() => window.JXSpatial?.mode)).toBe('sun');
  await expect(page.locator("#mode-status")).toContainText("SUNSET DISPLAY");
  await page.locator('[data-jx-user-state="normal"]').click();
  await expect.poll(() => page.evaluate(() => window.JXSpatial?.mode)).toBe('normal');
});


test("Observatory command bar controls Normal, Focus 40Hz target and Sunset display modes", async ({ page }) => {
  await page.locator('.jx-command-bar .jx-behavior-choices[aria-label="Display modes"] [data-mode="focus"]').click();
  await expect(page.locator('body')).toHaveClass(/mode-focus/);
  await expect(page.locator('#jx-refresh-rate-status')).toContainText('no 40 Hz display cap');
  await expect(page.locator('#jx-refresh-rate-status')).toContainText('UNKNOWN');
  await page.locator('.jx-command-bar .jx-behavior-choices[aria-label="Display modes"] [data-mode="sun"]').click();
  await expect(page.locator('body')).toHaveClass(/mode-sun/);
  await page.locator('.jx-command-bar .jx-behavior-choices[aria-label="Display modes"] [data-mode="normal"]').click();
  await expect(page.locator('body')).toHaveClass(/mode-normal/);
});


test("LOCK IN isolates the actually focused embedded panel and STOP restores styles across repeated cycles", async ({ page }) => {
  await page.locator('.dock [data-v29-add="chat"]').click();
  await page.locator('.dock [data-v29-add="pronote"]').click();
  const chatPanel = page.locator('#v29-panels .v29-chat-workspace');
  const pronotePanel = page.locator('#v29-panels .v29-pronote-workspace');
  const chatFrame = chatPanel.locator('iframe');
  await expect(chatFrame).toBeVisible();
  await expect(pronotePanel.locator('iframe')).toBeVisible();
  const originalInlineDisplay = await Promise.all([chatPanel, pronotePanel].map(panel =>
    panel.evaluate(el => ({ value: el.style.getPropertyValue('display'), priority: el.style.getPropertyPriority('display') }))
  ));
  for (let cycle = 0; cycle < 3; cycle++) {
    await page.frameLocator('iframe.v29-chat-frame').locator('body').click({ position: { x: 24, y: 24 } });
    await page.locator('#jx-lock-in').click();
    await expect(chatPanel).toHaveCSS('display', 'flex');
    await expect(pronotePanel).toHaveCSS('display', 'none');
    await expect(chatPanel).not.toHaveAttribute('data-jx-focus-hidden', 'true');
    await expect(pronotePanel).toHaveAttribute('data-jx-focus-hidden', 'true');
    await page.locator('#jx-stop').click();
    await expect(chatPanel).toHaveCSS('display', 'flex');
    await expect(pronotePanel).toHaveCSS('display', 'flex');
    const restoredInlineDisplay = await Promise.all([chatPanel, pronotePanel].map(panel =>
      panel.evaluate(el => ({ value: el.style.getPropertyValue('display'), priority: el.style.getPropertyPriority('display') }))
    ));
    expect(restoredInlineDisplay).toEqual(originalInlineDisplay);
  }
});

test("LOCK IN without a focused Observatory panel leaves every panel visible", async ({ page }) => {
  await page.locator('.dock [data-v29-add="chat"]').click();
  await page.locator('.dock [data-v29-add="pronote"]').click();
  const panels = page.locator('#v29-panels .v29-panel');
  // Exercise the real LOCK IN -> STOP reset before seeding stale DOM-only markers.
  await page.locator('#jx-lock-in').click();
  await page.locator('#jx-stop').click();
  await expect(page.locator('#jx-lock-status')).toContainText('STOP acknowledged');
  await page.evaluate(() => {
    document.querySelectorAll('#v29-panels .v29-panel').forEach(panel => {
      delete panel.dataset.jxActive;
      panel.dataset.jxFocused = 'true';
      delete panel.dataset.jxFocusHidden;
    });
    document.activeElement?.blur?.();
  });
  await page.locator('#jx-lock-in').click();
  await expect(page.locator('#jx-lock-status')).toContainText('NO FOCUSED PANEL');
  await expect.poll(() => panels.evaluateAll(nodes => nodes.every(panel => !panel.hasAttribute('data-jx-focus-hidden')))).toBe(true);
  await expect(page.locator('#v29-panels .v29-chat-workspace')).toHaveCSS('display', 'flex');
  await expect(page.locator('#v29-panels .v29-pronote-workspace')).toHaveCSS('display', 'flex');
});

test("panels added dynamically during LOCK IN stay hidden unless focused", async ({ page }) => {
  await page.locator('.dock [data-v29-add="chat"]').click();
  const chatPanel = page.locator('#v29-panels .v29-chat-workspace');
  await page.frameLocator('iframe.v29-chat-frame').locator('body').click({ position: { x: 24, y: 24 } });
  await page.locator('#jx-lock-in').click();
  await page.evaluate(() => {
    const panel = document.createElement('section');
    panel.className = 'v29-panel';
    panel.dataset.type = 'dynamic-test';
    panel.innerHTML = '<div class="v29-panel-body">Dynamic panel</div>';
    document.querySelector('#v29-panels').append(panel);
  });
  const dynamicPanel = page.locator('#v29-panels .v29-panel[data-type="dynamic-test"]');
  await expect(dynamicPanel).toHaveCSS('display', 'none');
  await expect(chatPanel).toHaveCSS('display', 'flex');
});

test("PRONOTE remains hidden when the viewport resizes during LOCK IN", async ({ page }) => {
  await page.locator('.dock [data-v29-add="chat"]').click();
  await page.locator('.dock [data-v29-add="pronote"]').click();
  const chatPanel = page.locator('#v29-panels .v29-chat-workspace');
  const pronotePanel = page.locator('#v29-panels .v29-pronote-workspace');
  await page.frameLocator('iframe.v29-chat-frame').locator('body').click({ position: { x: 24, y: 24 } });
  await page.locator('#jx-lock-in').click();
  await expect(pronotePanel).toHaveCSS('display', 'none');
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(pronotePanel).toHaveCSS('display', 'none');
  await expect(chatPanel).toHaveCSS('display', 'flex');
});


test("v68 opens all eight Observatory modalities with dark embedded views, no page errors and no HTTP 404", async ({ page }) => {
  test.setTimeout(90_000);
  const pageErrors = [];
  const missing = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("response", response => {
    if (response.status() === 404 && new URL(response.url()).origin === new URL(page.url()).origin) missing.push(response.url());
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  const skipBoot = page.locator("#skip-boot");
  if (await skipBoot.isVisible().catch(() => false)) await skipBoot.click({ timeout: 1500 });
  const modalities = [
    ["chat", "AXION Rich Chat Studio", null],
    ["clicky", "AXION Clicky Apple Pencil workspace", "clicky"],
    ["image", null, "images"],
    ["pronote", "AXION PRONOTE × Football workspace", "workspace"],
    ["perception", null, "perception"],
    ["artifact", null, "forge"],
    ["memory", null, "p5"],
    ["governance", null, "upgrades"]
  ];
  for (const [type, title, view] of modalities) {
    await page.locator('.dock [data-v29-add="' + type + '"]').click();
    const panel = page.locator('.v29-panel[data-type="' + type + '"]');
    await expect(panel).toBeVisible();
    const frame = panel.locator("iframe").first();
    await expect(frame).toBeVisible();
    await expect.poll(() => frame.evaluate(node => node.contentDocument?.readyState === "complete")).toBe(true);
    if (title) await expect(panel.locator('iframe[title="' + title + '"]')).toBeVisible();
    if (view) await expect.poll(() => frame.evaluate(node => node.contentDocument?.body?.dataset.jxEmbedStatus || "")).toBe("READY");
    else {
      await frame.contentFrame().getByRole("button", { name: /AXION.*M1.*CLOUD/ }).click();
      await expect(frame.contentFrame().locator("#rich-chat-studio")).toBeVisible();
      await frame.contentFrame().locator("#jx42-engine-dialog .jx42-modal-close").click();
      await expect(frame.contentFrame().locator("#jx42-engine-dialog")).toBeHidden();
    }
    const darkTheme = await frame.evaluate(node => {
      const doc = node.contentDocument;
      if (!doc) return false;
      const candidates = [doc.documentElement, doc.body, doc.querySelector(".shell"), doc.querySelector("main"), doc.querySelector('[id^="view-"]:not(.hide)')].filter(Boolean);
      return candidates.some(element => {
        const value = getComputedStyle(element).backgroundColor;
        const match = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (!match) return false;
        const channels = match.slice(1).map(Number);
        return (0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]) < 90;
      });
    });
    expect(darkTheme, type + " must preserve the dark embedded theme").toBe(true);
  }
  expect(pageErrors, "all modality frames must be free of uncaught JavaScript errors").toEqual([]);
  expect(missing, "all modality resources must avoid HTTP 404").toEqual([]);
});
