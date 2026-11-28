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

test("strict mode without billing-disabled attestation blocks", () => {
  const result = resolveFreeTierPolicy({ FREE_TIER_ZERO_COST_ONLY: "true" });
  assert.equal(result.allowed, false);
  assert.equal(result.reason, "provider_billing_not_confirmed_disabled");
});

test("strict mode plus billing-disabled attestation permits only strict policy", () => {
  const result = resolveFreeTierPolicy(strictEnv);
  assert.equal(result.allowed, true);
  assert.equal(result.requiresBudgetReservation, false);
  assert.equal(result.reason, "strict_free_tier_allowlist");
});

test("global kill switch overrides otherwise valid strict configuration", () => {
  const result = resolveFreeTierPolicy(strictEnv, { killSwitchEnabled: true });
  assert.equal(result.allowed, false);
  assert.equal(result.reason, "global_kill_switch_enabled");
});

test("model allowlist rejects non-free provider routes", () => {
  assert.equal(isFreeTierAllowlistedModel("openrouter", "openrouter/free"), true);
  assert.equal(isFreeTierAllowlistedModel("openrouter", "vendor/model:free"), true);
  assert.equal(isFreeTierAllowlistedModel("openrouter", "vendor/model"), false);
  assert.equal(isFreeTierAllowlistedModel("gemini", "gemini-2.5-flash"), true);
  assert.equal(isFreeTierAllowlistedModel("gemini", "gemini-pro"), false);
  assert.equal(isFreeTierAllowlistedModel("nvidia", "nvidia/nemotron-3-ultra-550b-a55b"), false);
  assert.equal(isFreeTierAllowlistedModel("cloudflare", "@cf/black-forest-labs/flux-1-schnell"), true);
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

test("provider cascade exposes only explicitly enabled, allowlisted routes under strict policy", () => {
  const env = {
    ...strictEnv,
    JX_ENABLE_PROVIDER_CASCADE: "true",
    JX_PROVIDER_GEMINI_ENABLED: "true",
    GEMINI_API_KEY: "test-only-placeholder",
  };
  const configured = listProviderConfiguration(env);
  assert.equal(configured.length, 1);
  assert.equal(configured[0].id, "gemini");
  assert.equal(configured[0].model, "gemini-2.5-flash");
});

test("gateway has no standard-budget or positive-reservation inference path", async () => {
  const gateway = await readFile(new URL("../supabase/functions/hq-gateway-v12/index.ts", import.meta.url), "utf8");
  assert.match(gateway, /strict_free_tier_no_positive_reservation/);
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
  assert.match(gateway, /strict_free_tier_mode_required/);
});
