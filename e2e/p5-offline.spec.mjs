import { test, expect } from "@playwright/test";

test("P5 local outbox view is explicit about local-only storage and no automatic sync", async ({ page }) => {
  await page.goto("/index.html");
  await page.getByRole("button", { name: /Offline & evolution/i }).click();
  await expect(page.locator("#view-p5")).toBeVisible();
  await expect(page.locator("#p5-network-status")).toContainText("NO AUTO-SEND");
  await expect(page.locator("#view-p5")).toContainText("AES-GCM");
  await expect(page.locator("#view-p5")).toContainText("non-extractable");
  await expect(page.locator("#view-p5")).toContainText("not sent anywhere");
});

test("P5 outbox accepts a local non-sensitive JSON mutation and exports state", async ({ page }) => {
  await page.goto("/index.html");
  await page.getByRole("button", { name: /Offline & evolution/i }).click();
  await page.locator("#p5-payload").fill('{"title":"E2E offline note","body":"non-sensitive fixture"}');
  await page.locator("#p5-enqueue").click();
  await expect(page.locator("#p5-message")).toContainText("Saved locally as PENDING");
  await expect(page.locator("#p5-pending-count")).toHaveText("1");
  await expect(page.locator("#p5-outbox")).toContainText("memory.note");
  const stored = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open("jarvis-x-p5", 3); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    const rows = await new Promise((resolve, reject) => { const tx = db.transaction("outbox", "readonly"); const req = tx.objectStore("outbox").getAll(); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    db.close(); return rows;
  });
  expect(stored).toHaveLength(1);
  expect(stored[0]).toHaveProperty("payloadCiphertext");
  expect(stored[0]).toHaveProperty("payloadIv");
  expect(stored[0]).not.toHaveProperty("payload");
});

test("authenticated PRONOTE snapshot and HQ memory events enter encrypted CRDT outbox", async ({ page }) => {
  await page.goto("/index.html");
  await page.getByRole("button", { name: /Offline & evolution/i }).click();
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent("jx:pronote-snapshot", { detail: {
      schema_version: "pronote.snapshot.v1",
      snapshot_hash: "e2e-snapshot-hash-0001",
      generated_at: "2026-11-25T10:00:00Z",
      snapshot: { events: [{ id: "lesson-1", kind: "lesson", summary: "Mathématiques", start: "2026-11-26T08:00:00Z" }] }
    }}));
  });
  await expect(page.locator("#p5-message")).toContainText("Authenticated PRONOTE snapshot encrypted and queued locally.");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("jx:memory-mutation", { detail: {
    id: "e2e-memory-note-0001", title: "Study note", body: "Offline memory fixture", time: "2026-11-25T10:01:00Z"
  }})));
  await expect(page.locator("#p5-message")).toContainText("HQ memory change encrypted and queued locally.");
  const decoded = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open("jarvis-x-p5", 3); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    const tx = db.transaction(["outbox", "crypto_keys"], "readonly");
    const rowsRequest = tx.objectStore("outbox").getAll();
    const keyRequest = tx.objectStore("crypto_keys").get("payload-aes-gcm-v1");
    const [rows, keyRow] = await Promise.all([
      new Promise((resolve, reject) => { rowsRequest.onsuccess = () => resolve(rowsRequest.result); rowsRequest.onerror = () => reject(rowsRequest.error); }),
      new Promise((resolve, reject) => { keyRequest.onsuccess = () => resolve(keyRequest.result); keyRequest.onerror = () => reject(keyRequest.error); })
    ]);
    const values = [];
    for (const row of rows) {
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(row.payloadIv) }, keyRow.key, row.payloadCiphertext);
      values.push({ type: row.type, payload: JSON.parse(new TextDecoder().decode(plain)), hasPlaintext: Object.hasOwn(row, "payload") });
    }
    db.close(); return values;
  });
  const byType = Object.fromEntries(decoded.map(row => [row.type, row]));
  expect(Object.keys(byType).sort()).toEqual(["memory.note.crdt", "pronote.snapshot.crdt"]);
  expect(decoded.every(row => !row.hasPlaintext)).toBe(true);
  expect(byType["pronote.snapshot.crdt"].payload.crdt.adds.length).toBe(1);
  expect(byType["memory.note.crdt"].payload.crdt.adds.length).toBe(1);
});

test("XMemo handoff requires consent and uses the authenticated HQ endpoint", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("jx-auth-session", JSON.stringify({
    access_token: "mock-session-token", refresh_token: "mock-refresh-token", expires_at: Math.floor(Date.now() / 1000) + 3600
  })));
  let received;
  await page.route("**/memory/xmemo/remember", async route => {
    const origin = route.request().headers().origin || "http://127.0.0.1:4173";
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, idempotency-key"
      }});
      return;
    }
    received = { headers: route.request().headers(), body: route.request().postDataJSON() };
    await route.fulfill({ status: 200, headers: { "access-control-allow-origin": origin }, contentType: "application/json", body: JSON.stringify({ ok: true, status: "stored", receipt: "mock-xmemo-receipt" }) });
  });
  page.on("dialog", dialog => dialog.accept());
  await page.goto("/index.html");
  await page.getByRole("button", { name: /Offline & evolution/i }).click();
  await page.context().setOffline(true);
  await page.locator("#p5-payload").fill('{"title":"XMemo handoff fixture","body":"synthetic non-sensitive data"}');
  await page.locator("#p5-idempotency").fill("jx-sha256-" + "a".repeat(64));
  await page.locator("#p5-enqueue").click();
  await expect(page.locator("#p5-pending-count")).toHaveText("1");
  await expect.poll(() => received).toBeUndefined();
  await page.context().setOffline(false);
  await expect(page.locator("#p5-pending-count")).toHaveText("1");
  expect(received).toBeUndefined();
  await page.locator("#p5-xmemo-consent").check();
  await page.locator("#p5-xmemo-sync").click();
  await expect(page.locator("#p5-synced-count")).toHaveText("1");
  expect(received.headers.authorization).toBe("Bearer mock-session-token");
  expect(received.headers["idempotency-key"]).toMatch(/^jx-sha256-[a-f0-9]{64}$/);
  expect(received.body.consent).toBe(true);
  expect(received.body.content).toContain("idempotency_key");
});

