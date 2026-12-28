import { createHash } from "node:crypto";
import { download, readText, wasm } from "./proxy.ts";

type Build = {
  id: string;
  page: string;
  script: string;
  binary: string;
  textHash: string;
  validator: string;
  checked: number;
};
type Index = { current: Build; previous?: Build };
type State = { index: Index; etag: string };

const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const files = (b: Build) => [b.page, b.script, b.binary];
const cookie = "__Host-oserCompiler";

async function readIndex(
  bucket: R2Bucket,
  key: string,
): Promise<State | undefined> {
  const object = await bucket.get(key);
  if (object) return { index: await object.json<Index>(), etag: object.etag };
}

// Check section boundaries even for a chunked download with no Content-Length.
// This detects truncated files. It does not run any untrusted compiler code.
function wasmSections() {
  let skip = 8,
    shift = -1,
    size = 0,
    code = false;
  return {
    accept(bytes: Uint8Array) {
      let i = 0;
      while (i < bytes.length) {
        if (skip) {
          const count = Math.min(skip, bytes.length - i);
          skip -= count;
          i += count;
        } else if (shift === -1) {
          const section = bytes[i++];
          if (section > 13) throw Error();
          if (section === 10) code = true;
          shift = size = 0;
        } else {
          const byte = bytes[i++];
          if (shift > 28) throw Error();
          size += (byte & 127) * 2 ** shift;
          if (byte & 128) shift += 7;
          else {
            skip = size;
            shift = -1;
          }
        }
      }
    },
    complete() {
      return code && !skip && shift === -1;
    },
  };
}

// Keep at most one part in memory and never publish an unfinished upload.
async function storeWasm(
  bucket: R2Bucket,
  key: string,
  response: Response,
  host: string,
) {
  const body = await wasm(response.body!, host);
  const reader = body.getReader();
  const expected =
    !response.headers.get("content-encoding") &&
    Number(response.headers.get("content-length"));
  const upload = await bucket.createMultipartUpload(key);
  const parts: R2UploadedPart[] = [];
  const buffer = new Uint8Array(8 * 1024 * 1024);
  const sections = wasmSections();
  let count = 0,
    total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 128 * 1024 * 1024) throw Error();
      sections.accept(value);
      for (let i = 0; i < value.length;) {
        const n = Math.min(value.length - i, buffer.length - count);
        buffer.set(value.subarray(i, i + n), count);
        count += n;
        i += n;
        if (count === buffer.length) {
          parts.push(await upload.uploadPart(parts.length + 1, buffer));
          count = 0;
        }
      }
    }
    if (!sections.complete() || (expected && total !== expected)) throw Error();
    if (count)
      parts.push(
        await upload.uploadPart(parts.length + 1, buffer.subarray(0, count)),
      );
    await upload.complete(parts);
  } catch {
    await Promise.allSettled([reader.cancel(), upload.abort()]);
    throw Error();
  }
}

function binaryTag(response: Response) {
  // HEAD can omit the length returned by GET. A strong ETag stands alone.
  const etag = response.headers.get("etag");
  if (etag && !etag.startsWith("W/")) return digest(etag);
  const tag = response.headers.get("last-modified") || etag;
  return tag ? digest(tag + "/" + response.headers.get("content-length")) : "";
}

