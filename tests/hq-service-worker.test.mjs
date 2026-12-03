import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function loadWorker({ fetchImpl = async () => ({ ok: true, type: "basic", status: 200, clone: () => ({}) }), cachePutImpl, cacheMatchImpl, cacheAddAllImpl, cacheAddImpl } = {}) {
  const source = await readFile(path.join(root, "hq/sw.js"), "utf8");
  const listeners = new Map();
  const cacheCalls = [];
  const lifecycleCalls = [];
  const cache = {
    addAll: cacheAddAllImpl ? cacheAddAllImpl : async function (assets) { lifecycleCalls.push(["addAll", assets]); },
    add: cacheAddImpl ? cacheAddImpl : async function (asset) { lifecycleCalls.push(["add", asset]); },
    put: cachePutImpl ? cachePutImpl : async function (...args) { cacheCalls.push(["put", ...args]); },
    match: async () => undefined,
  };
  const caches = {
    open: async () => cache,
    keys: async () => ["jarvis-x-hq-shell-v21", "jarvis-x-hq-shell-v22", "jarvis-x-hq-shell-v23", "jarvis-x-hq-shell-v24", "jarvis-x-hq-shell-v25", "jarvis-x-hq-shell-v64", "jarvis-x-hq-shell-v65", "jarvis-x-hq-shell-v66", "jarvis-x-hq-shell-v67", "jarvis-x-hq-shell-v68", "jarvis-x-hq-shell-v69", "jarvis-x-hq-shell-v70", "jarvis-x-hq-shell-v71", "unrelated-cache"],
    delete: async (key) => { cacheCalls.push(["delete", key]); return true; },
    match: cacheMatchImpl ? cacheMatchImpl : async function (key) { return key === "./index.html" ? new Response("cached shell", { status: 200 }) : undefined; },
  };
  const self = {
    location: { href: "https://example.test/JARVIS-X/hq/sw.js", origin: "https://example.test" },
    clients: { claim: async () => lifecycleCalls.push(["claim"]) },
    skipWaiting: async () => lifecycleCalls.push(["skipWaiting"]),
    addEventListener: (name, handler) => listeners.set(name, handler),
  };
  vm.runInNewContext(source, {
    self, caches, fetch: fetchImpl, URL, Response, Promise, Set,
  }, { filename: "hq/sw.js" });
  return { listeners, cacheCalls, lifecycleCalls };
}

test("service worker ignores mutations, cross-origin requests, and non-shell assets", async () => {
  const { listeners } = await loadWorker();
  let responseCalls = 0;
  const fire = (request) => listeners.get("fetch")({
    request,
    respondWith() { responseCalls += 1; },
  });
  fire({ method: "POST", url: "https://example.test/JARVIS-X/hq/index.html", mode: "cors" });
  fire({ method: "GET", url: "https://other.test/secret", mode: "cors" });
  fire({ method: "GET", url: "https://example.test/JARVIS-X/hq/not-in-shell.js", mode: "cors" });
  assert.equal(responseCalls, 0);
});

test("service worker serves cached shell navigation when network fails", async () => {
  const { listeners } = await loadWorker({
    fetchImpl: async () => { throw new Error("offline"); },
    cacheMatchImpl: async (key) => {
      const url = typeof key === "string" ? key : key?.url || "";
      return url.endsWith("/index.html") ? new Response("cached shell", { status: 200 }) : undefined;
    },
  });
  let responsePromise;
  listeners.get("fetch")({
    request: { method: "GET", url: "https://example.test/JARVIS-X/hq/index.html", mode: "navigate" },
    respondWith(promise) { responsePromise = promise; },
  });
  assert.ok(responsePromise instanceof Promise || typeof responsePromise?.then === "function");
  const response = await responsePromise;
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "cached shell");
});

test("service worker caches successful same-origin shell assets only", async () => {
  const { listeners, cacheCalls } = await loadWorker();
  let responsePromise;
  listeners.get("fetch")({
    request: { method: "GET", url: "https://example.test/JARVIS-X/hq/icon.svg", mode: "cors" },
    respondWith(promise) { responsePromise = promise; },
  });
  const response = await responsePromise;
  assert.equal(response.status, 200);
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(cacheCalls.some((call) => call[0] === "put"));
});


test("service worker still activates when an optional generated asset is missing", async () => {
  const { listeners, lifecycleCalls } = await loadWorker({
    cacheAddImpl: async (asset) => {
      lifecycleCalls.push(["add", asset]);
      if (asset === "./local-chat-engine.bundle.js") throw new Error("optional generated bundle missing");
    },
  });
  let installPromise;
  listeners.get("install")({ waitUntil(promise) { installPromise = promise; } });
  await installPromise;
  assert.ok(lifecycleCalls.some((call) => call[0] === "addAll" && call[1].includes("./index.html")));
  assert.ok(lifecycleCalls.some((call) => call[0] === "skipWaiting"));
});

