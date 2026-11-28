/**
 * Strict hosted-provider cost gate.
 *
 * Provider account billing cannot be independently verified by this gateway.
 * A model name, a provider free-tier label, or an environment attestation is
 * not proof of zero billing. Hosted inference therefore remains blocked.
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
  return blocked("provider_billing_zero_cost_unverifiable");
}
