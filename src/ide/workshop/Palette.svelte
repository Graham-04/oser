<script>
  import { onMount, tick, untrack } from "svelte";
  import Icon from "../Icon.svelte";
  import { manualTitles } from "../../../lab/workspaces.js";
  import { search } from "./search.js";
  import { commandIcon, keyCaps, kinds, sections, shorten } from "./palette.js";
  let { studio, close } = $props();
  const { editor, catalog, storage } = untrack(() => studio);
  let input, list;
  let query = $state(""),
    index = $state(0),
    expanded = $state([]);
  let manuals = $state.raw([]),
    status = $state("Loading manuals…");
  const inEditor = (fn) => () => {
    studio.showPanel("code");
    fn();
  };
  const own = (detail, rows) =>
    rows.map(([title, icon, run]) => ({ kind: "Command", title, icon, run, detail }));
  const tools = own("This exercise", [
    ["Test this exercise", "test", "tests"],
    ["Memory visualizer", "trace", "memory"],
    ["Code snapshots", "history", "snapshots"],
    ["Open notes", "note", () => studio.showNote(studio.page.thread)],
  ]);
  const places = own("Go to", [
    ["Roadmap", "map", () => studio.browseProject()],
    ["Quiz", "quiz", () => studio.open("quiz")],
    ["Daily review", "history", () => studio.open("review")],
    ["Concepts", "book", () => studio.read("/topics/")],
    ["Books", "book", () => studio.read("/books/")],
  ]);
  const editorCommands = editor.commands().map(({ id, label, group, keys, site, run }) => ({
    kind: "Command",
    id,
    title: label,
    detail: group,
    icon: commandIcon(id, group),
    keys,
    run: site ? run : inEditor(run),
  }));
  const pick = (...ids) =>
    ids.flatMap((id) => editorCommands.find((c) => c.id === id) ?? []);
  const files = editor.bufferPaths().map((path) => ({
    kind: "File",
    title: path || "main." + editor.lang,
    detail: "Current workspace",
    icon: "lesson",
    run: inEditor(() => editor.goToFile(path)),
  }));
  const projects = Array.from(catalog.projects.values(), (p) => ({
    kind: "Project",
    title: p.label,
    detail: p.track,
    context: p.track,
    icon: "directory",
    run: () => studio.read(p.route),
  }));
  const lessons = catalog.ordered.map((path) => {
    const p = catalog.pages[path];
    const project = catalog.projects.get(p.project)?.label;
    return {
      kind: "Exercise",
      path,
      title: p.title,
      detail: path,
      slug: path.split("/")[2],
      keywords: project,
      context: project,
      icon: "lesson",
      run: () => {
        studio.collapse(false);
        studio.choose(path);
      },
    };
  });
  const notes = Array.from(storage.notes.values(), (n) => ({
    kind: "Note",
    title: n.title,
    detail: n.context,
    keywords: n.text,
    icon: "note",
    run: () => studio.showNote(n.id),
  }));
  const references = Object.entries(catalog.pages)
    .filter(([, page]) => page.kind)
    .map(([path, page]) => {
      const career = page.kind === "goal";
      return {
        kind: career ? "Career" : "Topic",
        title: page.title,
        detail: career ? "" : path,
        slug: career ? undefined : path.split("/")[2],
        icon: career ? "map" : "book",
        run: () => studio.read(path),
      };
    });
  const recent = studio.practice.recent
    .filter((r) => r.route !== studio.route)
    .flatMap((r) => lessons.find((l) => l.path === r.route) ?? [])
    .slice(0, 4);
  const common = pick("find", "definition", "line", "formatSource", "language", "openSettings", "theme");
  // What the palette offers before anything is typed.
  const start = [
    { name: "This exercise", rows: [...pick("run", "check"), ...tools] },
    { name: "Recent", rows: recent },
    { name: "Go to", rows: places },
    {
      name: "Editor",
      rows: [
        ...common,
        ...editorCommands.filter((c) => !common.includes(c) && !["run", "check"].includes(c.id)),
      ],
      limit: common.length,
    },
  ].filter((group) => group.rows.length);
  const base = [
    ...tools,
    ...places,
    ...editorCommands,
    ...files,
    ...notes,
    ...projects,
    ...lessons,
    ...references,
  ];
  let groups = $derived.by(() => {
    if (!query.trim()) return shorten(start, expanded);
    // The best match comes first, and so does its group. Man pages match so
    // often that they otherwise wait until the end.
    const [best, ...rest] = sections(search([...base, ...manuals], query));
    const manual = (group) => group.name === kinds.Man;
    if (!best) return [];
    return shorten(
      [best, ...rest.filter((group) => !manual(group)), ...rest.filter(manual)],
      expanded,
    );
  });
  let results = $derived(groups.flatMap((group) => group.rows));
  onMount(() => {
    input.focus();
    manualTitles()
      .then((titles) => {
        manuals = titles.map((title) => ({
          kind: "Man",
          title,
          detail: "",
          icon: "book",
          run: inEditor(() => editor.openManual(title)),
        }));
        status = "";
      })
      .catch(() => (status = "Manual index unavailable"));
  });
  function select(row) {
    if (!row) return;
    // The first row this reveals takes its place, and the highlight.
    if (row.more) {
      expanded.push(row.more);
      input.focus();
      return;
    }
    close();
    tick().then(() => (typeof row.run === "string" ? studio.openTool(row.run) : row.run()));
  }
  function reset() {
    index = 0;
    expanded = [];
    list.scrollTop = 0;
  }
  function keydown(e) {
    // Enter also confirms a word in an input method, such as Japanese.
    if (e.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      select(results[index]);
      return;
    }
    const delta =
      e.key === "ArrowDown" || (e.ctrlKey && e.key === "n")
        ? 1
        : e.key === "ArrowUp" || (e.ctrlKey && e.key === "p")
          ? -1
          : 0;
    if (!delta || !results.length) return;
    e.preventDefault();
    index = (index + delta + results.length) % results.length;
    tick().then(() => {
      // The first row brings its heading back with it.
      if (!index) list.scrollTop = 0;
      else list.querySelector("#result-" + index)?.scrollIntoView({ block: "nearest" });
    });
  }
