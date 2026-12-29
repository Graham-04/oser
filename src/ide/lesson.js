import { icons } from "./icons.js";
import { fixtures } from "./session.js";
import { label } from "./catalog";
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const ico = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24">${icons[k] ? `<path d="${icons[k]}"/>` : `<use href="#i-${k}"/>`}</svg>`;
const nativeLimit =
  /kernel|guest|xv6|QEMU|Xcode|Apple silicon|VM|Linux tracing|Mach|loopback|shell/i;

// "macOS or Linux · C17 and POSIX" reads as "C17 and POSIX on macOS or Linux".
function platformText(source) {
  const [first, second, ...rest] = source
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .split(" · ");
  if (!second) return first;
  const text = /macOS|Linux|QEMU/.test(first)
    ? second + " on " + first.replace(/^Disposable/, "a disposable")
    : first + ", " + second;
  return [text[0].toUpperCase() + text.slice(1), ...rest].join(", ");
}

const labelled = (node, text) =>
  node?.matches("p") && node.firstElementChild?.textContent === text;
function unlabel(paragraph) {
  const label = paragraph.firstElementChild;
  label.nextSibling.textContent = label.nextSibling.textContent.replace(
    /^\s*-\s*/,
    "",
  );
  label.remove();
  return paragraph;
}

// A concept names its books and pages after the explanation. List them below it.
function sources(paragraph) {
  const list = document.createElement("dl");
  list.className = "sources";
  for (const br of paragraph.querySelectorAll(":scope > br")) {
    const label = br.nextElementSibling;
    if (!label?.matches("strong") || br.nextSibling !== label) continue;
    const term = document.createElement("dt"),
      links = document.createElement("dd");
    term.textContent = label.textContent;
    while (label.nextSibling && label.nextSibling.nodeName !== "BR")
      links.append(label.nextSibling);
    if (links.firstChild?.nodeType === Node.TEXT_NODE)
      links.firstChild.data = links.firstChild.data.replace(/^\s*-\s*/, "");
    list.append(term, links);
    label.remove();
    br.remove();
  }
  if (list.childElementCount) paragraph.after(list);
}

// The split view leads with the task and its limits, then the example.
// Hints and background stay folded until someone wants them.
function arrange({ reader, task, example, concepts, native }) {
  task.remove();
  if (!native) reader.querySelector(":scope > .hint")?.remove();
  reader.querySelector(":scope > .hint + .hint")?.remove();
  concepts.querySelector("[data-concepts]")?.remove();
  for (const concept of reader.querySelectorAll(".lessonConcept")) {
    // Opening one concept closes the last, so the list stays in view.
    concept.name = "concept";
    for (const p of concept.querySelectorAll(":scope > p")) sources(p);
  }
  for (const p of reader.querySelectorAll(":scope > p"))
    if (labelled(p, "Scope")) example.before(unlabel(p));

  if (example.id === "example") {
    const sample = document.createElement("div");
    sample.className = "sample";
    sample.id = "example";
    const head = document.createElement("header");
    head.innerHTML = "<span>Example</span>";
    const load = example.querySelector("[data-sample]");
    if (load) {
      load.textContent = "Use input";
      head.append(load);
    }
    sample.append(head);
    for (
      let n = example.nextElementSibling;
      n &&
      n !== concepts &&
      !n.matches(".prepare, .hint") &&
      !labelled(n, "Try first");
      n = example.nextElementSibling
    )
      sample.append(n);
    example.replaceWith(sample);
  }
  const first = [...reader.children].find((n) => labelled(n, "Try first"));
  if (first) {
    const details = document.createElement("details");
    details.className = "firstTry";
    details.innerHTML = "<summary>Need a hint?</summary>";
    first.before(details);
    const local = first.nextElementSibling;
    details.append(unlabel(first));
    if (local?.matches("p") && local.querySelector('a[href^="/toolchain/"]'))
      details.append(local);
  }
  const background = reader.querySelector(".prepare");
  if (background) {
    const links = [...background.querySelectorAll("a")];
    background.querySelector("p")?.replaceWith(
      ...links.map((a) => {
        const p = document.createElement("p");
        p.append(a);
        return p;
      }),
    );
  }
  const topics = reader.querySelector(".topicPages");
  if (topics) {
    topics.firstElementChild.textContent = "Related topics";
    if (!topics.children[1]?.querySelector("a")) topics.children[1]?.remove();
  }
}

