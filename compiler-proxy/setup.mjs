// One-shot loopback UI. No source URL is passed on the command line, written
// to a file, reflected to the client, or included in diagnostics.
import { createServer } from "node:http";
import { get } from "node:https";
import { Resolver } from "node:dns/promises";
import { readFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { parseSource, paths, publicOrigin, serve } from "./proxy.ts";

const host = "127.0.0.1";
const here = new URL("./", import.meta.url);

async function saveSecret(url) {
  // Use the same Wrangler account as this checkout's Pages deployment.
  const account =
    process.env.CLOUDFLARE_ACCOUNT_ID ||
    JSON.parse(
      await readFile(
        new URL("../node_modules/.cache/wrangler/pages.json", here),
        "utf8",
      ),
    ).account_id;
  if (!account) throw Error();
  await new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        "../node_modules/wrangler/bin/wrangler.js",
        "secret",
        "put",
        "COMPILER_URL",
      ],
      {
        cwd: here,
        env: {
          ...process.env,
          CLOUDFLARE_ACCOUNT_ID: account,
          WRANGLER_WRITE_LOGS: "false",
          WRANGLER_LOG_SANITIZE: "true",
          WRANGLER_SEND_METRICS: "false",
          CI: "true",
        },
        timeout: 120000,
        stdio: ["pipe", "ignore", "ignore"],
      },
    );
    child.once("error", reject);
    child.stdin.on("error", reject);
    child.once("close", (code) => (code === 0 ? resolve() : reject(Error())));
    child.stdin.end(url);
  });
}

async function digest(stream) {
  const hash = createHash("sha256");
  for await (const chunk of stream) hash.update(chunk);
  return hash.digest("hex");
}

export async function preflight(url, request = fetch) {
  const checks = [];
  for (const path of paths) {
    const response = await serve(
      new Request(publicOrigin + path),
      url,
      request,
    );
    if (response.status !== 200) throw Error();
    checks.push(await digest(response.body));
  }
  return checks;
}

// A new hostname may still have a negative DNS cache on this Mac. Only the
// public preview hostname can go to this resolver. HTTPS still checks its name.
async function publicDigest(path) {
  function load(address) {
    return new Promise((resolve, reject) => {
      const request = get(
        publicOrigin + path,
        {
          signal: AbortSignal.timeout(120000),
          headers: { "Accept-Encoding": "identity" },
          ...(address
            ? { family: 4, lookup: (_name, _opts, cb) => cb(null, address, 4) }
            : {}),
        },
        (response) => {
          if (response.statusCode !== 200) {
            response.destroy();
            resolve(null);
          } else resolve(digest(response));
        },
      );
      request.on("error", reject);
    });
  }
  try {
    return await load();
  } catch {
    const resolver = new Resolver({ timeout: 2500, tries: 1 });
    resolver.setServers(["1.1.1.1"]);
    const [ip] = await resolver.resolve4(new URL(publicOrigin).hostname);
    return load(ip);
  }
}
export async function verify(checks) {
  for (const delay of [0, 2000, 4000, 8000, 16000]) {
    if (delay) await sleep(delay);
    if ((await publicDigest("/")) !== checks[0]) continue;
    for (let i = 1; i < paths.length; i++) {
      if ((await publicDigest(paths[i])) !== checks[i]) return false;
    }
    return true;
  }
  return false;
}

export function setupServer({
  check = preflight,
  publish = saveSecret,
  confirm = verify,
} = {}) {
  const key = randomUUID();
  let busy = false,
    published = false;
  const server = createServer(async (req, res) => {
    const address = host + ":" + server.address().port;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'",
    );
    if (req.headers.host !== address) return res.writeHead(403).end();
    if (req.method === "GET" && ["/", "/connect.js"].includes(req.url)) {
      const html = req.url === "/";
      try {
        const content = await readFile(
          new URL(html ? "index.html" : "connect.js", here),
          "utf8",
        );
        return res
          .writeHead(200, {
            "Content-Type": html
              ? "text/html; charset=utf-8"
              : "text/javascript; charset=utf-8",
          })
          .end(content.replace("SETUP_NONCE", key));
      } catch {
        return res.writeHead(500).end();
      }
    }
    if (
      req.method !== "POST" ||
      req.url !== "/connect" ||
      req.headers.origin !== "http://" + address ||
      req.headers["x-setup"] !== key ||
      req.headers["content-type"] !== "application/json"
    )
      return res.writeHead(403).end();
    if (busy || published) return res.writeHead(409).end();
    busy = true;
    res.writeHead(200, { "Content-Type": "application/x-ndjson" });
    const emit = (stage) => res.write(JSON.stringify({ stage }) + "\n");
    let error = "invalid";
    try {
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 4096) throw Error();
      }
      const input = JSON.parse(body).url;
      const source = typeof input === "string" && parseSource(input.trim());
      if (!source) throw Error();
      error = "unavailable";
      emit("checking");
      const checks = await check(source.href);
      if (res.destroyed) return;
      error = "failed";
      emit("saving");
      await publish(source.href);
      published = true;
      error = "pending";
      emit("verifying");
      emit((await confirm(checks)) ? "live" : "pending");
    } catch {
      emit(error);
    } finally {
      res.end();
      busy = false;
      if (published) server.close();
    }
  });
  return server;
}

if (import.meta.main) {
  setupServer().listen(4392, host, () =>
    console.log("Private compiler setup ready at http://127.0.0.1:4392/"),
  );
}
