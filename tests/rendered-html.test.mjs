import assert from "node:assert/strict";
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
  assert.match(html, /Cannon/);
  assert.match(html, /Show field markers/);
  assert.match(html, /Gravity effector gain/);
  assert.match(html, /Repulsion effector gain/);
  assert.match(html, /Speaker effector gain/);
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
  assert.match(html, /Polygon density/);
  assert.match(html, />OBJ</);
  assert.match(html, />STL</);
  assert.match(html, /elsewhere orbit/);
  assert.match(html, /Add 500 particles/);
  assert.match(html, /DURABLE HISTORY/);
  assert.match(html, /SculptureWorkflow/);
  assert.match(html, /og\.png/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape/i);
});