// Adapt the trusted curriculum markup once per exercise. The three views
// share this content, including the disclosure and the guided steps.
export function lesson(route, page, project, split = false) {
  const reader = document.createElement("div");
  const part =
    page.position === "final"
      ? "Final project"
      : label(page) + " of " + (project.lessons.length - 1);
  reader.innerHTML = page.body;
  const title = reader.querySelector("h1");
  const platform = title.nextElementSibling;
  platform.className = "platform";
  platform.textContent = platformText(page.platform);
  if (split) {
    let first = 0;
    for (const group of reader.querySelectorAll("details.review")) {
      const count = group.querySelectorAll(".question").length;
      const quiz = document.createElement("button");
      quiz.dataset.quiz = String(first);
      quiz.textContent = "Take the quiz";
      quiz.title = count + (count === 1 ? " question" : " questions");
      group.replaceWith(quiz);
      first += count;
    }
  } else
    title.insertAdjacentHTML(
      "beforebegin",
      `<div class="eyebrow">${esc(project.track)}, ${part.replace(/^[EF]/, (c) => c.toLowerCase())}</div>`,
    );
  const task = reader.querySelector("#description");
  task.textContent = "Your task";
  const example = reader.querySelector("#example, #expected-behavior");
  const concepts = reader.querySelector("#concepts-to-learn");
  const test = fixtures[route];
  const native =
    !test &&
    (nativeLimit.test(page.platform) ||
      /^(\/(?:shell|broker|tcp|udp|http|macos-monitor|status-device|queue-driver|kernel-testing|linux-monitor|kernel-patch|xv6)\/|\/unix\/cp\/)/.test(
        route,
      ));
  if (test) {
    example.insertAdjacentHTML(
      "beforeend",
      `<button data-sample title="Load the sample arguments or input into the editor">${ico("terminal")} Use input</button>`,
    );
    concepts.insertAdjacentHTML(
      "beforebegin",
      `<div class="hint">${ico("code")}<span>${esc(test.hint)}</span></div>`,
    );
  } else if (!page.lang) {
    task.insertAdjacentHTML(
      "beforebegin",
      `<div class="hint">${ico("terminal")}<span>${native ? "This exercise needs a native system. You can try portable snippets here." : "The editor runs WebAssembly. Use the listed platform to verify system calls and command-line tools."}</span></div>`,
    );
  }
  const steps = [];
  const piece = (start, end) => {
    let out = "";
    for (
      let n = start.nextElementSibling;
      n && n !== end;
      n = n.nextElementSibling
    )
      out += n.outerHTML;
    return out;
  };
  const stepTitle = (text, body) => `<h2>${text}</h2>${body}`;
  steps.push({
    name: "Task",
    content: stepTitle(
      title.innerHTML,
      (native ? platform.outerHTML : "") +
        piece(platform, task) +
        piece(task, example),
    ),
  });
  steps.push({
    name: "Example",
    content: example.outerHTML + piece(example, concepts),
  });
  for (let n = concepts.nextElementSibling; n; n = n.nextElementSibling) {
    if (n.matches("ol")) {
      for (const li of n.children) {
        const copy = li.cloneNode(true),
          head = copy.querySelector("strong");
        const name = head?.textContent || "Concept";
        if (head?.parentElement?.textContent === name)
          head.parentElement.remove();
        steps.push({
          name,
          short: "Concept " + (steps.length - 1),
          content: stepTitle(head?.innerHTML || name, copy.innerHTML),
        });
      }
    } else {
      if (steps.at(-1).name !== "Scope")
        steps.push({ name: "Scope", content: "" });
      steps.at(-1).content += n.outerHTML;
    }
  }
  // The guided view above already presents one concept at a time.
  const list = concepts.nextElementSibling;
  if (list?.matches("ol")) {
    list.classList.add("conceptList");
    for (const li of list.children) {
      const title = li.firstElementChild;
      if (!title?.matches("p") || !title.querySelector("strong")) continue;
      const details = document.createElement("details");
      details.className = "lessonConcept";
      const summary = document.createElement("summary");
      const text = document.createElement("span");
      text.append(...title.childNodes);
      summary.append(text);
      title.remove();
      details.append(summary, ...li.childNodes);
      li.append(details);
    }
    concepts.insertAdjacentHTML(
      "beforeend",
      "<button data-concepts>Expand all</button>",
    );
  }

  if (split) {
    arrange({ reader, task, example, concepts, native });
    return { html: reader.innerHTML, steps };
  }
  // Preserve the full example step in Guided. In the lesson it is optional.
  if (example.id === "example") {
    const disclosure = document.createElement("details");
    disclosure.className = "lessonExample";
    disclosure.innerHTML = "<summary>Example</summary>";
    const load = example.querySelector("[data-sample]");
    if (load) disclosure.append(load);
    while (
      example.nextElementSibling &&
      example.nextElementSibling !== concepts &&
      !example.nextElementSibling.matches(".prepare, .hint") &&
      example.nextElementSibling.querySelector("strong")?.textContent !==
        "Try first"
    )
      disclosure.append(example.nextElementSibling);
    example.replaceWith(disclosure);
  }

  return { html: reader.innerHTML, steps };
}
