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


test('RED-5: STOP aborts a live operation and returns the controller to NORMAL', async () => {
  const vm = await import('node:vm');
  const listeners = new Map();
  const attributes = new Map();
  const classes = new Set();
  const makeClassList = () => ({
    add: name => classes.add(name),
    remove: name => classes.delete(name),
    contains: name => classes.has(name),
    toggle: (name, force) => {
      const next = force === undefined ? !classes.has(name) : Boolean(force);
      if (next) classes.add(name); else classes.delete(name);
      return next;
    }
  });
  const makeButton = () => {
    const handlers = new Map();
    return {
      textContent: '',
      classList: makeClassList(),
      setAttribute: (key, value) => attributes.set(key, String(value)),
      addEventListener: (type, callback) => handlers.set(type, callback),
      click: () => handlers.get('click')?.({ type: 'click' })
    };
  };
  const lockButton = makeButton();
  const stopButton = makeButton();
  const status = { textContent: '' };
  const shell = { classList: makeClassList() };
  const documentListeners = new Map();
  const windowListeners = new Map();
  const document = {
    body: { classList: { contains: () => false } },
    activeElement: null,
    querySelector: selector => ({
      '.shell, .jx-spatial-observatory': shell,
      '#jx-lock-in': lockButton,
      '#jx-stop': stopButton,
      '#jx-lock-status': status
    })[selector] || null,
    querySelectorAll: () => [],
    addEventListener: (type, callback) => documentListeners.set(type, callback)
  };
  class TestCustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  }
  const window = {
    addEventListener: (type, callback) => {
      const group = windowListeners.get(type) || [];
      group.push(callback);
      windowListeners.set(type, group);
    },
    dispatchEvent: event => {
      for (const callback of windowListeners.get(event.type) || []) callback(event);
      return true;
    }
  };
  const source = module.replace(/^import\\s+\\{\\s*selectPanel\\s*\\}\\s+from\\s+["'][^"']+["'];?\\s*/m, '');
  vm.runInNewContext(source, { document, window, AbortController, CustomEvent: TestCustomEvent, Boolean, String });
  const controller = new AbortController();
  window.jxRegisterAbortController(controller);
  assert.equal(controller.signal.aborted, false);
  stopButton.click();
  assert.equal(controller.signal.aborted, true);
  assert.equal(attributes.get('aria-pressed'), 'false');
  assert.equal(shell.classList.contains('jx-lock-in'), false);
  assert.match(status.textContent, /^NORMAL · STOP acknowledged/);
});
