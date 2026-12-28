import assert from "node:assert/strict";
import { test } from "node:test";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { Miniflare, Response as WorkerResponse } from "miniflare";
import { setupServer, preflight } from "./setup.mjs";
import { publicOrigin } from "./proxy.ts";

const source = "https://example.test/";
// Minimal code section followed by a 9 MiB custom section for multipart R2.
const binary = Buffer.concat([
  Buffer.from([0, 97, 115, 109, 1, 0, 0, 0, 10, 1, 0, 0, 129, 128, 192, 4, 0]),
  Buffer.alloc(9 * 1024 * 1024, 23),
]);
const samples = {
  "/": '<script src="playground.js"></script>',
  "/playground.js": "export class Playground {}",
  "/playground.wasm": binary,
};

test("Worker serves a complete R2 release during outages and replaces it on recovery", async (t) => {
  assert.ok(WebAssembly.validate(binary));
  let mode = "normal";
  const assets = { ...samples };
  let tag = "1";
  let binaryGets = 0;
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const cfg = JSON.parse(read("wrangler.jsonc"));
  const mf = new Miniflare({
    cf: false,
    logRequests: false,
    workers: [
      {
        config: {
          name: cfg.name,
          compatibilityDate: cfg.compatibility_date,
          compatibilityFlags: cfg.compatibility_flags,
          manifest: {
            mainModule: "worker.js",
            modules: {
              "worker.js": {
                type: "esm",
                contents: read(".wrangler/bundle/worker.js"),
              },
            },
          },
          env: {
            COMPILER_URL: { type: "text", value: source },
            BUILDS: { type: "r2", name: "test-cache" },
          },
        },
        dev: {
          outboundService: {
            type: "fetcher",
            handler: (request) => {
              const url = new URL(request.url);
              assert.equal(url.origin + "/", source);
              if (mode === "offline")
                return new WorkerResponse("Unavailable", { status: 503 });
              if (mode === "missing" && url.pathname === "/playground.js")
                return new WorkerResponse(null, { status: 404 });
              if (request.method === "HEAD") {
                if (mode === "no-head")
                  return new WorkerResponse(null, { status: 405 });
                return new WorkerResponse(null, {
                  headers: {
                    ETag: tag,
                    "Content-Length": String(assets[url.pathname].length),
                  },
                });
              }
              if (url.pathname === "/playground.wasm") binaryGets++;
              return new WorkerResponse(assets[url.pathname], {
                headers: { ETag: tag },
              });
            },
          },
        },
      },
    ],
  });
  t.after(() => mf.dispose());
  const page = async (status, html) => {
    const response = await mf.dispatchFetch(publicOrigin + "/");
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-compiler-source"), status);
    assert.equal(await response.text(), html);
    return response.headers.get("x-compiler-build");
  };
  const id = await page("live", samples["/"]);
  assert.equal(await page("live", samples["/"]), id);
  assert.equal(binaryGets, 1);
  mode = "no-head";
  assert.equal(await page("live", samples["/"]), id);
  assert.equal(binaryGets, 2);
  mode = "offline";
  assert.equal(await page("fallback", samples["/"]), id);
  for (const [path, bytes] of Object.entries(samples)) {
    const response = await mf.dispatchFetch(publicOrigin + path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-compiler-build"), id);
    assert.equal(
      response.headers.get("cross-origin-embedder-policy"),
      "require-corp",
    );
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(
      response.headers.get("x-wasm-size"),
      path === "/playground.wasm" ? String(binary.length) : null,
    );
    const data = Buffer.from(await response.arrayBuffer());
    assert.ok(data.equals(Buffer.from(bytes)));
  }
  assert.equal((await mf.dispatchFetch(publicOrigin + "/api/me")).status, 404);
  assert.equal(
    (await mf.dispatchFetch(publicOrigin + "/", { method: "POST" })).status,
    405,
  );
  mode = "missing";
  tag = "2";
  assets["/"] += " v2";
  assets["/playground.js"] += " // v2";
  assert.equal(await page("fallback", samples["/"]), id);
  mode = "normal";
  assets["/playground.wasm"] = binary.subarray(0, binary.length - 60);
  assert.equal(await page("fallback", samples["/"]), id);
  assets["/playground.wasm"] = binary;
  const second = await page("live", assets["/"]);
  assert.notEqual(second, id);
  const js = publicOrigin + "/playground.js";
  assert.equal(
    await (await mf.dispatchFetch(js)).text(),
    assets["/playground.js"],
  );
  assert.equal(
    await (
      await mf.dispatchFetch(js, {
        headers: { cookie: "__Host-oserCompiler=" + id },
      })
    ).text(),
    samples["/playground.js"],
  );
  assets["/"] += " v3";
  const third = await page("live", assets["/"]);
  assert.notEqual(third, second);
  mode = "offline";
  assert.equal(await page("fallback", assets["/"]), third);
  const saved = await (await mf.getR2Bucket("BUILDS")).list();
  assert.equal(saved.objects.length, 6);
  assert.ok(saved.objects.every((file) => !file.key.includes("example.test")));
});

test("setup requires a same-origin request and one-time token, rejects bad builds and never echoes inputs", async (t) => {
  let writes = 0;
  const s = setupServer({
    check: (url) =>
      preflight(
        url,
        async (target) =>
          new Response(
            target.startsWith(source)
              ? samples[new URL(target).pathname]
              : "private",
          ),
      ),
    publish: async (url) => {
      assert.equal(url, source);
      writes++;
    },
    confirm: async (hashes) => hashes.length === 3,
  });
  s.listen(0, "127.0.0.1");
  await once(s, "listening");
  t.after(() => s.close());
  const origin = "http://127.0.0.1:" + s.address().port;
  const html = await (await fetch(origin)).text();
  assert.match(html, /type="password"/);
  const key = html.match(/name="setup" content="([^"]+)"/)[1];
  const post = (url, headers = {}) =>
    fetch(origin + "/connect", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
        "X-Setup": key,
        ...headers,
      },
      body: JSON.stringify({ url }),
    });
  assert.equal(
    (await post(source, { Origin: "https://elsewhere.example" })).status,
    403,
  );
  assert.equal((await post(source, { "X-Setup": "incorrect" })).status, 403);
  assert.equal((await fetch(origin + "/connect")).status, 403);
  assert.match(await (await post("bad")).text(), /invalid/);
  const error = await (await post("https://denied.example/")).text();
  assert.match(error, /unavailable/);
  assert.doesNotMatch(error, /denied|example/);
  assert.equal(writes, 0);
  const result = await (await post(source)).text();
  assert.doesNotMatch(result, /example|https/);
  assert.match(result, /live/);
  assert.equal(writes, 1);
  assert.equal(s.listening, false);
});
