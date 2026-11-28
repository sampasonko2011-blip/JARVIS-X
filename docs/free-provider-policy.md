# JARVIS-X free-provider policy

Status: source-level policy only. No provider credentials are added by this change, and no live provider call is made by CI tests.

## Text inference allowlist

| Provider | Fixed model / route | Secret | Activation flag | Notes |
|---|---|---|---|---|
| Gemini | `gemini-2.5-flash` | `GEMINI_API_KEY` | `JX_PROVIDER_GEMINI_ENABLED=true` | Provider account tier and billing state are external. |
| NVIDIA NIM | `nvidia/nemotron-3-ultra-550b-a55b`, `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning` | `NVIDIA_API_KEY` | `JX_PROVIDER_NVIDIA_ENABLED=true` | Fixed API base: `https://integrate.api.nvidia.com/v1`. NIM free-endpoint availability can change; verify the exact model in NVIDIA's current catalog before enabling it. |
| OpenRouter | `openrouter/free`, or an explicit model ID ending in `:free` | `OPENROUTER_API_KEY` | `JX_PROVIDER_OPENROUTER_ENABLED=true` | Free plan has no payment options, 50 requests/day and 20 requests/minute. The dynamic free router is accepted only when the returned model identity ends in `:free`. Paid model IDs and non-free variants are rejected. |

Global routing requires `JX_ENABLE_PROVIDER_CASCADE=true`. Provider enable flags and credentials are independent; a key alone does not activate a provider. The order is deterministic: Gemini, NVIDIA, OpenRouter. Only HTTP 402/429 responses trigger the next provider attempt. Transport failures and other server errors stop the cascade.

## Eligibility and minor-user restriction

This repository is used by a minor. Do not create, accept, or activate third-party API accounts or model licenses on the user's behalf. Gemini API terms state an 18+ developer requirement and restrict API clients directed to or likely to be accessed by under-18s; OpenRouter's current Terms require users to be at least 18. Some NVIDIA model/software licenses also require an adult of legal age to accept. Cloudflare's privacy policy says its websites and services are not intended for under-18s. These are not restrictions to work around with a borrowed identity or account.

Accordingly, all external-provider flags and Cloudflare image flags must remain off for this personal instance until a parent/guardian has reviewed the current terms and, where applicable, the provider has confirmed the intended adult-managed use is permitted. An adult-owned API key does not automatically make a minor-facing API client compliant. Prefer the local WebLLM path for the user's direct use. This note is a safety gate, not legal advice.

## Explicit exclusions

- Groq API is not included in the personal no-card route. Its previous `llama-3.3-70b-versatile` model was decommissioned on 2026-08-16; the currently recommended replacement has published per-token pricing. Groq's current API agreement also requires users to be at least 18 and says the API is not for consumer use. Do not create or operate a Groq API account as a minor.
- Cerebras API is not included in the no-card route. Its current Developer API offer describes a one-time $5 promotional credit that requires adding a valid payment method. A separate Cerebras Code free tier is not the same as an API inference tier.
- OpenAI, SambaNova, Mistral, generic model IDs, and arbitrary provider endpoints are not part of this allowlist.
- The NVIDIA model IDs supplied in an earlier proposal were corrected to the current NIM catalog entries with free endpoints. DeepSeek V4.1 Flash is not used because its model page currently marks its free endpoint as deprecated.

## Cloudflare FLUX image capability

The image route is fixed to `@cf/black-forest-labs/flux-1-schnell`, four steps, JPEG output, and a maximum 2,048-character prompt. It requires:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `JX_ENABLE_CLOUDFLARE_FLUX=true`
- `JX_CLOUDFLARE_FREE_PLAN_CONFIRMED=true`
- A verified user session and per-image confirmation in HQ

The Gateway's existing per-user daily request limit is 100 total requests across chat and image routes. There is no automatic retry. The API token is server-side only. Current FLUX.1 schnell pricing is 4.8 Neurons per 512×512 tile plus 9.6 Neurons per step; actual consumption depends on output tiles and steps.

**Important billing boundary:** Cloudflare Workers Free currently includes 10,000 Neurons per account per day. Usage above that allowance fails on Workers Free, but a Workers Paid account is charged for usage above the allowance. The environment flag is an operator attestation, not cryptographic proof of the account plan. Do not enable the image route until the account dashboard confirms Workers Free and the account owner confirms no paid plan or billing method has been added. Other Workers AI workloads share the same account-wide allowance.

## Local WebLLM fallback

HQ offers an explicit opt-in to prepare a small WebLLM model on the device. The model is downloaded only after the user checks the consent box. If the Gateway health check fails before the message is sent, HQ may answer locally and updates the Rich Chat Studio engine badge. If a request has already been transmitted and its delivery is uncertain, HQ does not retry locally; this avoids duplicate execution and falsely claiming that the Cloud request was not processed. Local fallback has no Cloud tools, remote memory, or web access.

## Strict `FREE_TIER_ZERO_COST_ONLY` mode

This mode is implemented in source and remains opt-in. It is not activated in the deployed Supabase environment by this PR.

Required server-side settings:

- `FREE_TIER_ZERO_COST_ONLY=true`
- `JX_FREE_TIER_BILLING_DISABLED_CONFIRMED=true` — a human operator attestation that billing is disabled at every provider account used by the route, not merely that a free quota exists.
- Existing per-provider enable flags and server-side API secrets, only for the allowlisted model identities below.
- Existing `LIVE_INFERENCE_ENABLED=true`, authenticated allowlisted user, explicit per-turn consent, database rate limits, and a verified inactive global kill switch.

Strict text-model allowlist:

- Gemini: `gemini-2.5-flash`
- NVIDIA NIM: `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning` only
- OpenRouter: `openrouter/free` or a model ID ending in `:free`

The NVIDIA ultra model is excluded from strict mode. OpenAI and every unlisted provider/model are excluded. A paid model, unknown model identity, missing attestation, active kill switch, or unavailable kill-switch database check fails closed before any provider call.

When strict mode is active and its gates pass, the gateway skips the positive USD reservation RPC and records a zero reservation. It still checks the global kill switch and retains per-user minute/day request limits, authentication, consent, audit logging, and the live-inference release lock. Standard mode retains the existing positive-reservation policy.

Cloudflare FLUX is a separate image route. It is blocked unless strict mode is active. Strict mode additionally requires the Cloudflare model to be allowlisted, `JX_ENABLE_CLOUDFLARE_FLUX=true`, `JX_CLOUDFLARE_FREE_PLAN_CONFIRMED=true`, the same billing-disabled attestation, a verified inactive kill switch, and per-image confirmation. No paid fallback is permitted.

**Critical limitation:** the Edge Function cannot inspect the provider account's billing console, determine whether a payment method is attached, or guarantee that a free quota will remain available. `JX_FREE_TIER_BILLING_DISABLED_CONFIRMED=true` is an operator assertion, not machine-verified evidence. Do not set it unless the account owner has independently verified that billing is disabled. If that cannot be established, leave it unset: strict mode will refuse all hosted provider calls and local WebLLM remains the no-hosted-inference path.

No provider secret, Supabase budget, live environment flag, or production deployment is changed by this PR.
