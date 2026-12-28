// The public preview changes independently. Only an explicitly reviewed
// bridge/compiler pair may be used for the Workshop release candidate.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const candidate = {
  build: "09eacd5e-0bfa-4d31-99df-61af65c47e82",
  js: "310a779fe4d841234a0a22a40ca807ac614ca4c7ed54a856e4ccf90dba727a0c",
  wasm: "d11fd390ff916871af7bcb8376fdcc5366ca20dcb2fe4169b878ccda85b1adc9",
};
export const deployed = candidate;
const directory = join(".study", "core", candidate.build);

export function verifyPair(pair, pin = candidate) {
  for (const key of ["js", "wasm"]) {
    if (
      !Buffer.isBuffer(pair[key]) ||
      createHash("sha256").update(pair[key]).digest("hex") !== pin[key]
    )
      throw Error("CORE " + key + " does not match the reviewed build.");
  }
  return pair;
}

function readPair(root, wasm = "playground.wasm") {
  return {
    js: readFileSync(join(root, "playground.js")),
    wasm: readFileSync(join(root, wasm)),
  };
}

export function workshopCore(version = process.env.OSER_CORE || "candidate") {
  if (version === "original")
    return readPair(process.env.IDE_COMPILER || "../IDE Compiler", "09815c72");
  if (version !== "candidate") throw Error("Unknown OSER_CORE selection.");
  return verifyPair(readPair(directory));
}

if (import.meta.main) {
  const { retainedFiles } = await import("./intake/compare.mjs");
  const files = await retainedFiles(process.argv[2]);
  const pair = {};
  for (const { kind, data } of files) {
    if (kind === "html") continue;
    if (pair[kind]) throw Error("Expected a single runtime pair.");
    pair[kind] = data;
  }
  verifyPair(pair);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  for (const key of ["js", "wasm"])
    writeFileSync(join(directory, "playground." + key), pair[key], {
      mode: 0o600,
    });
  console.log("Stored reviewed CORE locally", candidate.build);
}
