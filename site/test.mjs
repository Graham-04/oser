import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { parse } from "ultrahtml";
import { querySelector, querySelectorAll } from "ultrahtml/selector";

const files = (dir) =>
  readdirSync(dir, { recursive: true }).map((f) => dir + "/" + f);
const read = (f) => readFileSync(f, "utf8");
const paths = JSON.parse(read("site/paths.json"));
const redirects = new Set(
  Object.keys(paths).map((id) => "dist/" + id + "/index.html"),
);
const html = new Map(
  files("dist")
    .filter((f) => f.endsWith(".html") && !redirects.has(f))
    .map((f) => [f, read(f)]),
);
test("old paths redirect directly to the new descriptive pages", () => {
  assert.equal(paths["01a"], "unix/echo");
  assert.equal(paths.q01c, "kernel-testing/rollback");
  assert.equal(new Set(Object.values(paths)).size, Object.keys(paths).length);
  for (const [id, target] of Object.entries(paths)) {
    const redirect = read("dist/" + id + "/index.html");
    assert.ok(redirect.includes('content="0;url=/' + target + '/"'), id);
    assert.ok(html.has("dist/" + target + "/index.html"), target);
  }
});

test("each project numbers only its own exercises in reading order", () => {
  const home = html.get("dist/index.html");
  const projects = new Set();
  const page = (href) => html.get("dist" + href + "index.html");
  for (const [, links] of home.matchAll(
    /<div class="project-links" data-path="[^"]+">(.*?)<\/div>/gs,
  )) {
    const hrefs = [...links.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    const project = hrefs.shift();
    const final = hrefs.pop();
    projects.add(project);
    assert.match(project, /^\/[a-z][a-z0-9-]*\/$/);
    assert.doesNotMatch(page(project), /<h1>(?:[A-Z]?\d\d|Exercise \d+) · /);
    for (const markup of [links, page(project)]) {
      const list = markup.match(/<ol>(.*?)<\/ol>/s)?.[1];
      assert.ok(list, project);
      const items = [...list.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
      assert.deepEqual(items, hrefs, project);
      assert.ok(
        markup.includes('href="' + final + '">Final project · '),
        final,
      );
    }
    for (const [i, href] of hrefs.entries()) {
      assert.ok(href.startsWith(project), href);
      const lesson = page(href);
      assert.ok(lesson.includes("<h1>Exercise " + (i + 1) + " · "), href);
      const next = hrefs[i + 1] ?? final;
      const label = next === final ? "Final project" : String(i + 2);
      assert.ok(
        lesson.includes('href="' + next + '">Next · ' + label + "</a>"),
        href,
      );
    }
    assert.match(page(final), /<h1>Final project · /);
    assert.ok(
      page(final).includes(
        'href="' + hrefs.at(-1) + '">Previous · ' + hrefs.length + "</a>",
      ),
    );
  }
  assert.ok(projects.size > 1);
});

test("Books uses project names and links to project notes", () => {
  const books = html
    .get("dist/books/index.html")
    .split("<main>")[1]
    .split("</main>")[0];
  const home = html.get("dist/index.html");
  const projects = new Set(
    [...home.matchAll(/href="([^"]+)">Project notes and prerequisites/g)].map(
      (m) => m[1],
    ),
  );
  const rows = [...books.matchAll(/<tbody>(.*?)<\/tbody>/gs)];
  assert.ok(rows.length);
  for (const [, body] of rows) {
    for (const [, row] of body.matchAll(/<tr>(.*?)<\/tr>/gs)) {
      const links = [...row.matchAll(/href="(\/[^"]+)">([^<]+)<\/a>/g)];
      assert.ok(links.length, row);
      for (const [, href, label] of links) {
        assert.ok(projects.has(href), href);
        assert.doesNotMatch(label, /^[a-z]?\d\d$/i);
      }
    }
  }
  assert.doesNotMatch(books, /\bProject [A-Z]?\d\d\b/);
});

test("the indexes link to exercises by their current positions", () => {
  for (const name of ["dsa", "techniques"]) {
    const markup = html
      .get("dist/" + name + "/index.html")
      .split("<main>")[1]
      .split("</main>")[0];
    const refs = [
      ...markup.matchAll(/href="(\/[^/]+\/[^/]+\/)">([^<]+)<\/a>/g),
    ];
    assert.ok(refs.length > 0);
    for (const [, href, label] of refs) {
      const lesson = html.get("dist" + href + "index.html");
      const number = lesson.match(/<h1>Exercise (\d+) · /)?.[1];
      assert.ok(label.endsWith(number ? "#" + number : "final"), label);
    }
  }
});