test("P5 CRDT merges two concurrent local replicas deterministically in the browser", async ({ page }) => {
  await page.goto("/index.html");
  const result = await page.evaluate(async () => {
    const { LwwElementSet } = await import("./crdt-lww-set.mjs");
    const ipad = new LwwElementSet({ actor: "ipad" });
    const web = new LwwElementSet({ actor: "web" });
    ipad.add({ id: "shared-note", text: "offline iPad edit" });
    web.add({ id: "shared-note", text: "web edit" });
    const ipadState = ipad.export(), webState = web.export();
    ipad.merge(webState); web.merge(ipadState);
    return { ipad: ipad.values(), web: web.values(), ipadHistory: ipad.export().history.length, webHistory: web.export().history.length };
  });
  expect(result.ipad).toEqual(result.web);
  expect(result.ipad).toHaveLength(1);
  expect(result.ipadHistory).toBe(2);
  expect(result.webHistory).toBe(2);
});


test("P5 refuses to regenerate a missing encryption key while preserving ciphertext", async ({ page }) => {
  await page.goto("/index.html");
  await page.getByRole("button", { name: /Offline & evolution/i }).click();
  await page.locator("#p5-payload").fill('{"title":"preserve encrypted data","body":"do not discard"}');
  await page.locator("#p5-enqueue").click();
  await expect(page.locator("#p5-pending-count")).toHaveText("1");
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open("jarvis-x-p5", 3);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("crypto_keys", "readwrite");
      tx.objectStore("crypto_keys").delete("payload-aes-gcm-v1");
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  });
  // A reload creates a fresh queue instance and discards its in-memory CryptoKey promise.
  await page.reload();
  await page.getByRole("button", { name: /Offline & evolution/i }).click();
  await expect(page.locator("#p5-message")).toContainText("QUEUE_KEY_LOST");
  const preserved = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open("jarvis-x-p5", 3);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const rows = await new Promise((resolve, reject) => {
      const tx = db.transaction("outbox", "readonly");
      const req = tx.objectStore("outbox").getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows;
  });
  expect(preserved).toHaveLength(1);
  expect(preserved[0]).toHaveProperty("payloadCiphertext");
  expect(preserved[0]).not.toHaveProperty("payload");
});


test("AXION root identity is read back from encrypted local P5 without an XMemo write", async ({ page }) => {
  const remoteWrites = [];
  page.on("request", request => {
    if (request.url().includes("/memory/xmemo/remember")) remoteWrites.push(request.url());
  });
  await page.goto("/index.html");
  await page.getByRole("button", { name: /Offline & evolution/i }).click();
  await expect(page.locator("#p5-axion-identity-verify")).toBeVisible();
  await page.locator("#p5-axion-identity-verify").click();
  await expect(page.locator("#p5-axion-identity-status")).toContainText("VALIDATED");
  await expect(page.locator("#p5-message")).toContainText("XMemo remote sync was NOT performed");
  const record = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("jarvis-x-p5", 3);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction(["outbox", "crypto_keys"], "readonly");
    const rowsRequest = tx.objectStore("outbox").getAll();
    const keyRequest = tx.objectStore("crypto_keys").get("payload-aes-gcm-v1");
    const [rows, keyRow] = await Promise.all([
      new Promise((resolve, reject) => { rowsRequest.onsuccess = () => resolve(rowsRequest.result); rowsRequest.onerror = () => reject(rowsRequest.error); }),
      new Promise((resolve, reject) => { keyRequest.onsuccess = () => resolve(keyRequest.result); keyRequest.onerror = () => reject(keyRequest.error); })
    ]);
    const row = rows.find(item => item.type === "system.identity" && item.idempotencyKey === "jx-local:axion.root.v1");
    if (!row || !keyRow?.key) throw new Error("AXION_P5_RECORD_OR_KEY_MISSING");
    const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(row.payloadIv) }, keyRow.key, row.payloadCiphertext);
    const payload = JSON.parse(new TextDecoder().decode(plaintext));
    db.close();
    return { status: row.status, encrypted: Boolean(row.payloadCiphertext && row.payloadIv) && !Object.hasOwn(row, "payload"), payload };
  });
  expect(record.status).toBe("local_only");
  expect(record.encrypted).toBe(true);
  expect(record.payload).toEqual({
    key: "axion.root.v1",
    value: { schema: "axion.identity.v1", name: "AXION", role: "unified cognitive system and personal cockpit", immutable: true }
  });
  expect(remoteWrites).toEqual([]);
});
