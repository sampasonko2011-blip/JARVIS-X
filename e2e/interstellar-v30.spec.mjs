import { test, expect } from '@playwright/test';

test('Interstellar v30 boots in Observatory and persists panel resize', async ({ page }) => {
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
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
  // TEMP JX31 diagnostic: capture the actual event path and persisted geometry.
  await page.evaluate(() => {
    window.__JX31_RESIZE_TRACE = [];
    const describe = node => {
      if (!(node instanceof Element)) return String(node?.nodeName || node);
      return node.tagName.toLowerCase() +
        (node.id ? '#' + node.id : '') +
        (node.classList.length ? '.' + [...node.classList].join('.') : '') +
        (node.dataset.type ? '[data-type="' + node.dataset.type + '"]' : '');
    };
    for (const type of ['pointerdown','pointermove','pointerup','pointercancel','mousedown','mousemove','mouseup']) {
      document.addEventListener(type, event => {
        const panel = event.target instanceof Element ? event.target.closest('.v29-panel') : null;
        const dragging = document.querySelector('.v29-panel.jx-v31-dragging');
        const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
        const onHandle = path.some(node => node instanceof Element && node.matches('.jx-v31-resize,.v29-handle'));
        if (!onHandle && !dragging) return;
        window.__JX31_RESIZE_TRACE.push({
          type, target: describe(event.target), path: path.slice(0,8).map(describe),
          panelType: (panel || dragging)?.dataset.type || null,
          panelClass: (panel || dragging)?.className || null,
          panelRect: (panel || dragging)?.getBoundingClientRect().toJSON() || null,
          pointerId: event.pointerId ?? null, button: event.button ?? null,
          clientX: event.clientX, clientY: event.clientY,
          geometry: localStorage.getItem('jarvis_x_v31_panel_geometry')
        });
      }, true);
    }
  });
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2 + 45, handle.y + handle.height / 2 + 30);
  await page.mouse.up();
  console.log('JX31_RESIZE_DIAGNOSTIC ' + JSON.stringify(await page.evaluate(() => ({
    trace: window.__JX31_RESIZE_TRACE,
    stored: localStorage.getItem('jarvis_x_v31_panel_geometry'),
    panel: (() => { const p=document.querySelector('.v29-panel[data-type="governance"]'); return p ? {
      className:p.className, style:p.getAttribute('style'), rect:p.getBoundingClientRect().toJSON(),
      resize:p.querySelector('.jx-v31-resize')?.getBoundingClientRect().toJSON()
    } : null; })()
  }))));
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
