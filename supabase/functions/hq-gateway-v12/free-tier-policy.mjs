/**
 * Strict hosted-provider cost gate.
 * Zero-cost-only is mandatory. Missing billing proof fails closed.
 * The attestation is configuration, not independent billing verification.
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
  // Strict mode is mandatory; there is intentionally no standard-budget fallback.
  if (killSwitchEnabled) {
    return Object.freeze({
      enabled: true,
      allowed: false,
      requiresBudgetReservation: false,
      reason: "global_kill_switch_enabled",
    });
  }
  if (env.JX_FREE_TIER_BILLING_DISABLED_CONFIRMED !== "true") {
    return Object.freeze({
      enabled: true,
      allowed: false,
      requiresBudgetReservation: false,
      reason: "provider_billing_not_confirmed_disabled",
    });
  }
  return Object.freeze({
    enabled: true,
    allowed: true,
    requiresBudgetReservation: false,
    reason: "strict_free_tier_allowlist",
  });
}
