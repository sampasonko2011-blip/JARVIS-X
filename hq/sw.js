// Historical shell namespaces retained for controlled cache migration.
// Historical shell namespaces: jarvis-x-hq-shell-v57, v58 and v60.
const CACHE = 'jarvis-x-hq-shell-v73';
const SHELL = ['./lock-in.mjs', './pronote-ipad-bridge.js', './clicky-panel.mjs', './workspace-calendar.js', './observatory-embed.js', './observatory-embed.css', './index.html', './hq.css', './hq.js', './cloud-local-fallback.bundle.js', './artifact-sandbox.html', './artifact-studio.html', './artifact-studio.css', './artifact-studio.mjs', './artifact-save-controller.mjs', './artifact-library.mjs', './behavioral-adaptation.mjs', './behavioral-engine.mjs', './neural-observatory.css', './neural-observatory.js', './conversation-experience.css', './conversation-experience.js', './audio-full-duplex.css', './audio-full-duplex.js', './audio-session.mjs', './p4-perception.mjs', './p4-perception.bundle.mjs', './pdf.worker.bundle.mjs', './p4-perception.css', './p5-console.mjs', './offline-sync-queue.mjs', './crdt-lww-set.mjs', './l3-evolution-gate.mjs', './arrival-experience.css', './arrival-experience.js', './observatory-premium.css', './kardashev-hud.css', './kardashev-engine.js', './observatory.html', './observatory.css', './spatial-liquid-hud.css', './observatory.js', './observatory-auth.js', './observatory-v29.js', './interstellar-v30.css', './interstellar-v30.js', './interstellar-v31.css', './observatory-v31.js', './observatory-v32.js', './interstellar-v32.css', './spatial-mode.js', './spatial-mode.css', './mission-control.html', './mission-control.js', './forge.js', './manifest.webmanifest' , './icon.svg', './local-chat-preflight.html', './local-chat-preflight.js', './local-chat.html', './local-chat-sw-register.js?v=53', './local-chat-v33.css', './local-chat-v33.js', './local-chat-v34.css', './local-chat-v34.js', './local-chat-v35.css', './local-chat-v35.js', './local-chat-v38.css', './local-chat-v38.js', './local-chat-v42.css', './local-chat-v42.js', './local-chat-engine.bundle.js?v=54', './local-chat-engine.js', './local-memory-bridge.js', './cognitive-policy.js', './p4-local-benchmark.mjs', './rich-chat-studio.mjs', './rich-chat-studio.css', './jarvis-brain-v36.js', './v46-apex.js?v=53', './v46-apex.css?v=54', './v54-harmony-core.js', './v54-harmony.css', './v54-observatory.js'];
const REQUIRED_SHELL = ['./index.html', './hq.css', './hq.js', './artifact-sandbox.html', './artifact-studio.html', './artifact-studio.css', './artifact-studio.mjs', './artifact-save-controller.mjs', './artifact-library.mjs', './offline-sync-queue.mjs', './crdt-lww-set.mjs', './l3-evolution-gate.mjs'];
const OPTIONAL_SHELL = SHELL.filter((asset) => !REQUIRED_SHELL.includes(asset));


self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      // Core HQ assets are required for a valid shell. Optional modules may be
      // generated at build time or temporarily absent; one missing module must
      // not prevent the worker from controlling the online app.
      await cache.addAll(REQUIRED_SHELL);
      await Promise.all(OPTIONAL_SHELL.map(async (asset) => {
        try { await cache.add(asset); } catch { /* Optional asset: fetch on demand when online. */ }
      }));
      await self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith('jarvis-x-hq-shell-') && key !== CACHE && key !== 'jarvis-x-hq-shell-v25')
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never turn arbitrary missing routes or backend responses into cached app HTML.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        // Serve only the exact requested page from cache. Falling back to index.html
        // makes missing/offline routes look like successful redirects to HQ and
        // hides the actual navigation failure (notably for Local Chat).
        const cached = await caches.match(request);
        return cached || Response.error();
      })
    );
    return;
  }

  const shellUrl = new URL('./', self.location.href);
  const allowed = new Set(SHELL.map((asset) => new URL(asset, shellUrl).href));
  if (!allowed.has(url.href)) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (!response.ok || response.type !== 'basic') return response;
        // Complete the cache write before resolving the response. Fire-and-forget
        // cache writes can be interrupted when the browser terminates the worker.
        return caches.open(CACHE)
          .then((cache) => cache.put(request, response.clone()))
          .catch(() => undefined) // Cache quota/storage failure must not break online navigation.
          .then(() => response);
      });
    })
  );
});