test("pages link to real files, sections and editable source", () => {
  for (const [file, text] of html) {
    assert.match(text, /<h1[ >]/, file);
    if (file !== "dist/404.html") {
      const src = text.match(
        /href="https:\/\/github.com\/sampsn\/oser\/edit\/main\/([^"]+)"/,
      )?.[1];
      assert.ok(src && existsSync(src), file);
    }
    for (const [, url] of text.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (url.startsWith("https://")) continue;
      assert.ok(url.startsWith("/"), url);
      const [route, id] = url.split("#");
      const dest = "dist" + route + (route.endsWith("/") ? "index.html" : "");
      assert.ok(existsSync(dest), file + " → " + url);
      if (id)
        assert.ok(
          html.get(dest)?.includes('id="' + id + '"'),
          file + " → " + url,
        );
    }
  }
});
test("exercises have a brief, observable outcome, concepts, scope and balanced disclosures", () => {
  for (const f of files("curriculum").filter((x) =>
    /^curriculum\/[^/]+\/(?!README).+\.md$/.test(x),
  )) {
    const s = read(f);
    for (const pattern of [
      /^\*\*Platform\*\*/m,
      /^## Description$/m,
      /^## (Expected behavior|Example)$/m,
      /^## Concepts to learn$/m,
      /^\*\*Scope\*\*/m,
    ])
      assert.match(s, pattern, f);
    assert.equal(
      s.match(/<details>/g)?.length,
      s.match(/<\/details>/g)?.length,
      f,
    );
  }
});
test("Obsidian links resolve to unique headings", () => {
  const md = read("dist/systems-engineering-roadmap.md");
  const headings = [...md.matchAll(/^#+ (.+)/gm)].map((m) =>
    m[1].replaceAll("\x60", ""),
  );
  for (const [, ref] of md.matchAll(/\]\(#([^)]+)\)/g)) {
    const title = decodeURIComponent(ref);
    assert.equal(headings.filter((s) => s === title).length, 1, title);
  }
  assert.doesNotMatch(md, /\]\((?!https:|#)[^)]*\.md\)/);
});
test("the Directory remembers the color mode and tolerates blocked storage", () => {
  const script = read("dist/mode.js");
  let stored;
  const storage = {
    getItem: () => stored,
    setItem: (_key, value) => (stored = value),
  };

  function open(localStorage) {
    let light = false;
    let ready;
    const button = { hidden: true };
    vm.runInNewContext(script, {
      localStorage,
      document: {
        documentElement: {
          toggleAttribute(name, on = !light) {
            assert.equal(name, "data-light");
            light = on;
            return light;
          },
          hasAttribute: () => light,
        },
        addEventListener(event, fn) {
          assert.equal(event, "DOMContentLoaded");
          ready = fn;
        },
        getElementById: () => button,
      },
    });
    ready();
    assert.equal(button.hidden, false);
    return { button, isLight: () => light };
  }

  const first = open(storage);
  assert.equal(first.isLight(), false);
  first.button.onclick();
  assert.equal(first.isLight(), true);
  assert.equal(first.button.textContent, "Dark mode");
  const reopened = open(storage);
  assert.equal(reopened.isLight(), true);
  reopened.button.onclick();
  assert.equal(open(storage).isLight(), false);

  const deny = () => {
    throw Error("Storage is blocked");
  };
  const blocked = open({ getItem: deny, setItem: deny });
  blocked.button.onclick();
  assert.equal(blocked.isLight(), true);
});
test("previous shared URLs point only to published local pages", () => {
  const legacy = JSON.parse(read("site/legacy.json"));
  for (const [key, id] of Object.entries(legacy))
    assert.ok(html.has("dist/" + (paths[id] ?? id) + "/index.html"), key);
  const location = {
    hash: "#guide",
    replace(url) {
      this.href = url;
    },
  };
  vm.runInNewContext(read("dist/legacy.js"), {
    location,
    window: { addEventListener() {} },
  });
  assert.equal(location.href, "/guide/");
});

test("the mobile and desktop directories provide the same navigation", () => {
  for (const path of ["dist/index.html", "dist/unix/echo/index.html", "dist/404.html"]) {
    const page = parse(html.get(path));
    assert.ok(querySelector(page, 'header a[href="/"]'), path);

    const destinations = (selector) => {
      const menu = querySelector(page, selector);
      assert.ok(menu, path + " " + selector);
      return querySelectorAll(menu, "a[href]").map((link) => link.attributes.href);
    };
    const desktop = destinations('aside nav[aria-label="Directory"]');
    const mobile = destinations('header nav[aria-label="Directory"]');
    for (const route of ["/guide/", "/books/", "/#foundation"]) {
      assert.ok(desktop.includes(route), path + " → " + route);
    }
    assert.deepEqual(mobile, desktop, path);
  }
});

test("each cell of a table that stacks is labeled by its column heading", () => {
  for (const name of ["techniques", "dsa", "books"])
    assert.match(html.get("dist/" + name + "/index.html"), /<table class="long">/, name);
  for (const [name, page] of html) {
    const tables = page.match(/<table class="long">.*?<\/table>/gs) ?? [];
    for (const table of tables) {
      const headers = [...table.matchAll(/<th scope="col">(.*?)<\/th>/gs)].map(
        (m) => m[1].replace(/<[^>]+>/g, ""),
      );
      assert.ok(headers.length, name);
      for (const [, row] of table
        .split("<tbody>")[1]
        .matchAll(/<tr>(.*?)<\/tr>/gs)) {
        const labels = [
          ...row.matchAll(
            /<td><span class="cell-label" aria-hidden="true">(.*?)<\/span>/gs,
          ),
        ].map((m) => m[1]);
        assert.deepEqual(labels, headers, name);
      }
    }
  }
});

test("review questions keep the original question and answer in separate elements", () => {
  let count = 0;
  for (const [file, text] of html) {
    const source = text.match(
      /href="https:\/\/github.com\/sampsn\/oser\/edit\/main\/([^"]+)"/,
    )?.[1];
    if (!source) continue;
    const md = read(source);
    const reviews =
      md.match(/<details><summary>Review questions<\/summary>/g)?.length ?? 0;
    assert.equal(
      text.match(/<details class="review">/g)?.length ?? 0,
      reviews,
      file,
    );
    const pairs = [
      ...md.matchAll(/<details><summary>(.*?)<\/summary>([^<\n]+)<\/details>/g),
    ];
    assert.equal(
      pairs.length,
      (md.match(/<details>/g)?.length ?? 0) - reviews,
      file,
    );
    for (const [, question, answer] of pairs) {
      assert.ok(
        text.includes(
          `<details class="question"><summary>${question}</summary><p class="answer"><b>Answer</b> ${answer}</p></details>`,
        ),
        file,
      );
      count++;
    }
  }
  assert.ok(count > 0);
});

test("Astro emits one static page per source with native navigation", () => {
  const sources = files("curriculum").filter((f) => f.endsWith(".md"));
  const rendered = [];
  for (const [file, text] of html) {
    if (file === "dist/404.html") continue;
    const source = text.match(
      /href="https:\/\/github.com\/sampsn\/oser\/edit\/main\/([^"]+)"/,
    )?.[1];
    if (file.startsWith("dist/topics/") || file.startsWith("dist/goals/")) {
      assert.match(source, /^knowledge\//);
    } else rendered.push(source);
    const exercise = /^curriculum\/[^/]+\/(?!README)/.test(source);
    assert.equal(
      text.match(/aria-label="Exercise navigation"/g)?.length ?? 0,
      exercise ? 2 : 0,
      file,
    );
    assert.doesNotMatch(
      text,
      /<astro-island\b|<script(?! src="\/(?:mode|legacy)\.js"| type="module" src="\/_astro\/Directory\.[\w.-]+\.js")/,
      file,
    );
  }
  assert.deepEqual(rendered.sort(), sources.sort());
});

test("only exercise pages have a discussion and each keeps its Workspace ID", () => {
  const legacy = JSON.parse(read("site/legacy.json"));
  const seen = new Set();
  for (const [file, text] of html) {
    assert.equal(text.match(/id="account"/g)?.length, 1, file);
    const source = text.match(
      /edit\/main\/curriculum\/[^/]+\/([^/"]+)\.md"/,
    )?.[1];
    const exercise = source && source !== "README";
    const ids = [...text.matchAll(/id="comments" data-thread="([^"]+)"/g)];
    assert.equal(ids.length, exercise ? 1 : 0, file);
    if (!exercise) continue;
    const id = ids[0][1];
    assert.ok(!seen.has(id), id);
    seen.add(id);
    if (
      /^[a-z]?\d{2}(?:[a-z]|-final)$/i.test(source) &&
      Object.values(legacy).includes(source.toLowerCase())
    ) {
      assert.match(id, /^[a-z]/);
      assert.equal(legacy[id], source.toLowerCase(), file);
    } else if (file.includes("-practice/")) {
      assert.equal(
        id,
        "practice-" +
          file.split("/")[1].replace("-practice", "") +
          "-" +
          source,
      );
    } else {
      assert.match(id, /^exercise-/);
    }
  }
  assert.ok(seen.has("unix-tools-print-command-line-arguments-with-echo"));
  assert.ok(seen.has("releases-final"));
});
