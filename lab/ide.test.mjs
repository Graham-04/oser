import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { test } from "node:test";
import { parse } from "ultrahtml";
import { querySelector } from "ultrahtml/selector";
import { parseArgs } from "../src/ide/editor/arguments.ts";
import { openWorkspaces } from "./workspaces.js";

const { tracks, pages } = JSON.parse(
  readFileSync("dist/lab.json", "utf8"),
);
const lessons = new Set(
  tracks.flatMap((t) => t.projects.flatMap((p) => p.lessons)),
);

test("direct links open every published exercise in each Workshop layout", () => {
  assert.ok(lessons.has("/unix/echo/"));

  for (const route of lessons) {
    for (const layout of ["split", "guided", "tabs"]) {
      const path = "/" + layout + route;
      const page = parse(readFileSync("dist" + path + "index.html", "utf8"));
      const frame = querySelector(page, "#lab");
      assert.equal(frame?.attributes["data-mode"], layout, path);
      const island = querySelector(page, "astro-island[component-url]");
      const entry = island?.attributes["component-url"];
      assert.ok(entry?.startsWith("/") && existsSync("dist" + entry), path);
    }
  }
});

test("each Workshop exercise has a distinct workspace and a published parent", () => {
  const owners = new Map();
  for (const track of tracks) {
    for (const project of track.projects) {
      assert.ok(pages[project.route], project.route);
      for (const route of project.lessons) {
        const page = pages[route];
        assert.equal(page?.project, project.route, route);
        assert.ok(page.thread, route);
        assert.equal(owners.get(page.thread) ?? route, route, page.thread);
        owners.set(page.thread, route);
      }
    }
  }
});

test("arguments preserve quotes, escaped spaces and empty parameters without shell expansion", () => {
  assert.deepEqual(parseArgs('--count 4 "hello world" "" a\\ b $HOME'), [
    "--count",
    "4",
    "hello world",
    "",
    "a b",
    "$HOME",
  ]);
  assert.throws(() => parseArgs("'unfinished"), /single quote/);
});

test("if IndexedDB is unavailable, per-exercise drafts and notes remain independent in memory", async () => {
  const statuses = [];
  const storage = await openWorkspaces((s) => statuses.push(s.state));
  assert.equal(statuses.at(-1), "failed");
  const a = "echo";
  const b = "cat";
  const draft = { lang: "c", buffers: { c: { source: "int main() {}" } } };
  const files = [["data.txt", new Uint8Array([42])]];
  storage.saveProgram(a, draft);
  storage.saveFiles(a, files);
  storage.saveNote(a, { id: a, text: "first" });
  storage.saveNote(b, { id: b, text: "second" });
  assert.deepEqual(await storage.load(a), { program: draft, files });
  assert.deepEqual(await storage.load(b), { program: undefined, files: [] });
  storage.saveNote(a, undefined);
  assert.equal(storage.notes.has(a), false);
  assert.equal(storage.notes.get(b).text, "second");
});
