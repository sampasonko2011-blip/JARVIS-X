import test from "node:test";
import assert from "node:assert/strict";
import { CLOUDFLARE_FLUX_MODEL, createCloudflareFluxImageGenerator, validateCloudflareFluxRequest } from "../supabase/functions/hq-gateway-v12/cloudflare-flux-image.mjs";

const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);

test("Cloudflare FLUX requests require explicit confirmation and bounded prompts", () => {
  assert.equal(CLOUDFLARE_FLUX_MODEL, "@cf/black-forest-labs/flux-1-schnell");
  assert.equal(validateCloudflareFluxRequest({ prompt: "A scene", userConfirmed: true }).valid, true);
  assert.equal(validateCloudflareFluxRequest({ prompt: "A scene", userConfirmed: false }).reason, "EXPLICIT_CONFIRMATION_REQUIRED");
  assert.equal(validateCloudflareFluxRequest({ prompt: " " , userConfirmed: true }).reason, "PROMPT_INVALID");
  assert.equal(validateCloudflareFluxRequest({ prompt: "x".repeat(2049), userConfirmed: true }).reason, "PROMPT_INVALID");
});

test("Cloudflare adapter pins endpoint/model/steps and validates image signature", async () => {
  let observed;
  const generator = createCloudflareFluxImageGenerator({
    apiToken: "fixture-token",
    accountId: "a".repeat(32),
    fetchImpl: async (url, init) => {
      observed = { url, init, body: JSON.parse(init.body) };
      return new Response(jpeg, { status: 200, headers: { "content-type": "image/jpeg" } });
    }
  });
  const result = await generator.generate({ prompt: "A scene", userConfirmed: true });
  assert.equal(observed.url, "https://api.cloudflare.com/client/v4/accounts/" + "a".repeat(32) + "/ai/run/" + CLOUDFLARE_FLUX_MODEL);
  assert.equal(observed.init.headers.Authorization, "Bearer fixture-token");
  assert.deepEqual(observed.body, { prompt: "A scene", steps: 4 });
  assert.equal(result.ok, true);
  assert.equal(result.mimeType, "image/jpeg");
  assert.match(result.dataUrl, /^data:image\/jpeg;base64,/);
  assert.equal(result.sha256.length, 64);
});

test("Cloudflare REST JSON base64 image responses are decoded and signature-checked", async () => {
  let request;
  const generator = createCloudflareFluxImageGenerator({
    apiToken: "fixture-token",
    accountId: "b".repeat(32),
    fetchImpl: async (url, init) => {
      request = { url, body: JSON.parse(init.body) };
      return new Response(JSON.stringify({ success: true, result: { image: Buffer.from(jpeg).toString("base64") } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  });
  const result = await generator.generate({ prompt: "A scene", userConfirmed: true });
  assert.equal(request.body.steps, 4);
  assert.equal(result.mimeType, "image/jpeg");
  assert.match(result.dataUrl, /^data:image\\/jpeg;base64,/);
  assert.equal(result.sha256.length, 64);
});

test("Cloudflare adapter rejects missing credentials, bad MIME/signature and provider errors", async () => {
  assert.throws(() => createCloudflareFluxImageGenerator({ apiToken: "", accountId: "a".repeat(32) }), /cloudflare_token_missing/);
  assert.throws(() => createCloudflareFluxImageGenerator({ apiToken: "x", accountId: "bad" }), /cloudflare_account_id_invalid/);
  const invalidImage = createCloudflareFluxImageGenerator({
    apiToken: "x", accountId: "a".repeat(32),
    fetchImpl: async () => new Response(new Uint8Array([1,2,3,4,5,6,7,8,9,10,11,12]), { status: 200, headers: { "content-type": "image/jpeg" } })
  });
  await assert.rejects(() => invalidImage.generate({ prompt: "A scene", userConfirmed: true }), /cloudflare_image_signature_invalid/);
  const denied = createCloudflareFluxImageGenerator({
    apiToken: "x", accountId: "a".repeat(32),
    fetchImpl: async () => new Response(JSON.stringify({ errors: [{ code: 10000 }] }), { status: 401, headers: { "content-type": "application/json" } })
  });
  await assert.rejects(() => denied.generate({ prompt: "A scene", userConfirmed: true }), /cloudflare_image_http_401_10000/);
});
