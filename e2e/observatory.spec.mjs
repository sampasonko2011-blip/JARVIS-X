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

  await page.locator('.dock a[href="./local-chat.html"]').click();
  await expect(page.locator("body")).toHaveClass(/mode-focus/);
  await expect(page.locator("#jx-audio-status")).toContainText("AUTO-SYNC");
  await expect(page.locator("#jx-audio-toggle")).toHaveCount(0);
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
  await expect(page.locator("#jx-interstellar-v30")).toBeVisible();
  await expect(page.locator("#astrolabe")).toBeVisible();
  await expect(page.locator(".wing")).toHaveCount(0);
  await expect(page.locator(".sanctuary")).toBeVisible();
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

test("unified HUD modules open from the dock and neither page links to the legacy index", async ({ page }) => {
  for (const type of ["briefs", "vault", "recovery"]) {
    await page.locator('.dock [data-v29-add="' + type + '"]').click();
    await expect(page.locator('.v29-panel[data-type="' + type + '"]')).toBeVisible();
  }
  const legacyLinks = await page.locator('a[href="../index.html"],a[href="./index.html"]').count();
  expect(legacyLinks).toBe(0);
  await page.locator('a[href="./local-chat.html"]').click();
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
  const frame = panel.locator('iframe[title="JARVIS-X Rich Chat Studio"]');
  await expect(frame).toHaveAttribute('src', /local-chat\.html\?embedded=observatory/);
  await expect(frame).toBeVisible();
  const chat = page.frameLocator('iframe[title="JARVIS-X Rich Chat Studio"]');
  await expect(chat.locator('#rich-chat-studio')).toBeVisible({ timeout: 10000 });
  await expect(chat.locator('#transcript, #chat-thread').first()).toBeVisible();
});

test("Observatory labels UI readiness separately from backend connectivity", async ({ page }) => {
  await expect(page.locator('.topline .live')).toContainText('OBSERVATORY UI READY');
  await expect(page.locator('[data-signal="backend"]')).toContainText('NOT CONNECTED');
});


test("Embedded Rich Chat Studio wires artifact save requests into the L3 approval and encrypted local queue gate", async ({ page }) => {
  await page.locator('.dock [data-v29-add="chat"]').click();
  const chat = page.frameLocator('iframe[title="JARVIS-X Rich Chat Studio"]');
  await expect(chat.locator('#rich-chat-studio')).toBeVisible({ timeout: 10000 });
  await chat.locator('body').evaluate(() => {
    window.dispatchEvent(new CustomEvent('jx:artifact-save-request', { detail: { title: 'Structural test', html: '<main>safe artifact</main>', requiresL3: true } }));
  });
  await expect(chat.locator('.jx-artifact-approval')).toBeVisible({ timeout: 10000 });
  await expect(chat.locator('.jx-artifact-approval')).toContainText('Approbation L3');
  const cancel = chat.locator('.jx-artifact-approval button').filter({ hasText: 'Annuler' });
  const iframeHost = page.locator('iframe[title="JARVIS-X Rich Chat Studio"]');
  const before = await cancel.evaluate(button => {
    const r = button.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const hit = document.elementFromPoint(x, y);
    const approval = document.querySelector('.jx-artifact-approval');
    const state = { buttonRect: { x:r.x, y:r.y, width:r.width, height:r.height, top:r.top, bottom:r.bottom },
      viewport: { width:innerWidth, height:innerHeight, scrollY },
      hit: hit ? { tag:hit.tagName, id:hit.id, className:typeof hit.className === 'string' ? hit.className : '', text:(hit.textContent || '').trim().slice(0,80) } : null,
      buttonIsHitOrChild: !!hit && (hit === button || button.contains(hit)),
      approvalRect: approval ? (() => { const a=approval.getBoundingClientRect(); return {x:a.x,y:a.y,width:a.width,height:a.height,top:a.top,bottom:a.bottom}; })() : null };
    window.__jxL3Diag = { removeCalls:0, clickCapture:0, clickBubble:0, removedMutations:0, addedMutations:0 };
    const originalRemove = Element.prototype.remove;
    Element.prototype.remove = function(...args) {
      if (this.matches?.('.jx-artifact-approval')) window.__jxL3Diag.removeCalls++;
      return originalRemove.apply(this,args);
    };
    document.addEventListener('click', e => { if (e.target === button || button.contains(e.target)) window.__jxL3Diag.clickCapture++; }, true);
    button.addEventListener('click', () => window.__jxL3Diag.clickBubble++);
    new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(n => { if (n.matches?.('.jx-artifact-approval')) window.__jxL3Diag.addedMutations++; }))).observe(document.body,{childList:true,subtree:true});
    new MutationObserver(records => records.forEach(record => record.removedNodes.forEach(n => { if (n.matches?.('.jx-artifact-approval')) window.__jxL3Diag.removedMutations++; }))).observe(document.body,{childList:true,subtree:true});
    return state;
  });
  const hostBox = await iframeHost.boundingBox();
  console.log('JX_L3_CANCEL_DIAGNOSTIC', JSON.stringify({ before, iframeHostBox:hostBox }));
  await cancel.click({ force: true });
  await page.waitForTimeout(250);
  const after = await chat.locator('body').evaluate(() => ({ ...window.__jxL3Diag,
    approvalCount:document.querySelectorAll('.jx-artifact-approval').length,
    approvalRects:[...document.querySelectorAll('.jx-artifact-approval')].map(el=>{const r=el.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,top:r.top,bottom:r.bottom};}) }));
  console.log('JX_L3_CANCEL_DIAGNOSTIC_AFTER', JSON.stringify(after));
  await expect(chat.locator('.jx-artifact-approval')).toHaveCount(0);
});


