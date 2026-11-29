import { test, expect } from '@playwright/test';

test('Interstellar v30 boots in Observatory and persists panel resize', async ({ page }) => {
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  page.on('console', message => {
    if (message.text().startsWith('[JX-DIAG')) console.log(message.text());
  });
  await page.addInitScript(() => {
    const originalAdd = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function(type, listener, options) {
      if (this === document && ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].includes(type) && typeof listener === 'function') {
        const label = type === 'pointerdown' ? 'begin' : type === 'pointermove' ? 'move' : 'end';
        const wrapped = function(event) {
          console.log('[JX-DIAG ' + label + ' entry]', JSON.stringify({
            type,
            target: event.target?.outerHTML?.slice(0, 240),
            pathHasResize: event.composedPath?.().some(node => node instanceof Element && node.matches('.jx-v31-resize')) || false,
            x: event.clientX, y: event.clientY
          }));
          return listener.call(this, event);
        };
        return originalAdd.call(this, type, wrapped, options);
      }
      return originalAdd.call(this, type, listener, options);
    };
  });
  await page.goto('/observatory.html');
  await page.locator('#skip-boot').click().catch(() => {});
  await expect(page.locator('#jx-interstellar-v30')).toBeAttached();
  await expect(page.locator('#jx-interstellar-v30')).toHaveCSS('visibility', 'hidden');
  await expect(page.locator('#jx-interstellar-v30')).toHaveCSS('opacity', '0');
  const assets = await Promise.all([
    page.request.get('/interstellar-v30.css'),
    page.request.get('/interstellar-v30.js')
  ]);
  expect(assets.every(response => response.ok())).toBeTruthy();

  const dockButton = page.locator('.dock [data-v29-add="governance"]');
  await expect(dockButton).toBeVisible();
  await dockButton.click();
  const panel = page.locator('.v29-panel[data-type="governance"]');
  await expect(panel).toBeVisible();
  const before = await panel.boundingBox();
  if (!before) throw new Error('Governance panel has no layout box');
  const resize = panel.locator('.jx-v31-resize');
  await expect(resize).toBeVisible();
  const handle = await resize.boundingBox();
  if (!handle) throw new Error('Governance resize handle has no layout box');
  await page.evaluate(() => {
    const selector = '.v29-panel[data-type="governance"] .jx-v31-resize';
    const node = document.querySelector(selector);
    if (!node) throw new Error('Governance resize handle disappeared after Playwright visibility check');
    const rect = node.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    const dock = document.querySelector('.dock')?.getBoundingClientRect();
    console.log('[JX-DIAG elementFromPoint]', JSON.stringify({
      viewport: { width: innerWidth, height: innerHeight },
      handle: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      inViewport: x >= 0 && y >= 0 && x < innerWidth && y < innerHeight,
      hit: hit?.outerHTML?.slice(0, 500),
      hitIsHandle: !!hit?.closest('.jx-v31-resize'),
      dock: dock && { x: dock.x, y: dock.y, width: dock.width, height: dock.height }
    }));
  });
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2 + 45, handle.y + handle.height / 2 + 30);
  await page.mouse.up();
  await expect.poll(async () => page.evaluate(() => {
    const geometry = JSON.parse(localStorage.getItem('jarvis_x_v31_panel_geometry') || '{}');
    return geometry.governance?.width || 0;
  })).toBeGreaterThan(Math.round(before.width));
  expect(failures).toEqual([]);
});

test('Local Chat loads v30 assets and reports dictation support honestly', async ({ page }) => {
  await page.goto('/local-chat.html');
  await expect(page.locator('#jx-interstellar-v30')).toBeVisible();
  await expect(page.locator('#voice-dictation')).toBeVisible();
  await expect(page.locator('#voice-dictation-status')).toBeVisible();
  const [css, js] = await Promise.all([
    page.request.get('/interstellar-v30.css'),
    page.request.get('/interstellar-v30.js')
  ]);
  expect(css.ok()).toBeTruthy();
  expect(js.ok()).toBeTruthy();
  const supported = await page.evaluate(() => !!(window.SpeechRecognition || window.webkitSpeechRecognition));
  if (!supported) {
    await expect(page.locator('#voice-dictation')).toBeDisabled();
    await expect(page.locator('#voice-dictation-status')).toContainText('not available');
  }
});
