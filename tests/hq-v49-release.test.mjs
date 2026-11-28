import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");

test("v49 health advertises chat only when an explicitly enabled allowlisted provider is configured", async () => {
  const gateway = await read("supabase/functions/hq-gateway-v12/index.ts");
  const cascade = await read("supabase/functions/hq-gateway-v12/provider-cascade.mjs");
  assert.ok(gateway.includes('const configuredCascadeProviders = providerEnvironment.JX_ENABLE_PROVIDER_CASCADE === "true"'));
  assert.ok(gateway.includes("listProviderConfiguration(providerEnvironment)"));
  assert.ok(gateway.includes("const executiveRuntimeConfigured = configuredCascadeProviders.length > 0"));
  assert.doesNotMatch(gateway, /OPENAI_API_KEY|OPENAI_MODEL|openAIConfigured/);
  assert.ok(gateway.includes("const chatEnabled = lockReasons.length === 0"));
  assert.ok(gateway.includes("provider_billing_zero_cost_unverifiable"));
  assert.ok(gateway.includes("configuredInferenceProviders"));
  assert.ok(cascade.includes("JX_ENABLE_PROVIDER_CASCADE"));
  assert.doesNotMatch(cascade, /GROQ_API_KEY|JX_PROVIDER_GROQ_ENABLED|llama-3.3-70b-versatile/);
  assert.doesNotMatch(cascade, /CEREBRAS|SAMBANOVA|MISTRAL|GITHUB_MODELS/);
  assert.ok(cascade.includes("openrouter/free"));
  assert.ok(cascade.includes(":free"));
  for (const provider of ["GEMINI", "NVIDIA", "OPENROUTER"]) {
    assert.ok(cascade.includes("JX_PROVIDER_" + provider + "_ENABLED"), "missing explicit enable flag for " + provider);
  }
  assert.ok(gateway.includes("authenticatedUser("));
  assert.ok(gateway.includes("JX_ALLOWED_EMAILS"));
  assert.ok(gateway.includes("strictBudgetStatus.killSwitchEnabled"));\n  assert.ok(!gateway.includes("reserveGlobalBudget("));
});

test("v49 frontend removes the misleading V46 title and aligns the Gemma model ID", async () => {
  const apex = await read("hq/v46-apex.js");
  const html = await read("hq/local-chat.html");
  const engine = await read("hq/local-chat-engine.js");
  assert.match(apex, /JARVIS-X APEX ROUTING/);
  assert.doesNotMatch(apex, /V46 APEX ROUTING/);
  assert.match(html, /value="gemma-2-2b-it-q4f16_1-MLC"/);
  assert.match(engine, /gemma-2-2b-it-q4f16_1-MLC/);
  assert.match(engine, /prebuiltAppConfig\?\.model_list/);
});

test("v50 service worker cache and conditional Supabase deployment workflow are versioned", async () => {
  const sw = await read("hq/sw.js");
  const workflow = await read(".github/workflows/deploy-hq-gateway.yml");
  assert.match(sw, /jarvis-x-hq-shell-v57/);
  assert.match(workflow, /supabase\/functions\/hq-gateway-v12\/\*\*/);
  assert.match(workflow, /SUPABASE_ACCESS_TOKEN/);
  assert.match(workflow, /supabase functions deploy hq-gateway-v12/);
  assert.match(workflow, /--no-verify-jwt/);
  assert.match(workflow, /xfewajxkqntflfntisut/);
});
