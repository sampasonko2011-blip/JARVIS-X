import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createCloudLocalFallback, DEFAULT_LOCAL_FALLBACK_MODEL } from "../hq/cloud-local-fallback-core.mjs";

const modelList = [{ model_id: DEFAULT_LOCAL_FALLBACK_MODEL }];

test("local fallback is disabled by default and cannot initialize before explicit opt-in", async () => {
  let calls = 0;
  const fallback = createCloudLocalFallback({
    createEngine: async () => { calls++; return {}; },
    modelList,
    navigatorRef: { gpu: { requestAdapter: async () => ({}) } },
    secureContext: true,
  });
  assert.equal(fallback.isEnabled(), false);
  await assert.rejects(() => fallback.prepare(), /local_fallback_not_enabled/);
  assert.equal(calls, 0);
});

test("explicit opt-in initializes only the fixed model from the installed WebLLM catalog", async () => {
  let observedModel = null;
  const fallback = createCloudLocalFallback({
    createEngine: async (modelId) => { observedModel = modelId; return { chat: { completions: { create: async () => ({ choices: [{ message: { content: "Local answer" } }] }) } } }; },
    modelList,
    navigatorRef: { gpu: { requestAdapter: async () => ({ limits: { maxBufferSize: 1 } }) } },
    secureContext: true,
  });
  fallback.setEnabled(true);
  await fallback.prepare();
  assert.equal(fallback.isReady(), true);
  assert.equal(observedModel, DEFAULT_LOCAL_FALLBACK_MODEL);
  const result = await fallback.generate("What is 2 + 2?", [{ role: "user", content: "Earlier context" }]);
  assert.equal(result.text, "Local answer");
  assert.equal(result.backend, "LOCAL_WEBLLM");
  assert.equal(result.modelId, DEFAULT_LOCAL_FALLBACK_MODEL);
});

test("fallback refuses insecure contexts, missing WebGPU, and unlisted models", async () => {
  const base = { createEngine: async () => ({}), modelList };
  const insecure = createCloudLocalFallback({ ...base, secureContext: false, navigatorRef: { gpu: { requestAdapter: async () => ({}) } } });
  insecure.setEnabled(true);
  await assert.rejects(() => insecure.prepare(), /webgpu_unavailable/);
  const noGpu = createCloudLocalFallback({ ...base, secureContext: true, navigatorRef: {} });
  noGpu.setEnabled(true);
  await assert.rejects(() => noGpu.prepare(), /webgpu_unavailable/);
  const absentModel = createCloudLocalFallback({ ...base, modelList: [], secureContext: true, navigatorRef: { gpu: { requestAdapter: async () => ({}) } } });
  absentModel.setEnabled(true);
  await assert.rejects(() => absentModel.prepare(), /local_fallback_model_not_in_installed_catalog/);
});

test("fallback rejects invalid prompts and does not claim remote execution", async () => {
  const fallback = createCloudLocalFallback({
    createEngine: async () => ({ chat: { completions: { create: async () => ({ choices: [{ message: { content: "Local only" } }] }) } } }),
    modelList,
    navigatorRef: { gpu: { requestAdapter: async () => ({}) } },
    secureContext: true,
  });
  fallback.setEnabled(true);
  await assert.rejects(() => fallback.generate(" "), /local_fallback_prompt_invalid/);
  const result = await fallback.generate("Explain a triangle.");
  assert.equal(result.backend, "LOCAL_WEBLLM");
  assert.equal(result.text, "Local only");
});

test("HQ fallback requires explicit opt-in and only runs before a Cloud request is sent", async () => {
  const client = await readFile(new URL("../hq/hq.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../hq/index.html", import.meta.url), "utf8");
  const studio = await readFile(new URL("../hq/rich-chat-studio.mjs", import.meta.url), "utf8");
  const packageJson = await readFile(new URL("../package.json", import.meta.url), "utf8");
  const serviceWorker = await readFile(new URL("../hq/sw.js", import.meta.url), "utf8");
  assert.match(html, /id="chat-local-fallback-consent" type="checkbox"/);
  assert.match(html, /downloads a small model; runs on this device/);
  assert.match(client, /async function runLocalFallback/);
  assert.match(client, /window\.addEventListener\('offline'/);
  assert.match(client, /reason:'NETWORK_OFFLINE'/);
  assert.match(client, /window\.addEventListener\('online'/);
  assert.match(client, /checkChatGateway\(\)\.catch\(\{\}\)/);
  assert.match(client, /if\(!navigator\.onLine\)/);
  assert.match(client, /executionMode==='live'&&await runLocalFallback\(message\)/);
  assert.match(client, /if\(await runLocalFallback\(message\)\)return/);
  const catchStart = client.indexOf("catch(error){userMessage.delivery=");
  const finallyStart = client.indexOf("finally{clearTimeout(timeout)", catchStart);
  const uncertainDelivery = client.slice(catchStart, finallyStart);
  assert.ok(uncertainDelivery.length > 0);
  assert.doesNotMatch(uncertainDelivery, /runLocalFallback/);
  assert.match(studio, /LOCAL WEBLLM ACTIVE · DEVICE ONLY · CLOUD NOT USED/);
  assert.match(packageJson, /build:cloud-local-fallback/);
  assert.match(serviceWorker, /cloud-local-fallback\.bundle\.js/);
});
