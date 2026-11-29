import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { invokeProviderCascade, listProviderConfiguration, PROVIDER_IDS } from "../supabase/functions/hq-gateway-v12/provider-cascade.mjs";

const allEnv = {
  JX_ENABLE_PROVIDER_CASCADE: "true",
  JX_PROVIDER_GEMINI_ENABLED: "true",
  GEMINI_API_KEY: "test-gemini",
  JX_PROVIDER_NVIDIA_ENABLED: "true",
  NVIDIA_API_KEY: "test-nvidia",
  JX_PROVIDER_OPENROUTER_ENABLED: "true",
  OPENROUTER_API_KEY: "test-openrouter",
};

const ok = (model = "gemini-2.5-flash", message = { role: "assistant", content: "Verified fixture response" }) => ({
  ok: true,
  status: 200,
  json: async () => ({ id: "fixture", model, choices: [{ message }] }),
});

test("provider cascade is opt-in globally and per provider; keys alone do not activate routing", () => {
  assert.deepEqual(listProviderConfiguration({ ...allEnv, JX_ENABLE_PROVIDER_CASCADE: "false" }), []);
  const keysOnly = Object.fromEntries(Object.entries(allEnv).filter(([key]) => key.endsWith("_API_KEY") || key === "GITHUB_TOKEN"));
  assert.deepEqual(listProviderConfiguration(keysOnly), []);
  assert.equal(listProviderConfiguration(allEnv).length, 3);
  assert.deepEqual(PROVIDER_IDS, ["gemini", "nvidia", "openrouter"]);
  assert.equal(PROVIDER_IDS.includes("openrouter"), true);
});

test("provider order is deterministic and a successful first provider stops the cascade", async () => {
  const calls = [];
  const result = await invokeProviderCascade({
    input: [{ role: "user", content: "hello" }],
    instructions: "You are JARVIS-X.",
    env: allEnv,
    fetchImpl: async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body), authorization: init.headers.Authorization });
      return ok();
    },
  });
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /generativelanguage\.googleapis\.com/);
  assert.equal(calls[0].authorization, "Bearer test-gemini");
  assert.equal(result.provider, "gemini");
  assert.equal(result.response.status, "completed");
  assert.equal(result.response.output_text, "Verified fixture response");
  assert.equal(result.response.model, "gemini/gemini-2.5-flash");
});

test("HTTP 402 and 429 retry only across the three explicitly allowlisted providers", async () => {
  const statuses = [402, 429, 402];
  const urls = [];
  await assert.rejects(() => invokeProviderCascade({
    input: "hello",
    env: allEnv,
    fetchImpl: async (url) => {
      urls.push(url);
      const status = statuses.shift();
      return { ok: false, status, json: async () => ({}) };
    },
  }), /provider_cascade_exhausted_gemini:402,nvidia:429,openrouter:402/);
  assert.equal(urls.length, 3);
  assert.ok(urls[0].includes("generativelanguage.googleapis.com"));
  assert.ok(urls[1].includes("integrate.api.nvidia.com"));
  assert.ok(urls[2].includes("openrouter.ai"));
});

test("transport errors and server errors do not silently fan out to additional providers", async () => {
  let calls = 0;
  await assert.rejects(() => invokeProviderCascade({
    input: "hello",
    env: allEnv,
    fetchImpl: async () => { calls++; return { ok: false, status: 503 }; },
  }), /provider_http_503_gemini/);
  assert.equal(calls, 1);
  calls = 0;
  await assert.rejects(() => invokeProviderCascade({
    input: "hello",
    env: allEnv,
    fetchImpl: async () => { calls++; throw new Error("network details must not leak"); },
  }), /provider_transport_failed_gemini/);
  assert.equal(calls, 1);
});

test("Responses function tools and tool outputs are translated for chat-completions providers", async () => {
  let request;
  const result = await invokeProviderCascade({
    input: [
      { role: "user", content: "use tool" },
      { type: "function_call", call_id: "call-1", name: "lookup", arguments: JSON.stringify({ q: "x" }) },
      { type: "function_call_output", call_id: "call-1", output: JSON.stringify({ status: "succeeded" }) },
    ],
    tools: [{ type: "function", name: "lookup", description: "Lookup", parameters: { type: "object", properties: {} } }],
    env: allEnv,
    fetchImpl: async (_url, init) => {
      request = JSON.parse(init.body);
      return ok("gemini-2.5-flash", {
        role: "assistant",
        content: null,
        tool_calls: [{ id: "call-2", type: "function", function: { name: "lookup", arguments: JSON.stringify({ q: "y" }) } }],
      });
    },
  });
  assert.equal(request.messages[1].role, "assistant");
  assert.equal(request.messages[1].tool_calls[0].id, "call-1");
  assert.equal(request.messages[2].role, "tool");
  assert.equal(request.tools[0].function.name, "lookup");
  assert.equal(result.response.output[0].type, "function_call");
  assert.equal(result.response.output[0].call_id, "call-2");
});

