export const CLOUDFLARE_FLUX_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const MAX_PROMPT_CHARS = 2048;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function fail(code) { throw new TypeError(code); }

export function validateCloudflareFluxRequest(request = {}) {
  if (typeof request.prompt !== "string" || !request.prompt.trim() || request.prompt.length > MAX_PROMPT_CHARS) {
    return { valid: false, reason: "PROMPT_INVALID" };
  }
  if (request.userConfirmed !== true) return { valid: false, reason: "EXPLICIT_CONFIRMATION_REQUIRED" };
  return {
    valid: true,
    value: {
      prompt: request.prompt.trim(),
      steps: 4,
      model: CLOUDFLARE_FLUX_MODEL
    }
  };
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  return btoa(binary);
}

function resolveImageBytes(bytes, contentType) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12 || bytes.length > MAX_IMAGE_BYTES) fail("cloudflare_image_size_invalid");
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff &&
    bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a &&
    bytes.subarray(-8).every((value, index) => value === [0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82][index]);
  const webp = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50 &&
    new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true) === bytes.length - 8;
  if (jpeg) return { bytes, mimeType: "image/jpeg" };
  if (png) return { bytes, mimeType: "image/png" };
  if (webp) return { bytes, mimeType: "image/webp" };
  if (contentType && !contentType.toLowerCase().startsWith("image/")) fail("cloudflare_image_mime_invalid");
  fail("cloudflare_image_signature_invalid");
}

async function decodeResponse(response) {
  const contentType = response.headers?.get?.("content-type") || "";
  if (contentType.toLowerCase().includes("application/json")) {
    const payload = await response.json().catch(() => null);
    const encoded = payload?.result?.image ?? payload?.image ?? payload?.result?.data;
    if (typeof encoded !== "string" || !encoded.trim()) fail("cloudflare_image_output_missing");
    let binary;
    try { binary = atob(encoded); } catch { fail("cloudflare_image_base64_invalid"); }
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return resolveImageBytes(bytes, "image/jpeg");
  }
  return resolveImageBytes(new Uint8Array(await response.arrayBuffer()), contentType);
}

/** @param {{ apiToken: string, accountId: string, fetchImpl?: typeof fetch, timeoutMs?: number }} options */
export function createCloudflareFluxImageGenerator({
  apiToken,
  accountId,
  fetchImpl = globalThis.fetch,
  timeoutMs = 60_000,
} = {}) {
  if (typeof apiToken !== "string" || !apiToken.trim()) fail("cloudflare_token_missing");
  if (typeof accountId !== "string" || !/^[a-f0-9]{32}$/i.test(accountId.trim())) fail("cloudflare_account_id_invalid");
  if (typeof fetchImpl !== "function") fail("cloudflare_fetch_unavailable");
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) fail("cloudflare_timeout_invalid");

  return Object.freeze({
    async generate(request = {}) {
      const validation = validateCloudflareFluxRequest(request);
      if (!validation.valid) return { ok: false, reason: validation.reason };
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      const started = Date.now();
      try {
        const response = await fetchImpl(
          "https://api.cloudflare.com/client/v4/accounts/" + accountId + "/ai/run/" + CLOUDFLARE_FLUX_MODEL,
          {
            method: "POST",
            headers: {
              Authorization: "Bearer " + apiToken,
              "Content-Type": "application/json",
              Accept: "image/jpeg, application/json",
            },
            body: JSON.stringify({ prompt: validation.value.prompt, steps: validation.value.steps }),
            signal: controller.signal,
          }
        );
        if (!response.ok) {
          const errorPayload = await response.json().catch(() => null);
          const error = new Error("cloudflare_image_http_" + response.status + (errorPayload?.errors?.[0]?.code ? "_" + String(errorPayload.errors[0].code).slice(0, 40) : ""));
          error.status = response.status;
          throw error;
        }
        const image = await decodeResponse(response);
        const digest = await crypto.subtle.digest("SHA-256", image.bytes);
        const sha256 = [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
        return Object.freeze({
          ok: true,
          provider: "cloudflare-workers-ai",
          model: CLOUDFLARE_FLUX_MODEL,
          mimeType: image.mimeType,
          dataUrl: "data:" + image.mimeType + ";base64," + bytesToBase64(image.bytes),
          sha256,
          bytes: image.bytes.length,
          latencyMs: Date.now() - started,
          steps: validation.value.steps,
        });
      } catch (error) {
        if (error?.name === "AbortError") throw new Error("cloudflare_image_timeout");
        if (error instanceof Error && /^cloudflare_image_/.test(error.message)) throw error;
        throw new Error("cloudflare_image_transport_failed");
      } finally {
        clearTimeout(timeout);
      }
    }
  });
}