test("Spatial Observatory mounts the existing PRONOTE × Football workspace as a native module", async ({ page }) => {
  await page.locator('.dock [data-v29-add="pronote"]').click();
  const panel = page.locator('#v29-panels .v29-pronote-workspace');
  await expect(panel).toBeVisible();
  const frame = panel.locator('iframe[title="JARVIS-X PRONOTE × Football workspace"]');
  await expect(frame).toHaveAttribute('src', /index\.html\?jx-embed=pronote/);
  const workspace = page.frameLocator('iframe[title="JARVIS-X PRONOTE × Football workspace"]');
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
  const frame = panel.locator('iframe[title="JARVIS-X Clicky Apple Pencil workspace"]');
  await expect(frame).toHaveAttribute('src', /index\.html\?jx-embed=clicky/);
  const clicky = page.frameLocator('iframe[title="JARVIS-X Clicky Apple Pencil workspace"]');
  await expect(clicky.locator('#view-clicky')).toBeVisible();
  await expect(clicky.locator('#clicky-enable')).toBeVisible();
  await expect(clicky.locator('#p4-canvas')).toBeAttached();
});

test("Spatial Observatory LOCK IN isolates the active panel and STOP releases and broadcasts abort", async ({ page }) => {
  await page.locator('.dock [data-v29-add="chat"]').click();
  await page.locator('#jx-lock-in').click();
  await expect(page.locator('body')).toHaveClass(/jx-lock-in/);
  await expect(page.locator('#jx-lock-status')).toContainText('LOCKED');
  const chat = page.frameLocator('iframe[title="JARVIS-X Rich Chat Studio"]');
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


test("LOCK IN follows the focused embedded panel instead of always choosing the last panel", async ({ page }) => {
  await page.locator('.dock [data-v29-add="chat"]').click();
  await page.locator('.dock [data-v29-add="pronote"]').click();
  const chatPanel = page.locator('#v29-panels .v29-chat-workspace');
  const pronotePanel = page.locator('#v29-panels .v29-pronote-workspace');
  await expect(chatPanel.locator('iframe')).toBeVisible();
  await expect(pronotePanel.locator('iframe')).toBeVisible();
  await chatPanel.locator('iframe').focus();
  await page.locator('#jx-lock-in').click();
  await expect(chatPanel).toBeVisible();
  await expect(pronotePanel).toBeHidden();
});
