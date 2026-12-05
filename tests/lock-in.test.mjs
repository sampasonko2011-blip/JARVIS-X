import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, css, module, hq, observatory, localChat, localEngine, localBundle, embed, pronoteBridge, memoryBridge] = await Promise.all([
  readFile(new URL('../hq/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../hq/hq.css', import.meta.url), 'utf8'),
  readFile(new URL('../hq/lock-in.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../hq/hq.js', import.meta.url), 'utf8'),
  readFile(new URL('../hq/observatory.html', import.meta.url), 'utf8'),
  readFile(new URL('../hq/local-chat.html', import.meta.url), 'utf8'),
  readFile(new URL('../hq/local-chat-engine.js', import.meta.url), 'utf8'),
  readFile(new URL('../hq/local-chat-engine.bundle.js', import.meta.url), 'utf8'),
  readFile(new URL('../hq/observatory-embed.js', import.meta.url), 'utf8'),
  readFile(new URL('../hq/pronote-ipad-bridge.js', import.meta.url), 'utf8'),
  readFile(new URL('../hq/local-memory-bridge.js', import.meta.url), 'utf8'),
]);

test('LOCK IN and STOP controls are present and the controller is loaded', () => {
  assert.ok(html.includes('id="jx-lock-in"'));
  assert.ok(html.includes('id="jx-stop"'));
  assert.ok(html.includes('src="./lock-in.mjs"'));
});

test('LOCK IN isolates the active view and keeps inputs touch-sized', () => {
  assert.ok(module.includes('jx-lock-in'));
  assert.ok(module.includes('visibleView()'));
  assert.ok(module.includes('addEventListener("pointerdown"'));
  assert.ok(module.includes('addEventListener("keydown"'));
  assert.ok(module.includes('Boolean(navigator.userActivation?.isActive)'));
  assert.ok(!module.includes('document.activeElement?.closest?.("#v29-panels .v29-panel")'));
  assert.ok(css.includes('overflow:auto;overscroll-behavior:contain'));
  assert.ok(css.includes('min-height:48px'));
  assert.ok(css.includes('width:100%'));
});

test('STOP aborts registered chat requests and returns the controller to NORMAL', () => {
  assert.ok(module.includes('window.jxAbortAll("JX_STOP")'));
  assert.ok(module.includes('window.addEventListener("jx:stop"'));
  assert.ok(module.includes('setMode(false)'));
  assert.ok(hq.includes('window.jxRegisterAbortController?.(controller)'));
  assert.ok(hq.includes('releaseStop?.()'));
});


test('Spatial Observatory exposes LOCK IN, STOP and BehavioralEngine controls', () => {
  assert.ok(observatory.includes('id="jx-lock-in"'));
  assert.ok(observatory.includes('id="jx-stop"'));
  assert.ok(observatory.includes('src="./behavioral-adaptation.mjs"'));
  assert.ok(observatory.includes('data-jx-user-state="focus"'));
  assert.ok(module.includes('document.querySelector(".shell, .jx-spatial-observatory")'));
});

test('STOP propagates to embedded local chat and requests WebLLM interruption', () => {
  assert.ok(localChat.includes('src="./lock-in.mjs"'));
  assert.ok(module.includes('postMessage({ type: "jx:stop"'));
  assert.ok(module.includes('event.data?.type !== "jx:stop"'));
  assert.ok(pronoteBridge.includes('window.jxRegisterAbortController?.(controller)'));
  assert.ok(memoryBridge.includes('globalThis.jxRegisterAbortController?.(controller)'));
  assert.ok(localEngine.includes('engine?.interruptGenerate?.()'));
  assert.ok(localEngine.includes('if (stopRequested) break;'));
  assert.ok(localEngine.includes('finishStopped'));
  assert.ok(localBundle.includes('interruptGenerate'), 'the deployed WebLLM bundle must include STOP support');
});

test('PRONOTE workload snapshots cross the same-origin embedded workspace bridge', () => {
  assert.ok(observatory.includes('data-v29-add="pronote"'));
  assert.ok(observatory.includes('data-v29-add="clicky"'));
  assert.ok(embed.includes('window.parent.postMessage({ type: "jx:workload-snapshot"'));
  assert.ok(embed.includes('event.source'));
});
