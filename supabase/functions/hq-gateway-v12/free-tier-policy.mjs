/**
 * Verified-free-tier guard.
 * Provider billing is not queryable by this gateway. Flags are operator attestations,
 * not cryptographic/provider-issued proof; only the adult account holder should set
 * them after checking provider plan, billing settings and current quota. Unknown blocks.
 */
const FREE_MODELS=Object.freeze({
  gemini:Object.freeze(["gemini-2.5-flash"]),
  nvidia:Object.freeze(["nvidia/nemotron-3-nano-omni-30b-a3b-reasoning"]),
  cloudflare:Object.freeze(["@cf/black-forest-labs/flux-1-schnell"]),
});
const PROVIDER_GATES=Object.freeze({
  gemini:{enabled:"JX_PROVIDER_GEMINI_ENABLED",verified:"JX_GEMINI_FREE_TIER_CONFIRMED"},
  openrouter:{enabled:"JX_PROVIDER_OPENROUTER_ENABLED",verified:"JX_OPENROUTER_FREE_MODELS_CONFIRMED"},
  nvidia:{enabled:"JX_PROVIDER_NVIDIA_ENABLED",verified:"JX_NVIDIA_FREE_TIER_CONFIRMED"},
  cloudflare:{enabled:"JX_ENABLE_CLOUDFLARE_FLUX",verified:"JX_CLOUDFLARE_FREE_PLAN_CONFIRMED"},
});
export const FREE_TIER_DAILY_LIMITS=Object.freeze({text:30,image:10});
export function isFreeTierAllowlistedModel(provider,model){
  if(provider==="openrouter")return model==="openrouter/free"||(typeof model==="string"&&/^[a-z0-9._-]+\/[a-z0-9._-]+:free$/i.test(model));
  return(FREE_MODELS[provider]??[]).includes(model);
}
export function isFreeTierDailyLimitAllowed(result,kind){
  const limit=FREE_TIER_DAILY_LIMITS[kind];
  if(!limit||!result||result.allowed!==true||result.limit_key!==kind||result.request_limit!==limit||
    !Number.isInteger(result.remaining)||result.remaining<0||result.remaining>=limit)return false;
  const resetAt=typeof result.reset_at==="string"?Date.parse(result.reset_at):Number.NaN;
  return Number.isFinite(resetAt)&&resetAt>Date.now();
}
/**
 * @param {Record<string, string | undefined>} env
 * @param {{provider?: string, model?: string, providers?: ReadonlyArray<{id: string, model: string}>, killSwitchEnabled?: boolean}} options
 */
export function resolveFreeTierPolicy(env={}, {provider,model,providers,killSwitchEnabled=false}={}){
  const blocked=reason=>Object.freeze({enabled:true,allowed:false,requiresBudgetReservation:false,reason});
  if(killSwitchEnabled)return blocked("global_kill_switch_enabled");
  if(env.FREE_TIER_ZERO_COST_ONLY!=="true")return blocked("strict_free_tier_mode_required");
  if(env.JX_FREE_TIER_BILLING_DISABLED_CONFIRMED!=="true")return blocked("adult_operator_billing_attestation_required");
  if(env.JX_FREE_TIER_ADULT_OPERATOR_CONFIRMED!=="true")return blocked("adult_operator_confirmation_required");
  if(env.LIVE_INFERENCE_ENABLED!=="true")return blocked("live_inference_disabled");
  const candidates=Array.isArray(providers)?providers:[{id:provider,model}];
  if(!candidates.length)return blocked("provider_configuration_missing");
  for(const candidate of candidates){
    // OpenRouter remains disabled until the user explicitly reauthorizes it.
    if(candidate?.id==="openrouter")return blocked("provider_not_authorized");
    const gate=PROVIDER_GATES[candidate?.id];
    if(!gate)return blocked("provider_not_allowlisted");
    if(env[gate.enabled]!=="true")return blocked("provider_not_explicitly_enabled");
    if(env[gate.verified]!=="true")return blocked("provider_free_tier_not_operator_verified");
    if(!isFreeTierAllowlistedModel(candidate.id,candidate.model))return blocked("free_tier_model_not_allowlisted");
  }
  return Object.freeze({enabled:true,allowed:true,requiresBudgetReservation:false,reason:"verified_free_tier_guard_passed",
    providers:candidates.map(({id,model:requestedModel})=>Object.freeze({id,model:requestedModel}))});
}
