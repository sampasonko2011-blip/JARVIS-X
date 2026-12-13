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

const panel = page => page.locator("#v29-panels .v29-chat-workspace");
const addChat = page => page.locator('.dock [data-v29-add="chat"]');
const lockIn = page => page.locator("#jx-lock-in");

async function resetPage(page, viewport) {
  await page.setViewportSize(viewport);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.JXObservatoryV32?.version === 32, null, { timeout: 10000 });
  await page.evaluate(() => document.querySelector("#skip-boot")?.click());
  await expect(page.locator("#jx-cinema-boot")).toBeHidden({ timeout: 5000 });
}

async function hitData(page, selectors) {
  return page.evaluate(selectors => Object.fromEntries(selectors.map(selector => {
    const el = document.querySelector(selector);
    if (!el) return [selector, { exists: false, rect: null, hit: null }];
    const rect = el.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return [selector, {
      exists: true,
      rect: rect.toJSON(),
      hit: hit ? { tag: hit.tagName, id: hit.id, className: typeof hit.className === "string" ? hit.className : "" } : null,
      hitTarget: Boolean(hit && (hit === el || el.contains(hit)))
    }];
  })), selectors);
}

for (const viewport of [{ width: 1180, height: 820 }, { width: 820, height: 1180 }]) {
  test(`[PROBE] initial sticky/header state and scroll at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await addChat(page).click();
    await lockIn(page).click();

    const beforeScroll = await page.evaluate(() => {
      const read = selector => {
        const el = document.querySelector(selector);
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return { position: style.position, zIndex: style.zIndex, rect: rect.toJSON() };
      };
      return {
        viewport: [innerWidth, innerHeight],
        scrollY: scrollY,
        topline: read(".topline"),
        neuralPill: read("#jx-neural-pill")
      };
    });

    await page.evaluate(() => {
      document.documentElement.style.minHeight = "2200px";
      document.body.style.minHeight = "2200px";
      window.scrollTo(0, 600);
    });
    const afterScroll = await page.evaluate(() => {
      const read = selector => {
        const el = document.querySelector(selector);
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return {
          rect: rect.toJSON(),
          hit: hit ? { tag: hit.tagName, id: hit.id, className: typeof hit.className === "string" ? hit.className : "" } : null,
          hitTarget: Boolean(hit && (hit === el || el.contains(hit)))
        };
      };
      return {
        viewport: [innerWidth, innerHeight],
        scrollY,
        topline: read(".topline"),
        neuralPill: read("#jx-neural-pill"),
        controls: Object.fromEntries(["#jx-lock-in", "#jx-stop", "#jx-lock-status"].map(selector => [selector, read(selector)]))
      };
    });
    console.log("[PROBE]", JSON.stringify({ test: "initial-scroll", viewport, beforeScroll, afterScroll }));
    console.log("[PROBE-DONE]");
  });

  test(`[PROBE] RED-2 pristine reload state at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.evaluate(() => {
      localStorage.setItem("jarvis_x_v29_panels", JSON.stringify(["chat"]));
      localStorage.removeItem("jarvis_x_v31_panel_geometry");
    });
    await page.reload();
    await page.waitForFunction(() => window.JXObservatoryV32?.version === 32, null, { timeout: 10000 });
    const chat = panel(page);
    await chat.waitFor({ state: "visible", timeout: 10000 });
    const data = await page.evaluate(() => {
      const chat = document.querySelector("#v29-panels .v29-chat-workspace");
      const handle = chat?.querySelector(".jx-v31-resize");
      const dock = document.querySelector(".dock");
      const rect = el => el ? el.getBoundingClientRect().toJSON() : null;
      return {
        viewport: [innerWidth, innerHeight],
        scrollY,
        position: chat ? getComputedStyle(chat).position : null,
        classes: chat ? [...chat.classList] : [],
        maxHeight: chat ? getComputedStyle(chat).maxHeight : null,
        chatRect: rect(chat),
        resizeRect: rect(handle),
        dockTop: dock?.getBoundingClientRect().top ?? null,
        minHeight: document.documentElement.style.minHeight || null
      };
    });
    console.log("[PROBE]", JSON.stringify({ test: "red2-pristine", viewport, data }));
    console.log("[PROBE-DONE]");
  });

  for (const locked of [false, true]) {
    test(`[PROBE] combined header configuration ${locked ? "WITH" : "WITHOUT"} LOCK IN at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await resetPage(page, viewport);
      await addChat(page).click();
      if (locked) await lockIn(page).click();

      const setup = await page.evaluate(() => {
        const actions = document.querySelector(".jx-command-actions");
        const topline = document.querySelector(".topline");
        const commandBar = document.querySelector(".jx-command-bar");
        const chat = document.querySelector("#v29-panels .v29-chat-workspace");
        if (actions && topline) topline.append(actions);
        if (commandBar) commandBar.style.display = "none";
        if (chat) {
          chat.classList.remove("jx-v31-manual-geometry");
          ["position", "left", "top", "right", "bottom", "width", "height", "min-height", "max-height", "min-width", "max-width", "transform"].forEach(property => chat.style.removeProperty(property));
        }
        return {
          actionsMoved: Boolean(actions && actions.parentElement === topline),
          commandBarDisplay: commandBar ? getComputedStyle(commandBar).display : null,
          chatExists: Boolean(chat)
        };
      });

      const beforeScroll = await page.evaluate(() => {
        const topline = document.querySelector(".topline");
        const chat = document.querySelector("#v29-panels .v29-chat-workspace");
        const handle = chat?.querySelector(".jx-v31-resize");
        const dock = document.querySelector(".dock");
        const rect = el => el ? el.getBoundingClientRect().toJSON() : null;
        const hit = selector => {
          const el = document.querySelector(selector);
          if (!el) return { exists: false, hitTarget: false, hit: null };
          const r = el.getBoundingClientRect();
          const target = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return {
            exists: true,
            rect: r.toJSON(),
            hitTarget: Boolean(target && (target === el || el.contains(target))),
            hit: target ? { tag: target.tagName, id: target.id, className: typeof target.className === "string" ? target.className : "" } : null
          };
        };
        return {
          viewport: [innerWidth, innerHeight],
          scrollY,
          topline: rect(topline),
          toplineHeight: topline?.getBoundingClientRect().height ?? null,
          scrollWidthWithinViewport: document.documentElement.scrollWidth <= innerWidth,
          chatPosition: chat ? getComputedStyle(chat).position : null,
          chatClasses: chat ? [...chat.classList] : [],
          chatRect: rect(chat),
          resizeRect: rect(handle),
          dockTop: dock?.getBoundingClientRect().top ?? null,
          controls: Object.fromEntries(["#jx-lock-in", "#jx-stop", "#jx-lock-status"].map(selector => [selector, hit(selector)]))
        };
      });

      await page.evaluate(() => {
        document.documentElement.style.minHeight = "2200px";
        document.body.style.minHeight = "2200px";
        window.scrollTo(0, 600);
      });
      const afterScroll = await page.evaluate(() => {
        const topline = document.querySelector(".topline");
        const rect = el => el ? el.getBoundingClientRect().toJSON() : null;
        const hit = selector => {
          const el = document.querySelector(selector);
          if (!el) return { exists: false, hitTarget: false, rect: null, hit: null };
          const r = el.getBoundingClientRect();
          const target = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return {
            exists: true,
            rect: r.toJSON(),
            hitTarget: Boolean(target && (target === el || el.contains(target))),
            hit: target ? { tag: target.tagName, id: target.id, className: typeof target.className === "string" ? target.className : "" } : null
          };
        };
        return {
          viewport: [innerWidth, innerHeight],
          scrollY,
          topline: rect(topline),
          controls: Object.fromEntries(["#jx-lock-in", "#jx-stop", "#jx-lock-status"].map(selector => [selector, hit(selector)]))
        };
      });
      console.log("[PROBE]", JSON.stringify({ test: "combined-header", viewport, locked, setup, beforeScroll, afterScroll }));
      console.log("[PROBE-DONE]");
    });
  }
}
