import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  resolveFreeTierPolicy,
  isFreeTierAllowlistedModel,
} from "../supabase/functions/hq-gateway-v12/free-tier-policy.mjs";
import {
  invokeProviderCascade,
  listProviderConfiguration,
} from "../supabase/functions/hq-gateway-v12/provider-cascade.mjs";

const strictEnv = {
  FREE_TIER_ZERO_COST_ONLY: "true",
  JX_FREE_TIER_BILLING_DISABLED_CONFIRMED: "true",
};

test("missing strict-mode configuration blocks by default", () => {
  const result = resolveFreeTierPolicy({});
  assert.equal(result.enabled, true);
  assert.equal(result.allowed, false);
  assert.equal(result.requiresBudgetReservation, false);
  assert.equal(result.reason, "strict_free_tier_mode_required");
});

test("strict mode without verifiable billing proof blocks", () => {
  const result = resolveFreeTierPolicy({ FREE_TIER_ZERO_COST_ONLY: "true" });
  assert.equal(result.allowed, false);
  assert.equal(result.reason, "provider_billing_zero_cost_unverifiable");
});

test("strict mode still blocks when provider billing cannot be independently proven zero", () => {
  const result = resolveFreeTierPolicy(strictEnv);
  assert.equal(result.allowed, false);
  assert.equal(result.requiresBudgetReservation, false);
  assert.equal(result.reason, "provider_billing_zero_cost_unverifiable");
});

test("global kill switch overrides otherwise valid strict configuration", () => {
  const result = resolveFreeTierPolicy(strictEnv, { killSwitchEnabled: true });
  assert.equal(result.allowed, false);
  assert.equal(result.reason, "global_kill_switch_enabled");
});

test("model labels and free-tier suffixes are not accepted as proof of zero billing", () => {
  assert.equal(isFreeTierAllowlistedModel("openrouter", "openrouter/free"), false);
  assert.equal(isFreeTierAllowlistedModel("openrouter", "vendor/model:free"), false);
  assert.equal(isFreeTierAllowlistedModel("openrouter", "vendor/model"), false);
  assert.equal(isFreeTierAllowlistedModel("gemini", "gemini-2.5-flash"), false);
  assert.equal(isFreeTierAllowlistedModel("gemini", "gemini-pro"), false);
  assert.equal(isFreeTierAllowlistedModel("nvidia", "nvidia/nemotron-3-ultra-550b-a55b"), false);
  assert.equal(isFreeTierAllowlistedModel("cloudflare", "@cf/black-forest-labs/flux-1-schnell"), false);
});

test("provider cascade cannot configure a route when strict proof is missing", () => {
  const env = {
    JX_ENABLE_PROVIDER_CASCADE: "true",
    JX_PROVIDER_GEMINI_ENABLED: "true",
    GEMINI_API_KEY: "test-only-placeholder",
  };
  assert.deepEqual(listProviderConfiguration(env), []);
});

test("provider cascade refuses to call any provider when strict proof is missing", async () => {
  let called = false;
  const env = {
    JX_ENABLE_PROVIDER_CASCADE: "true",
    JX_PROVIDER_GEMINI_ENABLED: "true",
    GEMINI_API_KEY: "test-only-placeholder",
  };
  await assert.rejects(
    invokeProviderCascade({
      input: "safe test",
      env,
      fetchImpl: async () => {
        called = true;
        throw new Error("network_should_not_be_called");
      },
    }),
    /provider_cascade_not_configured/,
  );
  assert.equal(called, false);
});

test("provider cascade stays blocked even when an environment attestation claims zero billing", () => {
  const env = {
    ...strictEnv,
    JX_ENABLE_PROVIDER_CASCADE: "true",
    JX_PROVIDER_GEMINI_ENABLED: "true",
    GEMINI_API_KEY: "test-only-placeholder",
  };
  assert.deepEqual(listProviderConfiguration(env), []);
  assert.equal(isFreeTierAllowlistedModel("gemini", "gemini-2.5-flash"), false);
});

test("gateway has no standard-budget or positive-reservation inference path", async () => {
  const gateway = await readFile(new URL("../supabase/functions/hq-gateway-v12/index.ts", import.meta.url), "utf8");
  assert.match(gateway, /free_tier_cost_guard_unavailable/);
  assert.match(gateway, /readGlobalBudgetStatus\(\)/);
  assert.match(gateway, /strictBudgetStatus\.killSwitchEnabled/);
  assert.doesNotMatch(gateway, /reserveGlobalBudget/);
  assert.doesNotMatch(gateway, /standard_global_budget/);
  assert.match(gateway, /if \(!zeroCostPolicyBeforeRouting\.allowed\)/);
  assert.match(gateway, /from "\.\/behavioral-engine\.ts"/);
  assert.doesNotMatch(gateway, /from "\.\.\/\.\.\/\.\.\/src\/core\/behavioral-engine\.ts"/);
});

test("strict policy is always active and never requests a positive reservation", async () => {
  const gateway = await readFile(new URL("../supabase/functions/hq-gateway-v12/free-tier-policy.mjs", import.meta.url), "utf8");
  assert.match(gateway, /enabled: true/);
  assert.match(gateway, /requiresBudgetReservation: false/);
  assert.match(gateway, /provider_billing_zero_cost_unverifiable/);
});