test("service worker precaches the app shell and activates without deleting unrelated caches", async () => {
  const { listeners, cacheCalls, lifecycleCalls } = await loadWorker();
  let installPromise;
  listeners.get("install")({ waitUntil(promise) { installPromise = promise; } });
  await installPromise;
  assert.ok(lifecycleCalls.some((call) => call[0] === "addAll" && call[1].includes("./index.html")));
  assert.ok(lifecycleCalls.some((call) => call[0] === "add" && call[1] === "./mission-control.html"), "Mission Control must be precached");
  assert.ok(lifecycleCalls.some((call) => call[0] === "add" && call[1] === "./spatial-mode.js"), "shared v28 mode/audio module must be precached");
  assert.ok(lifecycleCalls.some((call) => call[0] === "add" && call[1] === "./spatial-mode.css"), "shared v28 mode styles must be precached");
  assert.ok(lifecycleCalls.some((call) => call[0] === "add" && call[1] === "./audio-full-duplex.js"), "P4 voice runtime must be precached");
  assert.ok(lifecycleCalls.some((call) => call[0] === "add" && call[1] === "./audio-session.mjs"), "P4 audio state controller must be precached");
  assert.ok(lifecycleCalls.some((call) => call[0] === "add" && call[1] === "./local-chat-v34.css"), "Local Chat v37 scroll styles must be precached");
  assert.match(await readFile(path.join(root, "hq/sw.js"), "utf8"), /jarvis-x-hq-shell-v73/);
  assert.ok(lifecycleCalls.some((call) => call[0] === "add" && call[1] === "./local-chat-engine.js"), "v47 local engine source must be precached");
  assert.ok(lifecycleCalls.some((call) => call[0] === "add" && String(call[1]).startsWith("./local-chat-sw-register.js")), "v53 local chat must precache service-worker registration");
  const precache = lifecycleCalls.find((call) => call[0] === "addAll")?.[1] ?? [];
  for (const asset of ["./artifact-studio.html", "./artifact-studio.css", "./artifact-studio.mjs", "./artifact-save-controller.mjs", "./artifact-library.mjs", "./offline-sync-queue.mjs", "./crdt-lww-set.mjs", "./l3-evolution-gate.mjs"]) {
    assert.ok(precache.includes(asset), "Artifact Studio must be in the required precache: " + asset);
  }
  assert.equal(new Set(precache).size, precache.length, "precache asset URLs must be unique or Cache.addAll can reject installation");
  assert.ok(lifecycleCalls.some((call) => call[0] === "skipWaiting"));

  let activatePromise;
  listeners.get("activate")({ waitUntil(promise) { activatePromise = promise; } });
  await activatePromise;
  assert.ok(cacheCalls.some((call) => call[0] === "delete" && call[1] === "jarvis-x-hq-shell-v21"));
  assert.ok(cacheCalls.some((call) => call[0] === "delete" && call[1] === "jarvis-x-hq-shell-v22"));
  assert.ok(cacheCalls.some((call) => call[0] === "delete" && call[1] === "jarvis-x-hq-shell-v23"), "previous v23 cache must be retired");
  assert.ok(cacheCalls.some((call) => call[0] === "delete" && call[1] === "jarvis-x-hq-shell-v24"), "previous v24 cache must be retired");
  assert.ok(cacheCalls.some((call) => call[0] === "delete" && call[1] === "jarvis-x-hq-shell-v64"), "previous active v64 cache must be retired");
  assert.ok(cacheCalls.some((call) => call[0] === "delete" && call[1] === "jarvis-x-hq-shell-v65"), "previous v65 cache must be retired");
  assert.ok(cacheCalls.some((call) => call[0] === "delete" && call[1] === "jarvis-x-hq-shell-v66"), "previous active v66 cache must be retired after v68 activates");
  assert.ok(cacheCalls.some((call) => call[0] === "delete" && call[1] === "jarvis-x-hq-shell-v67"), "previous v67 cache must be retired after v69 activates");
  assert.ok(cacheCalls.some((call) => call[0] === "delete" && call[1] === "jarvis-x-hq-shell-v68"), "previous v68 cache must be retired after v69 activates");
  assert.ok(cacheCalls.some((call) => call[0] === "delete" && call[1] === "jarvis-x-hq-shell-v69"), "previous v69 cache must remain retired after v71 activates");
  assert.ok(cacheCalls.some((call) => call[0] === "delete" && call[1] === "jarvis-x-hq-shell-v70"), "previous v70 cache must be retired");
  assert.ok(cacheCalls.some((call) => call[0] === "delete" && call[1] === "jarvis-x-hq-shell-v71"), "previous v71 cache must be retired after v72 activates");
  assert.ok(!cacheCalls.some((call) => call[0] === "delete" && call[1] === "jarvis-x-hq-shell-v25"), "explicitly retained v25 cache must remain available during migration");
  assert.ok(!cacheCalls.some((call) => call[0] === "delete" && call[1] === "unrelated-cache"));
  assert.ok(lifecycleCalls.some((call) => call[0] === "claim"));
});


