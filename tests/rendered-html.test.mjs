import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the DustForge product shell", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>DustForge — Durable particle sculpting<\/title>/i);
  assert.match(html, /DUSTFORGE/);
  assert.match(html, /GPU POINTS/);
  assert.match(html, /SOLIDIFY/);
  assert.match(html, /Air hose/);
  assert.match(html, /Air flow behavior/);
  assert.match(html, /Particle color mode/);
  assert.match(html, /Particle trail intensity/);
  assert.match(html, /Particle trail length/);
  assert.match(html, /Persistent 3D emitter type/);
  assert.match(html, /LEFT place\/select\/drag/);
  assert.match(html, /marker remove/);
  assert.match(html, /3D emitter placement depth/);
  assert.match(html, /3D speaker frequency/);
  assert.match(html, /Each speaker has its own area, power, frequency/);
  assert.match(html, /Cannon/);
  assert.match(html, /Show field markers/);
  assert.match(html, /Gravity effector gain/);
  assert.match(html, /Repulsion effector gain/);
  assert.match(html, /Master speaker effector gain/);
  assert.match(html, /Field center softening/);
  assert.match(html, /CLEAR ALL EMITTERS/);
  assert.match(html, /Combined global center effectors/);
  assert.match(html, /Select multiple effects to combine/);
  assert.match(html, /Galaxy/);
  assert.match(html, /Global effector strength/);
  assert.match(html, /Critical cluster size/);
  assert.match(html, /Critical mass threshold/);
  assert.match(html, /Critical mass explosion power/);
  assert.match(html, /Load music file/);
  assert.match(html, /Sound force sensitivity/);
  assert.match(html, /3D FORCE/);
  assert.match(html, /RECORD VIDEO/);
  assert.match(html, /Camera animation and screen pan controls/);
  assert.match(html, /Automatic camera orbit direction and speed/);
  assert.match(html, /Camera screen pan horizontal/);
  assert.match(html, /Camera screen pan vertical/);
  assert.match(html, /Particle collisions/);
  assert.match(html, /four fading children per collision/);
  assert.match(html, /Solidification style/);
  assert.match(html, /ORGANIC GOO/);
  assert.match(html, />BURST</);
  assert.match(html, /Surface density/);
  assert.match(html, /Organic goo character/);
  assert.match(html, />OBJ</);
  assert.match(html, />STL</);
  assert.match(html, /elsewhere orbit/);
  assert.match(html, /Add 500 particles/);
  assert.match(html, /DURABLE HISTORY/);
  assert.match(html, /SculptureWorkflow/);
  assert.match(html, /og\.png/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape/i);
});

test("workspace layout remains contained inside the visible app height", async () => {
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const source = await readFile(new URL("../app/DustForge.tsx", import.meta.url), "utf8");

  assert.match(css, /grid-template-rows:\s*44px minmax\(0,\s*1fr\) 54px/);
  assert.match(css, /html\s*\{[^}]*position:\s*relative[^}]*overflow:\s*hidden/s);
  assert.match(css, /html\s*\{[^}]*min-height:\s*100vh/s);
  assert.match(css, /body\s*\{[^}]*position:\s*absolute[^}]*inset:\s*0[^}]*overflow:\s*hidden/s);
  assert.match(css, /body\s*\{[^}]*min-height:\s*100vh/s);
  assert.match(css, /\.app-shell\s*\{[^}]*position:\s*absolute[^}]*inset:\s*0/s);
  assert.match(css, /\.app-shell\s*\{[^}]*height:\s*100%[^}]*min-height:\s*100vh[^}]*max-height:\s*none[^}]*overflow:\s*clip/s);
  assert.match(css, /\.workspace\s*\{[^}]*height:\s*100%[^}]*overflow:\s*hidden/s);
  assert.match(css, /\.viewport\s*\{[^}]*height:\s*100%[^}]*min-height:\s*0/s);
  assert.match(css, /\.timeline\s*\{[^}]*height:\s*100%[^}]*overflow:\s*hidden/s);
  assert.match(css, /\.music-upload\s*\{[^}]*position:\s*relative[^}]*overflow:\s*hidden/s);
  assert.match(css, /\.music-upload input\s*\{[^}]*position:\s*absolute[^}]*inset:\s*0[^}]*width:\s*100%[^}]*height:\s*100%/s);
  assert.match(source, /window\.history\.scrollRestoration = "manual"/);
  assert.match(source, /window\.scrollTo\(0,\s*0\)/);
  assert.doesNotMatch(css, /\.app-shell\s*\{[^}]*position:\s*fixed/s);
  assert.doesNotMatch(css, /100dvh/);
  assert.doesNotMatch(css, /\.app-shell\s*\{[^}]*min-height:\s*(?:560|640)px/s);
});
