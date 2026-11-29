import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  resolveFreeTierPolicy,
  isFreeTierAllowlistedModel,
} from "../supabase/functions/hq-gateway-v12/free-tier-policy.mjs";
import {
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

test("model labels are only routing allowlists, never proof of zero billing", () => {
  assert.equal(isFreeTierAllowlistedModel("openrouter", "openrouter/free"), true);
  assert.equal(isFreeTierAllowlistedModel("openrouter", "vendor/model:free"), true);
  assert.equal(isFreeTierAllowlistedModel("openrouter", "vendor/model"), false);
  assert.equal(isFreeTierAllowlistedModel("gemini", "gemini-2.5-flash"), true);
  assert.equal(isFreeTierAllowlistedModel("gemini", "gemini-pro"), false);
  assert.equal(isFreeTierAllowlistedModel("nvidia", "nvidia/nemotron-3-ultra-550b-a55b"), false);
  assert.equal(isFreeTierAllowlistedModel("cloudflare", "@cf/black-forest-labs/flux-1-schnell"), true);
  assert.equal(resolveFreeTierPolicy(strictEnv).allowed, false);
});

test("provider adapter configuration does not constitute authorization to invoke live inference", () => {
  const env = {
    JX_ENABLE_PROVIDER_CASCADE: "true",
    JX_PROVIDER_GEMINI_ENABLED: "true",
    GEMINI_API_KEY: "test-only-placeholder",
  };
  assert.equal(listProviderConfiguration(env).length, 1);
  assert.equal(resolveFreeTierPolicy(env).allowed, false);
});

test("adapter may be configured for isolated tests but live policy blocks before invocation", () => {
  const env = {
    ...strictEnv,
    JX_ENABLE_PROVIDER_CASCADE: "true",
    JX_PROVIDER_GEMINI_ENABLED: "true",
    GEMINI_API_KEY: "test-only-placeholder",
  };
  assert.equal(listProviderConfiguration(env).length, 1);
  assert.equal(resolveFreeTierPolicy(env).allowed, false);
});

test("public gateway denies hosted inference before the provider adapter can be invoked", async () => {
  const gateway = await readFile(new URL("../supabase/functions/hq-gateway-v12/index.ts", import.meta.url), "utf8");
  const guard = gateway.indexOf("if (!zeroCostPolicyBeforeRouting.allowed)");
  const invoke = gateway.indexOf("invokeAllowlistedProvider(request.input, request.instructions, request.tools)");
  assert.ok(guard >= 0 && invoke > guard);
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