test("provider errors never return credential values", async () => {
  await assert.rejects(() => invokeProviderCascade({
    input: "hello",
    env: allEnv,
    fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ error: "test-gemini" }) }),
  }), (error) => {
    assert.match(error.message, /provider_http_401_gemini/);
    assert.doesNotMatch(error.message, /test-gemini/);
    return true;
  });
});

test("Gemini rejects the legacy JARVIS_X secret alias", async () => {
  const env = { JX_ENABLE_PROVIDER_CASCADE: "true", JX_PROVIDER_GEMINI_ENABLED: "true", JARVIS_X_GEMINI_API_KEY: "fixture-alias" };
  let authorization = "";
  assert.deepEqual(listProviderConfiguration(env), []);
  await assert.rejects(() => invokeProviderCascade({ input: "hello", env, fetchImpl: async () => { throw new Error("must not be called"); } }), /provider_cascade_not_configured/);
  assert.deepEqual(listProviderConfiguration({ ...env, JX_ENABLE_PROVIDER_CASCADE: "false" }), []);
});


test("model overrides outside the source-controlled allowlist are never invoked", async () => {
  const invalidGemini = { ...allEnv, JX_GEMINI_MODEL: "gemini-2.5-pro" };
  assert.deepEqual(listProviderConfiguration(invalidGemini).map((item) => item.id), ["nvidia", "openrouter"]);
  const invalidNvidia = { ...allEnv, JX_NVIDIA_MODEL: "nvidia/unlisted-paid-model" };
  assert.deepEqual(listProviderConfiguration(invalidNvidia).map((item) => item.id), ["gemini", "openrouter"]);
  let calls = 0;
  const result = await invokeProviderCascade({
    input: "hello",
    env: invalidGemini,
    fetchImpl: async (url, init) => {
      calls++;
      assert.ok(url.includes("integrate.api.nvidia.com"));
      assert.equal(JSON.parse(init.body).model, "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning");
      return ok("nvidia/nemotron-3-nano-omni-30b-a3b-reasoning");
    },
  });
  assert.equal(result.provider, "nvidia");
  assert.equal(calls, 1);
  const invalidBoth = {
    ...invalidGemini,
    JX_NVIDIA_MODEL: "nvidia/unlisted-paid-model",
    JX_PROVIDER_NVIDIA_ENABLED: "false",
    JX_PROVIDER_OPENROUTER_ENABLED: "false",
  };
  assert.deepEqual(listProviderConfiguration(invalidBoth), []);
  await assert.rejects(() => invokeProviderCascade({ input: "hello", env: invalidBoth, fetchImpl: async () => { calls++; } }), /provider_cascade_not_configured/);
  assert.equal(calls, 1);
});

test("unlisted provider secrets and flags are ignored", () => {
  const env = { ...allEnv, JX_PROVIDER_OPENAI_ENABLED: "true", OPENAI_API_KEY: "test-openai", JX_PROVIDER_OPENROUTER_ENABLED: "true", OPENROUTER_API_KEY: "test-openrouter" };
  assert.deepEqual(listProviderConfiguration(env).map((item) => item.id), ["gemini", "nvidia", "openrouter"]);
  assert.deepEqual(PROVIDER_IDS, ["gemini", "nvidia", "openrouter"]);
});


