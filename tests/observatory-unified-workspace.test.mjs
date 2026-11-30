import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("Spatial Observatory uses a single responsive workspace and preserves the LOCK IN panel contract", async () => {
  const [html, panels, lockIn, v32, css, v54] = await Promise.all([
    read("../hq/observatory.html"),
    read("../hq/observatory-v29.js"),
    read("../hq/lock-in.mjs"),
    read("../hq/observatory-v32.js"),
    read("../hq/interstellar-v31.css"),
    read("../hq/v54-observatory.js")
  ]);
  assert.match(html, /<title>JARVIS-X \/\/ Spatial Observatory<\/title>/);
  assert.doesNotMatch(html, /id="astrolabe"|NEURAL CONSTELLATION \/\/ VISUAL CORE/);
  assert.match(html, /v54-observatory\.js/);
  assert.match(html, /id="v29-panels" class="v29-panels"/);
  assert.match(panels, /el\('article','v29-panel'\)/);
  assert.match(lockIn, /#v29-panels \.v29-panel/);
  assert.doesNotMatch(v32, /01 \/\/ NEURAL & AGENTS MATRIX|02 \/\/ COMMAND & QUICK CHAT|function makePanel\(/);
  assert.match(v32, /function pulse40\(/);
  assert.match(v54, /jx54-diagnostics/);
  assert.match(v54, /jx54-cloud/);
  assert.doesNotMatch(v54, /NEURAL CONSTELLATION \/\/ VISUAL CORE|jx-v54-orb/);
  assert.match(html, /id="jx-interstellar-v30"/);
  assert.doesNotMatch(css, /\.v29-panel\.jx-v31-positioned\s*\{[^}]*top:\s*180px/s);
  assert.match(css, /\.jx-workspace-grid\s*\{[^}]*grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/s);
  assert.match(css, /@media\(max-width:900px\)\{\.jx-workspace-grid\s*\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});

test("Eight workspace destinations are explicit and embedded views map to real HQ sections", async () => {
  const [html, panels, embed] = await Promise.all([
    read("../hq/observatory.html"),
    read("../hq/observatory-v29.js"),
    read("../hq/observatory-embed.js")
  ]);
  for (const key of ["chat","clicky","image","pronote","perception","artifact","memory","governance"]) {
    assert.match(html, new RegExp('data-v29-add="' + key + '"'));
    assert.match(panels, new RegExp(key + ":"));
  }
  for (const view of ["images","perception","forge","p5","sync","upgrades","workspace","clicky"]) {
    assert.match(embed, new RegExp(view + ': "' + view + '"|"' + view + '"'));
  }
  assert.match(panels, /dedicated executable Artifact Sandbox is not exposed as a standalone HQ view yet/);
  assert.match(panels, /embeddedIndex=new URL\('\.\/index\.html',location\.href\)\.href/);
  assert.ok(panels.includes("embeddedIndex+'?jx-embed='"), "embedded routes must resolve in both Pages and hq-root E2E");
});

test("removed visual controls do not break Observatory boot and signed-out state is explicit", async () => {
  const [script, auth, html] = await Promise.all([
    read("../hq/observatory.js"),
    read("../hq/observatory-auth.js"),
    read("../hq/observatory.html")
  ]);
  assert.doesNotMatch(script, /\$\('astrolabe'\)\.onclick|\$\('astrolabe'\)\.onkeydown/);
  assert.match(script, /function pulse\([^]*?if\(!s\)return/);
  assert.match(auth, /STANDBY · SIGN IN REQUIRED/);
  assert.match(html, /STANDBY · SIGN IN REQUIRED/);
});
