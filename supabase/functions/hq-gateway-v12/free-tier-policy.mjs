/**
 * Strict hosted-provider cost gate.
 *
 * Hosted-provider billing state cannot be independently inspected here.
 * Therefore strict zero-cost mode and an explicit operator attestation that
 * provider billing is disabled are both mandatory. Missing configuration,
 * unknown state, or an enabled global kill switch always blocks inference.
 */
const FREE_MODELS = Object.freeze({
  gemini: Object.freeze(["gemini-2.5-flash"]),
  nvidia: Object.freeze(["nvidia/nemotron-3-nano-omni-30b-a3b-reasoning"]),
  cloudflare: Object.freeze(["@cf/black-forest-labs/flux-1-schnell"]),
});

export function isFreeTierAllowlistedModel(provider, model) {
  if (provider === "openrouter") {
    return model === "openrouter/free" ||
      (typeof model === "string" && /^[a-z0-9._-]+\/[a-z0-9._-]+:free$/i.test(model));
  }
  return (FREE_MODELS[provider] ?? []).includes(model);
}

export function resolveFreeTierPolicy(env = {}, { killSwitchEnabled = false } = {}) {
  // Strict zero-cost mode is always active. There is no standard-budget fallback.
  const blocked = (reason) => Object.freeze({
    enabled: true,
    allowed: false,
    requiresBudgetReservation: false,
    reason,
  });
  if (killSwitchEnabled) return blocked("global_kill_switch_enabled");
  if (env.FREE_TIER_ZERO_COST_ONLY !== "true") {
    return blocked("strict_free_tier_mode_required");
  }
  if (env.JX_FREE_TIER_BILLING_DISABLED_CONFIRMED !== "true") {
    return blocked("provider_billing_not_confirmed_disabled");
  }
  return Object.freeze({
    enabled: true,
    allowed: true,
    requiresBudgetReservation: false,
    reason: "strict_free_tier_allowlist",
  });
}
