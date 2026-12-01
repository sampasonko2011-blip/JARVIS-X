import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("AXION identity is consistent across Cloud, local inference, and cognitive routing", async () => {
  const [gateway, engine, brain, apex, shell, hqClient, legacyApp] = await Promise.all([
    read("../supabase/functions/hq-gateway-v12/index.ts"),
    read("../hq/local-chat-engine.js"),
    read("../hq/jarvis-brain-v36.js"),
    read("../hq/v46-apex.js"),
    read("../hq/local-chat-v42.js"),
    read("../hq/hq.js"),
    read("../hq/app.js")
  ]);
  assert.match(gateway, /You are AXION, Samy\x27s unified cognitive system and personal cockpit/);
  assert.match(gateway, /executive_identity: "AXION"/);
  assert.match(engine, /IDENTITÉ EXÉCUTIVE — AXION/);
  assert.match(engine, /cockpit personnel de Samy/);
  assert.doesNotMatch(engine, /cohérente, cohérente/);
  assert.match(brain, /cockpit personnel de Samy/);
  assert.match(apex, /Tu es AXION\./);
  assert.match(shell, /AXION M1 \/ CLOUD/);
  assert.match(brain, /jarvis_x_local_vault/);
  assert.match(brain, /jarvis_x_custom_agents/);
  assert.match(apex, /identity=jarvis-x/);
  assert.match(apex, /executive_identity: "jarvis-x"/);
  assert.match(hqClient, /health\.executiveIdentity!==\x27AXION\x27/);
  assert.match(hqClient, /executive_identity:\x27jarvis-x\x27/);
  assert.match(legacyApp, /AXION/);
});

test("AXION visual identity is branded without changing technical storage and route contracts", async () => {
  const [observatory, localChat, manifest, worker, root, pages, router] = await Promise.all([
    read("../hq/observatory.html"),
    read("../hq/local-chat.html"),
    read("../hq/manifest.webmanifest"),
    read("../hq/sw.js"),
    read("../hq/index.html"),
    read("../.github/workflows/deploy-hq-pages.yml"),
    read("../hq/observatory-v29.js")
  ]);
  const parsed = JSON.parse(manifest);
  assert.match(observatory, /<title>AXION · Spatial Observatory<\/title>/);
  assert.match(observatory, /AXION CORE/);
  assert.match(localChat, /<title>AXION · Local chat<\/title>/);
  assert.equal(parsed.name, "AXION HQ");
  assert.equal(parsed.short_name, "AXION");
  assert.match(worker, /jarvis-x-hq-shell-v71/);
  assert.match(worker, /\.\/p5-console\.mjs/);
  assert.match(worker, /\.\/offline-sync-queue\.mjs/);
  assert.match(root, /<title>AXION HQ<\/title>/);
  assert.match(pages, /<title>AXION · Spatial Observatory<\/title>/);
  for (const key of ["jarvis_x_v29_panels", "jarvis_x_v29_positions", "jarvis_x_custom_agents", "jarvis_x_local_vault"]) {
    assert.ok(router.includes(key) || root.includes(key) || localChat.includes(key), "legacy storage key must remain: " + key);
  }
  for (const route of ["chat", "clicky", "image", "pronote", "perception", "artifact", "memory", "governance"]) {
    assert.ok(router.includes(route), "workspace route must remain: " + route);
  }
});

test("AXION P5 verification is local encrypted storage and explicitly does not write to XMemo", async () => {
  const [queue, consoleSource, html, tests] = await Promise.all([
    read("../hq/offline-sync-queue.mjs"),
    read("../hq/p5-console.mjs"),
    read("../hq/index.html"),
    read("../tests/p5-offline-queue-contract.test.mjs")
  ]);
  assert.match(queue, /localOnly = false/);
  assert.match(queue, /status: localOnly \? "local_only" : "pending"/);
  assert.match(queue, /async putLocalRecord/);
  assert.match(queue, /async getLocalRecord/);
  assert.match(queue, /AES-GCM/);
  assert.match(consoleSource, /AXION_ROOT_IDENTITY/);
  assert.match(consoleSource, /getLocalRecord\("axion.root.v1"\)/);
  assert.match(consoleSource, /XMemo remote sync was NOT performed/);
  assert.match(html, /p5-axion-identity-verify/);
  assert.match(tests, /never be sent by the XMemo flush path/);
});

test("AXION branding preserves strict zero-cost fail-closed and one-shot Cloud consent", async () => {
  const [gateway, apex] = await Promise.all([
    read("../supabase/functions/hq-gateway-v12/index.ts"),
    read("../hq/v46-apex.js")
  ]);
  assert.match(gateway, /resolveFreeTierPolicy/);
  assert.match(gateway, /strictBudgetStatus\.killSwitchEnabled/);
  assert.match(gateway, /body\.liveConsent !== true/);
  assert.match(apex, /liveConsent: state\.cloudConsent === true/);
  assert.match(apex, /cloudConsent\.checked = false/);
  assert.match(apex, /state\.cloudConsent = false/);
});
