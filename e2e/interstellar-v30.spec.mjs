import { test, expect } from '@playwright/test';

test('Interstellar v30 boots in Observatory and persists panel resize', async ({ page }) => {
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  await page.evaluate(() => {
    const rect = document.querySelector('.v29-panel[data-type="governance"] .jx-v31-resize').getBoundingClientRect();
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
