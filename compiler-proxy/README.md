# Standalone compiler preview

`compiler.oser.cc` serves the standalone development IDE through the dedicated
`oser-compiler` Worker. It has no OSER data bindings. Changes to the standalone
files are fetched on refresh. The roadmap and Workshop have independent releases.

Run `npm run compiler:check` from the repository root for local development.
The tests simulate an upstream server, an outage and recovery. No credentials
or private URL are needed. The connection and deployment steps below are for
maintainers of the standalone preview.

Responses keep `Cache-Control: no-store` and allow Cloudflare to compress
the transfer. The progress meter uses `X-Wasm-Size` for the decoded byte count.
To check the wire size, download `/playground.wasm` with `curl --compressed`
and compare `%{size_download}` with that header. The exact savings vary by
encoding and build. The private R2 fallback stores the original bytes.

## When the development server goes offline

A visit to the home page checks the upstream files. The Worker saves complete
sets in the private `oser-compiler-fallback` R2 bucket. JavaScript and WASM are
served from the saved set. No copy of the private address or OSER account
data goes in the index. The cache is shared by visitors in different regions.

- When the origin is unavailable, times out or returns a broken download,
  the Worker keeps the last complete set. The next page visit tries again.
  No cron, manual switch or local setup server is needed for recovery.
- The first successful load of a new source seeds its cache. Changing or
  disconnecting the source never selects a previous source's cache. Old
  source objects remain private in R2 until removed.
- The Worker checks for the expected editor and bridge, scans for the
  literal private hostname, and checks the WASM header, section boundaries
  and download length. It cannot catch every functional regression.
- Reuse of the binary relies on the origin updating its ETag or Last-Modified
  when the file changes. Without either header, a binary-only change can take
  up to one minute plus another visit. The first load of a new binary may be
  slower while the Worker streams the full file to R2.
- An atomic index tracks the current and previous builds. A one-hour,
  host-only cookie pins the asset requests to the page's version across the
  next deployment. It contains a random build ID and is never sent upstream.
- For diagnosis, inspect the GET response headers. `X-Compiler-Source` is
  `live` when the page check succeeds, `fallback` when the last build is used
  after a failed check, and `snapshot` on stored assets. All three files should
  have the same `X-Compiler-Build`. Missing headers indicate direct proxy
  service without a confirmed snapshot. A disconnected Worker returns 503.

## Connect or change the server

From the repository root with Node 24+ and the dependencies installed, run
`npm run compiler:connect` and open [the local setup form](http://127.0.0.1:4392/).
Use the Wrangler account that hosts OSER. The helper uses `CLOUDFLARE_ACCOUNT_ID`
or the local Wrangler Pages account cache. Enter the final HTTPS page address in
the masked field. Use the trailing slash for a directory and omit credentials,
URL parameters and fragments.

**Check and connect** fetches the page and both assets on this Mac without
executing them. If the checks pass, the helper pipes the address to Wrangler
through standard input. Cloudflare stores it as the `COMPILER_URL` Worker secret
and activates the new configuration. The helper then compares all three public
responses with the originals and stops listening. The address stays out of the
repo, shell arguments, setup responses and Wrangler logs. Keep it out of chat.

If the live check fails after the secret is saved, the change is still active.
Check the public page in a fresh session and run a sample program. To disconnect,
use the Worker’s secret settings to change `COMPILER_URL` to `disconnected` and
deploy the change. An unconfigured Worker returns 503.

## Scope and maintenance

- Only GET and HEAD for `/`, `/playground.js` and `/playground.wasm` are served.
  No incoming query parameters, cookies or authorization headers go to the
  upstream. Only internal same-origin redirects are followed. Errors are generic.
- The Worker sets isolation headers for compiler threads and restricts resource
  loads to the preview. Keep asset references relative. If the IDE adds files,
  review and extend the explicit paths, types, validation and tests in this folder.
- The files are public. The proxy checks for literal hostnames in the content.
  Encoded, dynamically assembled or intentionally disclosed addresses cannot be
  reliably hidden by a reverse proxy. Check each release at the source too.
- Run `npm run compiler:check` for the type check, dry run and tests. Run
  `npx wrangler deploy --cwd compiler-proxy` with the OSER account selected to
  update just this Worker. Existing secrets are retained. After changing bindings,
  run `npx wrangler types --cwd compiler-proxy --include-runtime false`.
