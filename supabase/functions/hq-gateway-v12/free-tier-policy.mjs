/**
 * Strict hosted-provider cost gate.
 *
 * Provider account billing cannot be independently verified by this gateway.
 * A model name, a provider free-tier label, or an environment attestation is
 * not proof of zero billing. Hosted inference therefore remains blocked.
 */
export function isFreeTierAllowlistedModel(_provider, _model) {
  return false;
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