test("cache quota failure does not break a successful online shell response", async () => {
  const networkResponse = { ok: true, type: "basic", status: 200, clone: () => ({ marker: "copy" }) };
  const { listeners } = await loadWorker({
    fetchImpl: async () => networkResponse,
    cachePutImpl: async () => { throw new Error("quota exceeded"); },
  });
  let responsePromise;
  listeners.get("fetch")({
    request: { method: "GET", url: "https://example.test/JARVIS-X/hq/icon.svg", mode: "cors" },
    respondWith(promise) { responsePromise = promise; },
  });
  const response = await responsePromise;
  assert.equal(response, networkResponse);
});


test("failed shell precache does not mark installation successful", async () => {
  const { listeners, lifecycleCalls } = await loadWorker({
    cacheAddAllImpl: async () => { throw new Error("offline during install"); },
  });
  let installPromise;
  listeners.get("install")({ waitUntil(promise) { installPromise = promise; } });
  await assert.rejects(installPromise, /offline during install/);
  assert.ok(!lifecycleCalls.some((call) => call[0] === "skipWaiting"));
});

test("offline navigation returns an explicit network error when the shell is missing", async () => {
  const { listeners } = await loadWorker({
    fetchImpl: async () => { throw new Error("offline"); },
    cacheMatchImpl: async () => undefined,
  });
  let responsePromise;
  listeners.get("fetch")({
    request: { method: "GET", url: "https://example.test/JARVIS-X/hq/index.html", mode: "navigate" },
    respondWith(promise) { responsePromise = promise; },
  });
  const response = await responsePromise;
  assert.equal(response.type, "error");
});


test("offline Mission Control navigation serves the cached Mission Control page", async () => {
  const { listeners } = await loadWorker({
    fetchImpl: async () => { throw new Error("offline"); },
    cacheMatchImpl: async (key) => {
      if (typeof key === "object" && key.url.endsWith("/mission-control.html")) {
        return new Response("cached Mission Control", { status: 200 });
      }
      return undefined;
    },
  });
  let responsePromise;
  listeners.get("fetch")({
    request: { method: "GET", url: "https://example.test/JARVIS-X/hq/mission-control.html", mode: "navigate" },
    respondWith(promise) { responsePromise = promise; },
  });
  const response = await responsePromise;
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "cached Mission Control");
});


test("offline Local Chat navigation never falls back to the HQ homepage", async () => {
  const { listeners } = await loadWorker({
    fetchImpl: async () => { throw new Error("offline"); },
    cacheMatchImpl: async (key) => {
      const url = typeof key === "string" ? key : key?.url || "";
      if (url.endsWith("/index.html")) return new Response("HQ homepage", { status: 200 });
      return undefined;
    },
  });
  let responsePromise;
  listeners.get("fetch")({
    request: { method: "GET", url: "https://example.test/JARVIS-X/hq/local-chat.html", mode: "navigate" },
    respondWith(promise) { responsePromise = promise; },
  });
  const response = await responsePromise;
  assert.equal(response.type, "error");
});

test("service worker precaches the behavioral adaptation controller offline", async () => {
  const { listeners, lifecycleCalls } = await loadWorker();
  let installPromise;
  listeners.get("install")({ waitUntil(promise) { installPromise = promise; } });
  await installPromise;
  assert.ok(lifecycleCalls.some((call) => call[0] === "add" && call[1] === "./behavioral-adaptation.mjs"));
  assert.ok(lifecycleCalls.some((call) => call[0] === "add" && call[1] === "./behavioral-engine.mjs"));
  assert.match(await readFile(path.join(root, "hq/sw.js"), "utf8"), /const CACHE = 'jarvis-x-hq-shell-v73'/);
});


test("service worker precaches native Observatory modules and STOP controllers", async () => {
  const { listeners, lifecycleCalls } = await loadWorker();
  let installPromise;
  listeners.get("install")({ waitUntil(promise) { installPromise = promise; } });
  await installPromise;
  const cached = lifecycleCalls.filter(call => call[0] === "add").map(call => call[1]);
  for (const asset of [
    "./lock-in.mjs", "./pronote-ipad-bridge.js", "./clicky-panel.mjs", "./workspace-calendar.js",
    "./observatory-embed.js", "./observatory-embed.css", "./observatory.html", "./observatory-auth.js",
    "./observatory-v29.js", "./spatial-liquid-hud.css", "./local-chat.html", "./local-chat-v42.js", "./local-chat-engine.js",
    "./rich-chat-studio.mjs", "./rich-chat-studio.css", "./v46-apex.js?v=53", "./v46-apex.css?v=54"
  ]) assert.ok(cached.includes(asset), asset + " must be precached");
  assert.match(await readFile(path.join(root, "hq/sw.js"), "utf8"), /jarvis-x-hq-shell-v73/);
});
