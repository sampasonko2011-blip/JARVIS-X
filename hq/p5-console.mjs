import { OfflineSyncQueue, createDeterministicIdempotencyKey } from "./offline-sync-queue.mjs";
import { LwwElementSet } from "./crdt-lww-set.mjs";

const $ = (selector) => document.querySelector(selector);
const queue = (() => {
  try { return new OfflineSyncQueue(); } catch { return null; }
})();
const state = { ready: false };

const AXION_ROOT_IDENTITY = Object.freeze({
  schema: "axion.identity.v1",
  name: "AXION",
  role: "unified cognitive system and personal cockpit",
  immutable: true
});

function message(text, kind = "info") {
  const target = $("#p5-message");
  if (!target) return;
  target.textContent = text;
  target.dataset.state = kind;
}
function render(records) {
  const pending = records.filter((item) => item.status === "pending" || item.status === "sending").length;
  const synced = records.filter((item) => item.status === "synced").length;
  $("#p5-pending-count").textContent = String(pending);
  $("#p5-synced-count").textContent = String(synced);
  $("#p5-network-status").textContent = navigator.onLine ? "ONLINE · NO AUTO-SEND" : "OFFLINE";
  $("#p5-db-status").textContent = state.ready ? "AVAILABLE" : "UNAVAILABLE";
  const root = $("#p5-outbox");
  root.replaceChildren();
  if (!records.length) {
    const empty = document.createElement("p");
    empty.textContent = "Outbox empty. No mutation has been queued.";
    root.append(empty);
    return;
  }
  for (const item of records) {
    const row = document.createElement("div");
    row.className = "p5-outbox-item";
    const detail = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = item.type;
    const meta = document.createElement("small");
    meta.textContent = ` · ${item.status.toUpperCase()} · attempts ${item.attempts} · ${new Date(item.createdAt).toLocaleString()}`;
    detail.append(title, meta);
    const key = document.createElement("small");
    key.textContent = `ID ${item.id.slice(0, 12)} · idem ${item.idempotencyKey.slice(0, 18)}`;
    row.append(detail, key);
    if (item.status === "delivery_unknown") {
      const retry = document.createElement("button");
      retry.type = "button"; retry.textContent = "Retry after checking XMemo"; retry.dataset.p5RetryUncertain = item.id;
      row.append(retry);
    }
    root.append(row);
  }
}
async function refresh() {
  if (!queue) {
    state.ready = false;
    render([]);
    message("IndexedDB unavailable in this browser context. No data was queued.", "error");
    return;
  }
  try {
    const records = await queue.list();
    state.ready = true;
    render(records);
  } catch (error) {
    state.ready = false;
    $("#p5-pending-count").textContent = "—";
    $("#p5-synced-count").textContent = "—";
    $("#p5-db-status").textContent = "UNAVAILABLE · DATA PRESERVED";
    const root = $("#p5-outbox");
    root.replaceChildren();
    const warning = document.createElement("p");
    warning.textContent = "Outbox state unavailable. Stored records were not deleted. Do not reset browser storage or the encryption key.";
    root.append(warning);
    message(`Local outbox unavailable: ${error.message}`, "error");
  }
}
$("#p5-axion-identity-verify")?.addEventListener("click", async () => {
  if (!queue) return message("AXION identity verification unavailable: encrypted P5 storage is not available.", "error");
  const button = $("#p5-axion-identity-verify");
  button.disabled = true;
  try {
    await queue.putLocalRecord({ key: "axion.root.v1", value: AXION_ROOT_IDENTITY });
    const stored = await queue.getLocalRecord("axion.root.v1");
    if (JSON.stringify(stored) !== JSON.stringify(AXION_ROOT_IDENTITY)) throw new Error("AXION_IDENTITY_READ_AFTER_WRITE_MISMATCH");
    message("AXION identity stored and read back from encrypted local P5. XMemo remote sync was NOT performed.", "success");
    const status = $("#p5-axion-identity-status");
    if (status) status.textContent = "VALIDATED · local encrypted P5 read-after-write · remote XMemo untouched";
    await refresh();
  } catch (error) {
    message("AXION identity verification failed: " + error.message, "error");
    const status = $("#p5-axion-identity-status");
    if (status) status.textContent = "FAILED · " + error.message;
  } finally {
    button.disabled = false;
  }
});
$("#p5-enqueue")?.addEventListener("click", async () => {
  if (!queue) return refresh();
  try {
    const payload = JSON.parse($("#p5-payload").value);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("Payload must be a JSON object.");
    const idempotencyKey = $("#p5-idempotency").value.trim() || undefined;
    const record = await queue.enqueue({ type: $("#p5-mutation-type").value, payload, idempotencyKey });
    message(record.duplicate ? "Duplicate idempotency key: existing item retained." : "Saved locally as PENDING. No network request was made.", "success");
    await refresh();
  } catch (error) {
    message(`Not queued: ${error.message}`, "error");
  }
});
$("#p5-xmemo-sync")?.addEventListener("click", async () => {
  const consent = $("#p5-xmemo-consent");
  if (!consent?.checked) return message("XMemo sync blocked: explicit consent is required.", "error");
  if (typeof window.jxP5StoreXMemo !== "function") return message("Authenticated HQ-to-XMemo transport is unavailable.", "error");
  if (!queue) return refresh();
  const pending = (await queue.list()).filter((item) => item.status === "pending");
  if (!pending.length) return message("No pending records to send.", "info");
  if (!confirm(`Send ${pending.length} pending record(s) to your linked XMemo account? This sends their contents outside this device.`)) return;
  const button = $("#p5-xmemo-sync");
  button.disabled = true;
  try {
    const result = await queue.flush({
      limit: 10,
      send: async (item) => {
        const content = JSON.stringify({
          source: "JARVIS-X P5 encrypted outbox",
          idempotency_key: item.idempotencyKey,
          mutation_type: item.type,
          payload: item.payload
        });
        if (new TextEncoder().encode(content).byteLength > 11_500) throw new Error("XMEMO_RECORD_TOO_LARGE");
        return await window.jxP5StoreXMemo(content, item.idempotencyKey);
      }
    });
    message(`XMemo handoff result: ${result.sent} stored, ${result.failed} failed. Check XMemo before retrying any ambiguous delivery.`, result.failed ? "error" : "success");
    await refresh();
  } catch (error) {
    message(`XMemo handoff stopped: ${error.message}`, "error");
  } finally {
    button.disabled = false;
  }
});
$("#p5-outbox")?.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-p5-retry-uncertain]");
  if (!button || !queue) return;
  if (!confirm("Only retry if you checked XMemo and confirmed this record was NOT stored. Continue?")) return;
  const ok = await queue.retryUncertain(button.dataset.p5RetryUncertain);
  message(ok ? "Record returned to PENDING after your confirmation. It will not send until you explicitly choose XMemo handoff." : "Record state changed; refresh before retrying.", ok ? "success" : "error");
  await refresh();
});
$("#p5-refresh")?.addEventListener("click", refresh);
$("#p5-recover")?.addEventListener("click", async () => {
  if (!queue) return refresh();
  try {
    const count = await queue.recoverInterrupted();
    message(`Recovered ${count} interrupted send(s) as DELIVERY UNKNOWN. Check XMemo before explicitly retrying.`, count ? "error" : "success");
    await refresh();
  } catch (error) { message(`Recovery failed: ${error.message}`, "error"); }
});
$("#p5-export")?.addEventListener("click", async () => {
  if (!queue) return refresh();
  try {
    const records = await queue.list();
    const blob = new Blob([JSON.stringify({ schema: "jarvis-x.p5-outbox.v1", exportedAt: new Date().toISOString(), records }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "jarvis-x-p5-outbox.json"; anchor.click();
    URL.revokeObjectURL(url);
    message("Local outbox export prepared. Treat the file as sensitive if its payloads contain personal data.", "success");
  } catch (error) { message(`Export failed: ${error.message}`, "error"); }
});
window.addEventListener("jx:memory-mutation", async (event) => {
  if (!queue) return message("Memory change was saved in HQ, but encrypted outbox is unavailable.", "error");
  const note = event.detail;
  if (!note || typeof note.id !== "string" || typeof note.title !== "string" || typeof note.body !== "string") return;
  try {
    const previous = (await queue.list()).filter((item) => item.type === "memory.note.crdt").at(-1);
    const crdt = new LwwElementSet({ actor: "hq-browser", state: previous?.payload?.crdt });
    const record = { id: note.id, title: note.title.slice(0, 240), body: note.body.slice(0, 12000), time: String(note.time ?? "") };
    crdt.add(record);
    const payload = { record, crdt: crdt.export() };
    const causalClock = payload.crdt.history.at(-1)?.clock ?? null;
    const idempotencyKey = await createDeterministicIdempotencyKey({ type: "memory.note.crdt", payload, causalClock });
    await queue.enqueue({ type: "memory.note.crdt", idempotencyKey, metadata: { source: "hq-local-memory", queuedAt: Date.now(), causalClock }, payload });
    message("HQ memory change encrypted and queued locally. No XMemo write or remote sync was performed.", "success");
    await refresh();
  } catch (error) { message(`Memory queue failed: ${error.message}`, "error"); }
});
window.addEventListener("jx:pronote-snapshot", async (event) => {
  if (!queue) return message("PRONOTE snapshot received, but encrypted local outbox is unavailable.", "error");
  const detail = event.detail || {};
  if (detail.schema_version !== "pronote.snapshot.v1" || !Array.isArray(detail.snapshot?.events)) return;
  try {
    const previous = (await queue.list()).filter((item) => item.type === "pronote.snapshot.crdt").at(-1);
    const crdt = new LwwElementSet({ actor: "hq-browser", state: previous?.payload?.crdt });
    const normalized = detail.snapshot.events.slice(0, 250).map((item, index) => ({
      id: String(item.id ?? item.event_id ?? [item.kind, item.start, item.summary, index].join(":")).slice(0, 240),
      kind: String(item.kind ?? "other").slice(0, 80),
      summary: String(item.summary ?? "Événement sans titre").slice(0, 1000),
      start: String(item.start ?? "").slice(0, 80),
      end: String(item.end ?? "").slice(0, 80)
    }));
    for (const item of normalized) crdt.add(item);
    const hash = String(detail.snapshot_hash ?? `local-${detail.generated_at ?? Date.now()}`).replace(/[^a-zA-Z0-9._:-]/g, "").slice(0, 120);
    const payload = { schema_version: detail.schema_version, snapshot_hash: hash, events: normalized, crdt: crdt.export() };
    const causalClock = payload.crdt.history.at(-1)?.clock ?? null;
    const idempotencyKey = await createDeterministicIdempotencyKey({ type: "pronote.snapshot.crdt", payload, causalClock });
    await queue.enqueue({
      type: "pronote.snapshot.crdt",
      idempotencyKey,
      metadata: { schema_version: detail.schema_version, generated_at: detail.generated_at ?? null, source: "authenticated-pronote-read", causalClock },
      payload
    });
    message("Authenticated PRONOTE snapshot encrypted and queued locally. No remote write or sync was performed.", "success");
    await refresh();
  } catch (error) {
    message(`PRONOTE local queue failed: ${error.message}`, "error");
  }
});
window.addEventListener("online", refresh);
window.addEventListener("offline", refresh);
if (queue) {
  queue.recoverInterrupted().then(refresh).catch((error) => message(`Local recovery unavailable: ${error.message}`, "error"));
} else {
  refresh();
}
