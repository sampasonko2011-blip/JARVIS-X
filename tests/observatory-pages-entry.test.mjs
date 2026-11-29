import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("GitHub Pages publishes Spatial Observatory at root and retains the internal HQ", async () => {
  const workflow = await readFile(new URL("../.github/workflows/deploy-hq-pages.yml", import.meta.url), "utf8");
  const copyRuntime = workflow.indexOf("cp -R hq/. _site/");
  const rootEntry = workflow.indexOf("cp hq/observatory.html _site/index.html");
  const internalHQ = workflow.indexOf("cp -R hq/. _site/hq/");
  assert.ok(internalHQ >= 0, "the internal /hq/ runtime must be retained");
  assert.ok(copyRuntime >= 0, "the runtime assets must be copied to the Pages root");
  assert.ok(rootEntry > copyRuntime, "Spatial Observatory must overwrite the copied legacy index");
  assert.match(workflow, /grep -q '<title>JARVIS-X \/\/ Spatial Observatory<\/title>' _site\/index\.html/);
  assert.match(workflow, /test -f _site\/hq\/index\.html/);
  assert.match(workflow, /grep -q '<title>JARVIS-X HQ<\/title>' _site\/hq\/index\.html/);
});
