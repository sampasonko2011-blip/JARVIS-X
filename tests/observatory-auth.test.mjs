import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
test("Observatory badge reuses the existing tab-scoped HQ auth session",async()=>{
 const auth=await readFile(new URL("../hq/observatory-auth.js",import.meta.url),"utf8");
 const hq=await readFile(new URL("../hq/hq.js",import.meta.url),"utf8");
 assert.match(auth,/jx-auth-session/);assert.match(auth,/auth\/v1\/user/);
 assert.match(hq,/jx-auth-session/);assert.match(hq,/jx:auth-session-state/);
 assert.doesNotMatch(auth,/createClient|supabase\.createClient|getSession\(/);
});
test("session badge opens the existing APEX authentication controls",async()=>{
 const auth=await readFile(new URL("../hq/observatory-auth.js",import.meta.url),"utf8");
 const localChat=await readFile(new URL("../hq/local-chat-v42.js",import.meta.url),"utf8");
 assert.ok(auth.includes("./local-chat.html?jx-auth=1"));
 assert.ok(localChat.includes("jx-auth"));
 assert.match(localChat,/jx42-engine-modal/);
});
test("duplicate mode and dock buttons are removed without removing workspace iframes",async()=>{
 const html=await readFile(new URL("../hq/observatory.html",import.meta.url),"utf8");
 const panels=await readFile(new URL("../hq/observatory-v29.js",import.meta.url),"utf8");
 assert.doesNotMatch(html,/data-v29-add="chat">CHAT HUD/);
 assert.match(html,/data-v29-add="chat"/);assert.match(html,/data-v29-add="image"/);
 assert.ok(panels.includes("new URL(deployedRoot?'./hq/index.html':'./index.html',location.href).href"));assert.match(panels,/embeddedIndex\+'\?jx-embed='/);assert.match(panels,/link\.href=embeddedIndex\+'\?jx-embed=sync'/);assert.doesNotMatch(panels,/\.\/hq\/index\.html\?jx-embed=/);assert.match(panels,/type==='pronote'\|\|type==='clicky'/);
});