test("NVIDIA NIM and OpenRouter free-only routes use fixed endpoints and model identities", async () => {
  const nvidiaEnv = {
    JX_ENABLE_PROVIDER_CASCADE: "true",
    JX_PROVIDER_NVIDIA_ENABLED: "true",
    NVIDIA_API_KEY: "test-nvidia",
  };
  const nvidiaConfig = listProviderConfiguration(nvidiaEnv);
  assert.deepEqual(nvidiaConfig.map((item) => item.model), ["nvidia/nemotron-3-nano-omni-30b-a3b-reasoning"]);
  let nvidiaRequest;
  const nvidia = await invokeProviderCascade({
    input: "hello",
    env: nvidiaEnv,
    fetchImpl: async (url, init) => {
      assert.equal(url, "https://integrate.api.nvidia.com/v1/chat/completions");
      nvidiaRequest = JSON.parse(init.body);
      return ok("nvidia/nemotron-3-nano-omni-30b-a3b-reasoning");
    },
  });
  assert.equal(nvidiaRequest.model, "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning");
  assert.equal(nvidia.provider, "nvidia");

  const openrouterEnv = {
    JX_ENABLE_PROVIDER_CASCADE: "true",
    JX_PROVIDER_OPENROUTER_ENABLED: "true",
    OPENROUTER_API_KEY: "test-openrouter",
  };
  let openrouterRequest;
  const openrouter = await invokeProviderCascade({
    input: "hello",
    env: openrouterEnv,
    fetchImpl: async (url, init) => {
      assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
      openrouterRequest = JSON.parse(init.body);
      return ok("meta-llama/llama-3.3-70b-instruct:free");
    },
  });
  assert.equal(openrouterRequest.model, "openrouter/free");
  assert.equal(openrouter.provider, "openrouter");
  await assert.rejects(() => invokeProviderCascade({
    input: "hello",
    env: openrouterEnv,
    fetchImpl: async () => ok("meta-llama/llama-3.3-70b-instruct"),
  }), /provider_model_not_allowlisted_openrouter/);
  assert.deepEqual(listProviderConfiguration({
    ...openrouterEnv,
    JX_OPENROUTER_MODEL: "anthropic/claude-paid",
  }), []);
  assert.deepEqual(listProviderConfiguration({
    ...nvidiaEnv,
    JX_NVIDIA_MODEL: "nvidia/unlisted-paid-model",
  }), []);
});

test("gateway keeps OpenAI and paid image providers absent while Cloudflare FLUX remains separately gated", async () => {
  const source = await readFile(new URL("../supabase/functions/hq-gateway-v12/index.ts", import.meta.url), "utf8");
  const freeTierPolicy = await readFile(new URL("../supabase/functions/hq-gateway-v12/free-tier-policy.mjs", import.meta.url), "utf8");
  assert.match(source, /provider_cascade_disabled/);
  assert.match(source, /JX_ENABLE_CLOUDFLARE_FLUX/);
  assert.match(source, /JX_CLOUDFLARE_FREE_PLAN_CONFIRMED/);
  assert.match(source, /image_explicit_confirmation_required/);
  assert.match(source, /CLOUDFLARE_API_TOKEN/);
  assert.match(source, /CLOUDFLARE_ACCOUNT_ID/);
  assert.doesNotMatch(source, /createNanoBananaImageGenerator|NANO_BANANA_MODEL|JX_ENABLE_IMAGE_GENERATION|OPENAI_API_KEY|OPENAI_MODEL|invokeOpenAIResponses/);
  assert.match(source, /strict_free_tier_mode_required/);
  assert.match(source, /imageGenerationEnabled: LIVE_INFERENCE_ENABLED && zeroCostPolicy\.enabled && zeroCostPolicy\.allowed/);
  assert.match(source, /if \(!LIVE_INFERENCE_ENABLED\) return jsonResponse\(\{ error: "live_inference_disabled"/);
  assert.match(freeTierPolicy, /adult_operator_billing_attestation_required/);
});

test("provider response model must exactly match its allowlisted model ID", async () => {
  await assert.rejects(() => invokeProviderCascade({
    input: "hello",
    env: allEnv,
    fetchImpl: async () => ok("gemini-2.5-pro"),
  }), /provider_model_not_allowlisted_gemini/);
});


test("strict zero-cost mode limits adapter identities but public billing policy remains blocked", async () => {
  const { resolveFreeTierPolicy } = await import("../supabase/functions/hq-gateway-v12/free-tier-policy.mjs");
  const strict = { ...allEnv, FREE_TIER_ZERO_COST_ONLY: "true" };
  assert.deepEqual(listProviderConfiguration(strict).map(item => item.id), ["gemini", "nvidia", "openrouter"]);
  assert.equal(resolveFreeTierPolicy(strict).allowed, false);
  assert.equal(resolveFreeTierPolicy({ ...strict, JX_FREE_TIER_BILLING_DISABLED_CONFIRMED: "true" }).allowed, false);
  const nvidiaFree = { ...strict, JX_NVIDIA_MODEL: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning" };
  assert.deepEqual(listProviderConfiguration(nvidiaFree).map(item => item.id), ["gemini", "nvidia", "openrouter"]);
  const paidGemini = { ...strict, JX_GEMINI_MODEL: "gemini-2.5-pro" };
  assert.deepEqual(listProviderConfiguration(paidGemini).map(item => item.id), ["nvidia", "openrouter"]);
});