</script>

<div class="queryBox">
  <Icon name="search" /><input
    aria-label="Search commands and resources"
    role="combobox"
    aria-autocomplete="list"
    aria-expanded="true"
    aria-controls="paletteList"
    aria-activedescendant={results.length ? "result-" + index : undefined}
    placeholder="Search exercises, concepts and commands"
    bind:this={input}
    bind:value={query}
    oninput={reset}
    onkeydown={keydown}
    spellcheck="false"
  />
</div>
<div class="options" id="paletteList" bind:this={list} role="listbox" aria-label="Matches">
  {#each groups as group, g (group.name)}
    {@const first = groups.slice(0, g).reduce((n, before) => n + before.rows.length, 0)}
    <div role="group" aria-labelledby={"group-" + g}>
      <div class="heading" id={"group-" + g}>{group.name}</div>
      {#each group.rows as row, n}
        {@const i = first + n}
        <button
          role="option"
          id={"result-" + i}
          data-kind={row.kind}
          data-command={row.id}
          class:more={row.more}
          tabindex="-1"
          aria-selected={i === index}
          onpointermove={() => (index = i)}
          onclick={() => select(row)}
        >
          {#if row.icon}<Icon name={row.icon} />{/if}
          <span class="title">{row.title}</span>
          {#if row.context && row.context !== group.name}<small>{row.context}</small>{/if}
          {#if row.path && studio.done.has(row.path)}<Icon name="check" cls="done" />{/if}
          {#if row.keys}<span class="keys">{#each keyCaps(row.keys) as key}<kbd>{key}</kbd>{/each}</span>{/if}
        </button>
      {/each}
    </div>
  {:else}<p>{status || "No matches"}</p>{/each}
</div>
