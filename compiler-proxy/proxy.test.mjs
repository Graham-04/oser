import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSource, publicOrigin, serve } from "./proxy.ts";

const upstream = "https://upstream.example/path/";
const req = (path, init) => new Request(publicOrigin + path, init);
const page = '<!doctype html><script src="./playground.js"></script>';
const magic = Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0);

test("only fixed files and read-only requests can reach the configured host", async () => {
  let attempted = false;
  const blocked = async () => {
    attempted = true;
    throw Error();
  };
  for (const path of [
    "/api/me",
    "/admin",
    "//elsewhere.example",
    "/.env",
    "/%2Fadmin",
    "/playground.js.map",
  ]) {
    assert.equal((await serve(req(path), upstream, blocked)).status, 404);
  }
  assert.equal(
    (await serve(req("/", { method: "POST" }), upstream, blocked)).status,
    405,
  );
  assert.equal(
    (await serve(new Request("https://other.example/"), upstream, blocked))
      .status,
    404,
  );
  assert.equal((await serve(req("/"), undefined, blocked)).status, 503);
  for (const value of [
    "http://example.org",
    "https://localhost",
    "https://127.0.0.1",
    "https://compiler.oser.cc/",
    "https://user:pw@other.example/",
    upstream + "?auth=token",
  ]) {
    assert.equal(parseSource(value), null);
  }
  assert.equal(attempted, false);
});

test("HTML is unchanged, isolated and fresh without forwarding secrets or cookies", async () => {
  const response = await serve(
    req("/?foo=bar", {
      headers: { Cookie: "session=secret", Authorization: "private" },
    }),
    upstream,
    async (url, init) => {
      assert.equal(url, upstream);
      assert.equal(init.redirect, "manual");
      assert.equal(init.cache, "no-store");
      assert.deepEqual(
        [...new Headers(init.headers)],
        [["accept-encoding", "identity"]],
      );
      return new Response(page, {
        headers: {
          "Set-Cookie": "private",
          Server: "private",
          Refresh: upstream,
          Link: upstream,
          Location: upstream,
          "Access-Control-Allow-Origin": "*",
        },
      });
    },
  );
  assert.equal(await response.text(), page);
  for (const h of [
    "set-cookie",
    "server",
    "refresh",
    "link",
    "location",
    "access-control-allow-origin",
  ])
    assert.equal(response.headers.has(h), false);
  assert.equal(
    response.headers.get("cross-origin-opener-policy"),
    "same-origin",
  );
  assert.equal(
    response.headers.get("cross-origin-embedder-policy"),
    "require-corp",
  );
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("redirects stay server-side and on the same upstream origin", async () => {
  let count = 0;
  const response = await serve(req("/playground.js"), upstream, async (url) => {
    if (!count++) {
      assert.equal(url, upstream + "playground.js");
      return Response.redirect(upstream + "v2.js");
    }
    assert.equal(url, upstream + "v2.js");
    return new Response("export class Playground {}");
  });
  assert.equal(await response.text(), "export class Playground {}");
  assert.equal(count, 2);
  assert.equal(response.headers.has("location"), false);
});

test("redirects, exceptions, upstream errors and reflected hostnames fail closed", async () => {
  for (const get of [
    () => Response.redirect("https://other.example"),
    () => Response.redirect(upstream),
    () => {
      throw Error(upstream);
    },
    () => new Response(upstream, { status: 502 }),
    () => new Response(page + upstream.toUpperCase()),
    () => new Response("not the IDE"),
    () => new Response(page + "x".repeat(4 * 1024 * 1024)),
  ]) {
    const result = await serve(req("/"), upstream, get);
    assert.equal(result.status, 502);
    assert.doesNotMatch(await result.text(), /upstream|example/);
  }
});

test("direct WASM delivery allows compression and reports only a known decoded size", async () => {
  for (const [headers, expected] of [
    [{ "Content-Length": String(magic.length) }, String(magic.length)],
    [{ "Content-Encoding": "gzip", "Content-Length": "28" }, null],
    [{}, null],
  ]) {
    const response = await serve(
      req("/playground.wasm"),
      upstream,
      () => new Response(magic, { headers }),
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("x-wasm-size"), expected);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), magic);
  }
});

test("WASM streams byte for byte and blocks a hostname across chunk boundaries", async () => {
  const run = (chunks) =>
    serve(
      req("/playground.wasm"),
      upstream,
      () =>
        new Response(
          new ReadableStream({
            start(c) {
              for (const b of chunks) c.enqueue(b);
              c.close();
            },
          }),
        ),
    );
  const pieces = [
    magic.slice(0, 2),
    magic.slice(2),
    Buffer.alloc(80000, 3),
    Buffer.from("end"),
  ];
  const result = await run(pieces);
  assert.equal(result.headers.get("content-type"), "application/wasm");
  assert.deepEqual(
    Buffer.from(await result.arrayBuffer()),
    Buffer.concat(pieces),
  );
  const hidden = await run([
    magic,
    Buffer.from("1234567890upstr"),
    Buffer.from("eam.example"),
  ]);
  await assert.rejects(hidden.arrayBuffer());
  assert.equal((await run([Buffer.from("server error")])).status, 502);
});
