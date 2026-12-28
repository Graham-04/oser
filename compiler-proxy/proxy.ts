import { Buffer } from "node:buffer";

export const publicOrigin = "https://compiler.oser.cc";
// Only the standalone frontend belongs here. Never append a visitor-supplied
// path, query or headers to a private server request.
const assets = new Map([
  ["/", "text/html; charset=utf-8"],
  ["/playground.js", "text/javascript; charset=utf-8"],
  ["/playground.wasm", "application/wasm"],
]);
export const paths = [...assets.keys()];
const policy = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Content-Security-Policy": [
    "default-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'none'",
    "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
    "worker-src 'self' blob:",
    "connect-src 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
  ].join("; "),
};

export function parseSource(input: string) {
  try {
    const url = new URL(input);
    const host = url.hostname.replace(/\.$/, "");
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !host.includes(".") ||
      /(^|\.)(localhost|local|internal|oser\.cc)$/.test(host) ||
      /^[\d.]+$/.test(host) ||
      host !== url.hostname
    )
      return null;
    return url;
  } catch {
    return null;
  }
}

// Resolve redirects privately, including the compiler's hashed file names.
// Never relay a Location header or follow a redirect to another origin.
export async function download(
  url: URL,
  get: typeof fetch,
  signal = AbortSignal.timeout(120000),
  method: "GET" | "HEAD" = "GET",
) {
  for (let hops = 0; hops <= 4; hops++) {
    const result = await get(url.href, {
      method,
      redirect: "manual",
      cache: "no-store",
      headers: { "Accept-Encoding": "identity" },
      signal,
    });
    if (result.status === 200 && (result.body || method === "HEAD"))
      return result;
    await result.body?.cancel();
    const location = result.headers.get("location");
    if (![301, 302, 303, 307, 308].includes(result.status) || !location) break;
    const next = new URL(location, url);
    if (next.origin !== url.origin || next.username || next.password) break;
    url = next;
  }
  throw Error();
}

// Buffer only the small HTML/JS files. Reject error documents and literal
// private hostnames before publishing a single byte of text.
export async function readText(
  response: Response,
  html: boolean,
  host: string,
) {
  const reader = response.body!.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 4 * 1024 * 1024) {
      await reader.cancel();
      throw Error();
    }
    chunks.push(value);
  }
  const bytes = Buffer.concat(chunks, size);
  const text = bytes.toString("utf8");
  if (
    text.toLowerCase().includes(host) ||
    (html
      ? !text.includes("playground.js")
      : !text.includes("Playground") || /^\s*</.test(text))
  )
    throw Error();
  return bytes;
}

// A WASM response can be tens of MiB. Validate the header, then stream with
// backpressure, holding enough bytes to detect a hostname split across chunks.
export async function wasm(body: ReadableStream<Uint8Array>, host: string) {
  const reader = body.getReader();
  const needle = Buffer.from(host);
  const magic = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]);
  let rest = Buffer.alloc(0);
  while (rest.length < magic.length) {
    const { value, done } = await reader.read();
    if (done) throw Error();
    rest = Buffer.concat([rest, value]);
  }
  if (!rest.subarray(0, magic.length).equals(magic)) {
    await reader.cancel();
    throw Error();
  }
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        for (;;) {
          if (rest.includes(needle)) throw Error();
          const take = rest.length - needle.length + 1;
          if (take > 0) {
            const chunk = rest.subarray(0, take);
            rest = Buffer.from(rest.subarray(take));
            controller.enqueue(chunk);
            return;
          }
          const { done, value } = await reader.read();
          if (done) {
            if (rest.length) controller.enqueue(rest);
            controller.close();
            return;
          }
          rest = Buffer.concat([rest, value]);
        }
      } catch {
        controller.error(Error("Compiler download interrupted."));
        await reader.cancel().catch(() => {});
      }
    },
    cancel() {
      return reader.cancel();
    },
  });
}

export async function serve(
  request: Request,
  source: string,
  get: typeof fetch = fetch,
  snapshot?: (
    root: URL,
    path: string,
    headers: Headers,
  ) => Promise<Response | undefined>,
) {
  const head = request.method === "HEAD";
  const fail = (status: number, message: string) =>
    new Response(head ? null : message, {
      status,
      headers: {
        ...policy,
        "Content-Type": "text/plain; charset=utf-8",
        ...(status === 405 ? { Allow: "GET, HEAD" } : {}),
      },
    });
  try {
    const publicUrl = new URL(request.url);
    const path = publicUrl.pathname;
    const mime = assets.get(path);
    if (publicUrl.origin !== publicOrigin || !mime)
      return fail(404, "Not found.");
    if (!head && request.method !== "GET")
      return fail(405, "Read-only preview.");
    const root = parseSource(source);
    if (!root) return fail(503, "The compiler preview is not connected yet.");
    const headers = new Headers({ ...policy, "Content-Type": mime });
    if (snapshot) {
      const response = await snapshot(root, path, new Headers(headers));
      if (response) return response;
    }
    const target = path === "/" ? root : new URL(path.slice(1), root);
    const result = await download(target, get);
    const size = result.headers.get("content-length");
    if (
      path === "/playground.wasm" &&
      !result.headers.get("content-encoding") &&
      size && /^\d+$/.test(size)
    ) headers.set("X-Wasm-Size", size);
    if (head) {
      await result.body!.cancel();
      return new Response(null, { headers });
    }
    const body = path.endsWith(".wasm")
      ? await wasm(result.body!, root.hostname)
      : await readText(result, path === "/", root.hostname);
    return new Response(body, { headers });
  } catch {
    return fail(502, "The compiler preview is temporarily unavailable.");
  }
}
