import { test, expect } from "@playwright/test";
function expectVersionedShellCache(source) {
 const cacheName = source.match(/const CACHE = ['"]([^'"]+)['"]/)?.[1];
 expect(cacheName).toMatch(/^jarvis-x-hq-shell-v\d+$/);
}
test("v31 moves, resizes and persists the unified panel while preserving LOCK IN", async ({ page }) => {
 await page.setViewportSize({ width: 1280, height: 1000 });
 await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
 await page.evaluate(()=>localStorage.clear());
 await page.reload();
 const skipBoot = page.locator("#skip-boot"); if (await skipBoot.isVisible().catch(() => false)) await skipBoot.click({ timeout: 1500 });
 await page.locator(".dock [data-v29-add='chat']").click();
 const panel=page.locator(".v29-panel[data-type='chat']");
 await expect(panel).toBeVisible();
 await expect(panel).toHaveCSS("position","relative");
 const before=await panel.boundingBox();
 if(!before) throw new Error("Chat panel has no layout box");
 const move=panel.locator(".v29-handle");
 const mb=await move.boundingBox();
 if(!mb) throw new Error("v31 move handle has no layout box");
 await page.mouse.move(mb.x+mb.width/2,mb.y+mb.height/2);
 await page.mouse.down();
 await page.mouse.move(mb.x+mb.width/2+65,mb.y+mb.height/2+45);
 await page.mouse.up();
 await expect.poll(async()=>page.evaluate(()=>JSON.parse(localStorage.getItem("jarvis_x_v31_panel_geometry")||"{}").chat?.left)).toBeGreaterThan(Math.round(before.x));
 const sizeBefore=await panel.boundingBox();
 const resizeHandle=panel.locator(".jx-v31-resize");
 const rb=await resizeHandle.boundingBox();
 if(!sizeBefore||!rb) throw new Error("v31 resize handle or panel has no layout box");
 const resizeTargetReceivesPointer=await resizeHandle.evaluate(el=>{
  const rect=el.getBoundingClientRect();
  const hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
  return hit===el||el.contains(hit);
 });
 expect(resizeTargetReceivesPointer).toBe(true);
 await page.mouse.move(rb.x+rb.width/2,rb.y+rb.height/2);
 await page.mouse.down();
 await page.mouse.move(rb.x+rb.width/2-55,rb.y+rb.height/2+40,{steps:6});
 await page.mouse.up();
 await expect.poll(async()=>page.evaluate(()=>JSON.parse(localStorage.getItem("jarvis_x_v31_panel_geometry")||"{}").chat?.width)).toBeLessThan(Math.round(sizeBefore.width));
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("jarvis_x_v31_panel_geometry")||"{}").chat);
 expect(saved.left).toBeGreaterThan(Math.round(before.x));
 expect(saved.width).toBeLessThan(Math.round(sizeBefore.width));
 await page.reload();
 const skipBootAgain=page.locator("#skip-boot");if(await skipBootAgain.isVisible().catch(()=>false))await skipBootAgain.click({timeout:1500});
 await expect(panel).toBeVisible();
 const restored=await panel.boundingBox();
 expect(restored).not.toBeNull();
 expect(Math.round(restored.width)).toBe(saved.width);
 expect(Math.round(restored.x)).toBe(saved.left);
 await panel.locator(".v29-handle").click();
 await page.locator("#jx-lock-in").click();
 await expect(panel).toHaveAttribute("data-jx-focused","true");
 await expect(page.locator("#jx-lock-status")).toContainText("LOCKED");
 await page.locator("#jx-stop").click();
 await expect(page.locator("#jx-lock-status")).toContainText("STOP acknowledged");
 await expect(panel).not.toHaveAttribute("data-jx-focus-hidden","true");
});
test("v31 service worker and clean shell are wired", async ({ page }) => {
 await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
 const shell=await page.locator("main.cockpit").innerHTML();
 expect(shell).not.toContain("wing-left");
 expect(shell).not.toContain("astrolabe");
 expect(await page.locator('link[href="./interstellar-v31.css"]').count()).toBe(1);
 expect(await page.locator('script[src="./observatory-v31.js"]').count()).toBe(1);
 const sw=await page.request.get("/sw.js"); expectVersionedShellCache(await sw.text());
});
test("all eight dock controls open their corresponding workspace panels", async ({ page }) => {
 await page.setViewportSize({width:820,height:1180});
 await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
 await page.evaluate(()=>localStorage.clear());
 await page.reload();
 const skipBoot = page.locator("#skip-boot"); if (await skipBoot.isVisible().catch(() => false)) await skipBoot.click({ timeout: 1500 });
 const modules=["chat","clicky","image","pronote","perception","artifact","memory","governance"];
 for (const type of modules) {
   const control=page.locator(`.dock [data-v29-add="${type}"]`);
   await expect(control).toBeVisible();
   await control.click();
   await expect(page.locator(`.v29-panel[data-type="${type}"]`)).toBeVisible();
 }
 await expect(page.locator(".v29-panel")).toHaveCount(modules.length);
});
