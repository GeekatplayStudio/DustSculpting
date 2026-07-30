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
  assert.match(html, /Polygon density/);
  assert.match(html, />OBJ</);
  assert.match(html, />STL</);
  assert.match(html, /RIGHT \/ ALT\+LEFT/);
  assert.match(html, /Add 500 particles/);
  assert.match(html, /DURABLE HISTORY/);
  assert.match(html, /SculptureWorkflow/);
  assert.match(html, /og\.png/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape/i);
});
