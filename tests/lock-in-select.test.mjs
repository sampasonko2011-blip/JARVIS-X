import test from "node:test";
import assert from "node:assert/strict";
import { selectPanel } from "../hq/lock-in-select.mjs";

const connectedIds = ["chat", "pronote"];

test("no selection or interaction returns null", () => {
  assert.equal(selectPanel({ dockSelection: null, userInteraction: null, connectedIds }), null);
});

test("newer dock selection wins over older panel interaction", () => {
  assert.equal(selectPanel({
    dockSelection: { id: "pronote", seq: 2 },
    userInteraction: { id: "chat", seq: 1 },
    connectedIds
  }), "pronote");
});

test("newer iframe interaction wins over older dock selection", () => {
  assert.equal(selectPanel({
    dockSelection: { id: "pronote", seq: 1 },
    userInteraction: { id: "chat", seq: 3 },
    connectedIds
  }), "chat");
});

test("disconnected panel intents are ignored in favor of a connected intent", () => {
  assert.equal(selectPanel({
    dockSelection: { id: "chat", seq: 2 },
    userInteraction: { id: "pronote", seq: 1 },
    connectedIds: ["pronote"]
  }), "pronote");
  assert.equal(selectPanel({
    dockSelection: { id: "chat", seq: 2 },
    userInteraction: null,
    connectedIds: ["pronote"]
  }), null);
});

test("historical data-jx-focused marker alone is not a selection input", () => {
  assert.equal(selectPanel({
    dockSelection: null,
    userInteraction: null,
    connectedIds,
    historicalFocusedId: "chat"
  }), null);
});

test("monotone sequence increments strictly and resolves the newest intent", () => {
  let seq = 0;
  const dockSelection = { id: "pronote", seq: ++seq };
  const userInteraction = { id: "chat", seq: ++seq };
  assert.ok(userInteraction.seq > dockSelection.seq);
  assert.equal(selectPanel({ dockSelection, userInteraction, connectedIds }), "chat");
});

test("equal sequence values fail open defensively", () => {
  assert.equal(selectPanel({
    dockSelection: { id: "pronote", seq: 7 },
    userInteraction: { id: "chat", seq: 7 },
    connectedIds
  }), null);
});