async function refresh(
  bucket: R2Bucket,
  root: URL,
  key: string,
  state: State | undefined,
  get: typeof fetch,
) {
  const old = state?.index.current;
  const signal = AbortSignal.timeout(old ? 4500 : 20000);
  const url = new URL("playground.wasm", root);
  // Check the binary in parallel without downloading 45 MiB on every visit.
  // Origins that do not implement HEAD get an ordinary GET below.
  const [page, script, probe] = await Promise.all([
    download(root, get, signal).then((r) => readText(r, true, root.hostname)),
    download(new URL("playground.js", root), get, signal).then((r) =>
      readText(r, false, root.hostname),
    ),
    old ? download(url, get, signal, "HEAD").catch(() => null) : null,
  ]);
  if (signal.aborted) throw Error();
  const textHash = createHash("sha256")
    .update(page)
    .update(script)
    .digest("hex");
  const now = Date.now();
  // A server without validators gets a full binary refresh at least once a
  // minute when visited. A changed editor always triggers an immediate check.
  const matches = (tag: string) =>
    old &&
    (tag
      ? tag === old.validator
      : !old.validator &&
        old.textHash === textHash &&
        now - old.checked < 60000);
  let validator = probe ? binaryTag(probe) : "";
  let binary: Response | undefined;
  if (!probe || !matches(validator)) {
    binary = await download(
      url,
      get,
      AbortSignal.timeout(old ? 30000 : 120000),
    );
    validator = binaryTag(binary);
    if (matches(validator)) {
      await binary.body!.cancel();
      binary = undefined;
    }
  }
  if (!binary && old?.textHash === textHash) return state!.index;
  const id = crypto.randomUUID();
  const base = key + "/" + id;
  const next: Build = {
    id,
    textHash,
    validator,
    checked: now,
    page: base + "/page",
    script: base + "/script",
    binary: binary ? base + "/binary" : old!.binary,
  };
  const staged = [next.page, next.script];
  if (binary) staged.push(next.binary);
  const index = { current: next, previous: old };
  try {
    if (binary) await storeWasm(bucket, next.binary, binary, root.hostname);
    await bucket.put(next.page, page);
    await bucket.put(next.script, script);
  } catch {
    await bucket.delete(staged).catch(() => {});
    throw Error();
  }
  // Competing refreshes must never roll the live pointer back. On an
  // ambiguous write failure leave staged objects intact in case it committed.
  const written = await bucket.put(key, JSON.stringify(index), {
    onlyIf: state ? { etagMatches: state.etag } : { etagDoesNotMatch: "*" },
  });
  if (!written) {
    await bucket.delete(staged).catch(() => {});
    return (await readIndex(bucket, key))?.index;
  }
  if (state?.index.previous && old) {
    const keep = new Set([...files(old), ...files(next)]);
    const expired = files(state.index.previous).filter((k) => !keep.has(k));
    if (expired.length) await bucket.delete(expired).catch(() => {});
  }
  return index;
}

// Called only after the usual host, path, method and secret checks. A change
// of private source gets a new namespace. No private URL enters R2 metadata.
export async function snapshot(
  bucket: R2Bucket,
  request: Request,
  root: URL,
  path: string,
  headers: Headers,
  get: typeof fetch = fetch,
) {
  const key = "v1/" + digest(root.href);
  try {
    const state = await readIndex(bucket, key);
    let index = state?.index;
    let status = "snapshot";
    if (path === "/" && request.method === "GET") {
      try {
        index = await refresh(bucket, root, key, state, get);
        status = "live";
      } catch {
        if (!index) return undefined;
        status = "fallback";
      }
    }
    if (!index) return undefined;
    // Keep dependent requests on the same build across an overlapping deploy.
    // The cookie contains only a random version and never goes upstream.
    const pinned = request.headers
      .get("cookie")
      ?.split(/;\s*/)
      .includes(cookie + "=" + index.previous?.id);
    const build =
      path !== "/" && pinned && index.previous ? index.previous : index.current;
    const file =
      path === "/"
        ? build.page
        : path === "/playground.js"
          ? build.script
          : build.binary;
    const object = await bucket.get(file);
    if (!object) return undefined;
    // The progress meter counts decoded bytes, even on compressed transfers.
    if (path === "/playground.wasm")
      headers.set("X-Wasm-Size", String(object.size));
    headers.set("X-Compiler-Source", status);
    headers.set("X-Compiler-Build", build.id);
    if (path === "/" && request.method === "GET") {
      headers.set(
        "Set-Cookie",
        cookie +
          "=" +
          build.id +
          "; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=3600",
      );
    }
    if (request.method === "HEAD") await object.body.cancel();
    return new Response(request.method === "HEAD" ? null : object.body, {
      headers,
    });
  } catch {
    // Storage outages must not disable an otherwise healthy live proxy.
    return undefined;
  }
}
