import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolveFreeTierPolicy, isFreeTierAllowlistedModel } from "../supabase/functions/hq-gateway-v12/free-tier-policy.mjs";

test("zero-cost-only is the default and fails closed without billing-disabled attestation", () => {
  const result = resolveFreeTierPolicy({}, { killSwitchEnabled: false });
  assert.equal(result.enabled, true);
  assert.equal(result.allowed, false);
  assert.equal(result.requiresBudgetReservation, false);
  assert.equal(result.reason, "provider_billing_not_confirmed_disabled");
});

test("strict zero-cost mode skips positive reservation only when billing is confirmed disabled and kill switch is off", () => {
  const result = resolveFreeTierPolicy({ FREE_TIER_ZERO_COST_ONLY: "true", JX_FREE_TIER_BILLING_DISABLED_CONFIRMED: "true" }, { killSwitchEnabled: false });
  assert.equal(result.allowed, true);
  assert.equal(result.requiresBudgetReservation, false);
  assert.equal(result.reason, "strict_free_tier_allowlist");
  const stopped = resolveFreeTierPolicy({ FREE_TIER_ZERO_COST_ONLY: "true", JX_FREE_TIER_BILLING_DISABLED_CONFIRMED: "true" }, { killSwitchEnabled: true });
  assert.equal(stopped.allowed, false);
  assert.equal(stopped.reason, "global_kill_switch_enabled");
});

test("strict free tier accepts only fixed free model identities", () => {
  assert.equal(isFreeTierAllowlistedModel("gemini", "gemini-2.5-flash"), true);
  assert.equal(isFreeTierAllowlistedModel("gemini", "gemini-2.5-pro"), false);
  assert.equal(isFreeTierAllowlistedModel("nvidia", "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning"), true);
  assert.equal(isFreeTierAllowlistedModel("nvidia", "nvidia/nemotron-3-ultra-550b-a55b"), false);
  assert.equal(isFreeTierAllowlistedModel("openrouter", "openrouter/free"), true);
  assert.equal(isFreeTierAllowlistedModel("openrouter", "anthropic/claude-paid"), false);
  assert.equal(isFreeTierAllowlistedModel("openrouter", "meta-llama/llama-3.3-70b-instruct:free"), true);
  assert.equal(isFreeTierAllowlistedModel("openrouter", "meta-llama/llama-3.3-70b-instruct"), false);
  assert.equal(isFreeTierAllowlistedModel("openai", "gpt-4.1"), false);
  assert.equal(isFreeTierAllowlistedModel("cloudflare", "@cf/black-forest-labs/flux-1-schnell"), true);
});


test("gateway requires strict zero-cost policy and has no standard paid-budget fallback", async () => {
  const gateway = await readFile(new URL("../supabase/functions/hq-gateway-v12/index.ts", import.meta.url), "utf8");
  assert.match(gateway, /strict_free_tier_no_positive_reservation/);
  assert.match(gateway, /readGlobalBudgetStatus\(\)/);
  assert.match(gateway, /strictBudgetStatus\.killSwitchEnabled/);
  assert.match(gateway, /resolveFreeTierPolicy\(providerEnvironment\)/);
  assert.match(gateway, /requiresBudgetReservation/);
  assert.match(gateway, /provider_billing_not_confirmed_disabled/);
  assert.doesNotMatch(gateway, /reserveGlobalBudget\(user\.id\)/);
});
