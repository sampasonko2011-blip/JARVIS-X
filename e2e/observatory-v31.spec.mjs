import { test, expect } from "@playwright/test";
function expectVersionedShellCache(source) {
 const cacheName = source.match(/const CACHE = ['"]([^'"]+)['"]/)?.[1];
 expect(cacheName).toMatch(/^jarvis-x-hq-shell-v\d+$/);
}
test("v31 dock opens modules and persists touch-friendly move and resize", async ({ page }) => {
 await page.setViewportSize({ width: 1280, height: 1000 });
 await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
 await page.evaluate(()=>localStorage.clear());
 await page.reload();
 const skipBoot = page.locator("#skip-boot"); if (await skipBoot.isVisible().catch(() => false)) await skipBoot.click({ timeout: 1500 });
 await page.locator(".dock [data-v29-add='chat']").click();
 const panel=page.locator(".v29-panel[data-type='chat']");
 await expect(panel).toBeVisible();
 const move=panel.locator(".v29-handle");
 const before=await panel.boundingBox();
 await move.scrollIntoViewIfNeeded();
 const mb=await move.boundingBox();
 await page.evaluate(()=>{
  const describe=n=>{if(!(n instanceof Element))return String(n);return {tag:n.tagName,id:n.id,classes:String(n.className||''),type:n.getAttribute('data-type'),role:n.getAttribute('role')}};
  window.__jx31Events=[];
  for(const name of ['pointerdown','pointermove','pointerup','pointercancel','mousedown','mousemove','mouseup']){
   document.addEventListener(name,e=>{
    if(window.__jx31Events.length<80)window.__jx31Events.push({name,target:describe(e.target),path:e.composedPath().slice(0,7).map(describe),x:e.clientX,y:e.clientY,button:e.button,buttons:e.buttons,pointerId:e.pointerId,pointerType:e.pointerType,gesture:window.JXObservatoryV31?.active,hit:describe(document.elementFromPoint(e.clientX,e.clientY))});
   },true);
  }
 });
 await page.mouse.move(mb.x+mb.width/2,mb.y+mb.height/2);
 await page.mouse.down(); await page.mouse.move(mb.x+mb.width/2+65,mb.y+mb.height/2+45); await page.mouse.up();
 try {
  await expect.poll(async()=>page.evaluate(()=>JSON.parse(localStorage.getItem("jarvis_x_v31_panel_geometry")||"{}").chat?.left)).toBeGreaterThan(before.x);
 } catch(error) {
  console.log("JX31_DRAG_DIAGNOSTIC",JSON.stringify(await page.evaluate(()=>({events:window.__jx31Events,stored:localStorage.getItem("jarvis_x_v31_panel_geometry"),gesture:window.JXObservatoryV31,panel:(()=>{const p=document.querySelector(".v29-panel[data-type='chat']");return p?{rect:p.getBoundingClientRect().toJSON(),style:p.getAttribute("style"),classes:p.className}:null})(),handle:(()=>{const h=document.querySelector(".v29-panel[data-type='chat'] .v29-handle");if(!h)return null;const r=h.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,e=document.elementFromPoint(x,y);return {rect:r.toJSON(),hit:e?{tag:e.tagName,id:e.id,classes:String(e.className||'')}:null,computed:{pointerEvents:getComputedStyle(h).pointerEvents,zIndex:getComputedStyle(h).zIndex}}})()}))));
  throw error;
 }
 const rb=await panel.locator(".jx-v31-resize").boundingBox();
 const sizeBefore=await panel.boundingBox();
 await page.mouse.move(rb.x+rb.width/2,rb.y+rb.height/2); await page.mouse.down();
 await page.mouse.move(rb.x+rb.width/2+55,rb.y+rb.height/2+40); await page.mouse.up();
 await expect.poll(async()=>page.evaluate(()=>JSON.parse(localStorage.getItem("jarvis_x_v31_panel_geometry")||"{}").chat?.width)).toBeGreaterThan(sizeBefore.width);
 await page.reload(); const skipBootAgain = page.locator("#skip-boot"); if (await skipBootAgain.isVisible().catch(() => false)) await skipBootAgain.click({ timeout: 1500 });
 await page.locator(".dock [data-v29-add='chat']").click();
 await expect.poll(async()=>page.locator(".v29-panel[data-type='chat']").evaluate(n=>getComputedStyle(n).width)).toContain("px");
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("jarvis_x_v31_panel_geometry")||"{}").chat);
 expect(saved.width).toBeGreaterThan(sizeBefore.width);
});
test("v31 service worker and clean shell are wired", async ({ page }) => {
 await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
 const shell=await page.locator("main.cockpit").innerHTML();
 expect(shell).not.toContain("wing-left");
 expect(shell).not.toContain("SYNAPTIC TELEMETRY");
 expect(await page.locator('link[href="./interstellar-v31.css"]').count()).toBe(1);
 expect(await page.locator('script[src="./observatory-v31.js"]').count()).toBe(1);
 const sw=await page.request.get("/sw.js"); expectVersionedShellCache(await sw.text());
});
test("every bottom dock control is interactive and opens its matching module", async ({ page }) => {
 await page.setViewportSize({width:820,height:1180});
 await page.goto("/observatory.html", { waitUntil: "domcontentloaded", timeout: 5000 });
 await page.evaluate(()=>localStorage.clear());
 await page.reload();
 const skipBoot = page.locator("#skip-boot"); if (await skipBoot.isVisible().catch(() => false)) await skipBoot.click({ timeout: 1500 });
 const plus=page.locator(".dock #v29-open");
 await plus.click();
 await expect(page.locator("#v29-launcher")).toHaveClass(/open/);
 await page.locator("#v29-close").click();
 const modules=["chat","agents","briefs","vault","prompts","image","recovery","telemetry"];
 for (const type of modules) {
   const control=page.locator(`.dock [data-v29-add="${type}"]`);
   await expect(control).toBeVisible();
   await control.click();
   await expect(page.locator(`.v29-panel[data-type="${type}"]`)).toBeVisible();
 }
 await expect(page.locator(".v29-panel")).toHaveCount(modules.length);
 await expect(page.locator('.dock a[href="./observatory.html"]')).toBeVisible();
 await expect(page.locator('.dock a[href="./local-chat.html"]')).toBeVisible();
});
