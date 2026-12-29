<script lang="ts">
  import { tick, untrack } from "svelte";
  import { prefersReducedMotion } from "svelte/motion";
  import { slide } from "svelte/transition";
  import Dropdown from "../components/Dropdown.svelte";
  import Icon from "./Icon.svelte";
  import type { Project, Track } from "./catalog";
  import type { Studio } from "./studio.svelte";
  import { localDay } from "./review";
  import { careerProjects, lookup, outline, type Result } from "../lib/outline";

  // The split layout's roadmap: a picker, a search field and one list. A career
  // path numbers its exercises. The other lists hold projects that expand in place.
  let { studio: s }: { studio: Studio } = $props();
  const tree = untrack(() => outline(s.catalog));
  const foundation = tree.tracks.find((t) => t.id === "foundation")!;
  const languages = tree.tracks.find((t) => t.id === "language-practice")!;
  const fields = tree.tracks.filter((t) => t !== foundation && t !== languages);
  const projects = tree.tracks.flatMap((t) => t.projects);

  let query = $state("");
  let term = $derived(query.trim().toLowerCase());
  let matches = $state.raw<Result[]>([]);
  let status = $state("");
  let day = $state(localDay());
  let due = $derived(s.practice.due(day));
  let list = $state<HTMLDivElement>();
  let career = $derived(tree.careers.find((p) => p.id === s.pathId));
  let groups = $derived(career ? careerProjects(tree, career.steps) : foundation.projects);
  const lists = [
    { value: "", label: "Full roadmap", icon: "map", color: "var(--gold)" },
    { value: "specializations", label: "Specializations", icon: "directory", color: "var(--link)" },
    { value: "languages", label: "Languages", icon: "snippet", color: "var(--green)" },
    { value: "guides", label: "Guides and reference", icon: "book", color: "var(--purple)" },
    {
      label: "Career paths",
      icon: "compass",
      color: "var(--teal)",
      options: tree.careers.map((p) => ({ value: p.id, label: p.name })),
    },
  ];
  // Links to a project open the list that holds it, with the project expanded.
  let wanted = $derived(
    s.roadmap.startsWith("project-") ? "/" + s.roadmap.slice(8) + "/" : "",
  );
  let level = $derived.by(() => {
    if (fields.some((t) => t.id === s.roadmap)) return "specializations";
    if (!wanted) return s.roadmap;
    if (groups.some((p) => p.route === wanted)) return "";
    return holds(languages, wanted) ? "languages" : "specializations";
  });
  // One project is open at a time, so its neighbors stay in view.
  let opened = $state("");
  // Only a click unfolds a project. Arriving at one shows it already open.
  let unfold = $state(false);
  const fold = () => ({
    duration: unfold && !prefersReducedMotion.current ? 160 : 0,
  });
  // The gold step is the open exercise, or the next one to do once it is finished.
  let now = $derived.by(() => {
    const open = (r: string) => !s.done.has(r);
    if (open(s.route) && (!career || career.steps.includes(s.route))) return s.route;
    if (career) {
      const at = career.steps.indexOf(s.route);
      return career.steps.slice(at + 1).find(open) ?? career.steps.find(open);
    }
    const local = projects.find((p) => p.lessons.includes(s.route))?.lessons ?? [];
    return (
      local.slice(local.indexOf(s.route)).find(open) ??
      local.find(open) ??
      foundation.projects.flatMap((p) => p.lessons).find(open)
    );
  });
  // Opening an exercise from a list follows that list.
  let path = $derived(level === "languages" ? languages.id : (career?.id ?? foundation.id));

  const holds = (t: Track, route: string) => t.projects.some((p) => p.route === route);
  const key = (p: Project, t: Track) => t.id + p.route;
  const title = (t: Track) => t.name.replace(/ [A-Z](?=[a-z])/g, (m) => m.toLowerCase());
  const count = (p: Project) => p.lessons.filter((r) => s.done.has(r)).length;
  const name = (p: Project) => p.label.replace(/ practice$/, "");
  const newTab = (e: MouseEvent) => e.ctrlKey || e.metaKey || e.shiftKey || e.altKey;
  function resume(e: MouseEvent, route: string) {
    // Continuing also picks up work synced from another device.
    if (route !== s.resume || route === s.route || newTab(e)) return;
    e.preventDefault();
    e.stopPropagation();
    void s.continueExercise();
  }
  function show(to: string) {
    query = "";
    if (to && lists.some((l) => l.value === to)) return s.open("projects", to);
    s.follow(to);
    if (level) s.open("projects");
    else if (list) list.scrollTop = 0;
  }

  $effect(() => {
    if (s.view !== "projects") return;
    day = localDay();
    const timer = setInterval(() => (day = localDay()), 30000);
    return () => clearInterval(timer);
  });
  // The roadmap opens on the current exercise. Going back returns to the same place.
  const places = new Map<string, number>();
  $effect(() => {
    const shown = level,
      field = s.roadmap,
      project = wanted || s.page.project;
    if (s.view !== "projects") return;
    const owners =
      shown === "languages" ? [languages] : shown ? fields : [foundation];
    const owner =
      owners.find((t) => t.id === s.pathId && holds(t, project)) ??
      owners.find((t) => holds(t, project));
    unfold = false;
    if (owner) opened = owner.id + project;
    const place = wanted || field !== shown ? undefined : places.get(shown);
    void tick().then(() => {
      if (!list) return;
      list.scrollTop = place ?? 0;
      if (place !== undefined) return;
      if (field && field !== shown && !wanted)
        list.querySelector("#list-" + field)?.scrollIntoView();
      else
        list
          .querySelector("[aria-current], [aria-expanded=true]")
          ?.scrollIntoView({ block: "nearest" });
    });
  });
  $effect(() => {
    const q = term;
    if (!q) return;
    let stale = false;
    lookup(q)
      .then((items) => {
        if (stale) return;
        matches = items.slice(0, 30);
        status = items.length ? "" : "No results";
      })
      .catch(() => {
        if (stale) return;
        matches = [];
        status = "Search is unavailable.";
      });
    return () => {
      stale = true;
    };
  });
</script>

{#snippet step(state: string, number: number)}
  <span class="step" data-state={state} aria-label={state === "done" ? "Done" : undefined}>
    {#if state === "done"}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 12.5 4 4 8-9" /></svg>
    {:else}{number}{/if}
  </span>
{/snippet}

{#snippet page(text: string, dest: string, fragment = "")}
  <a class="item" href={s.readHref(dest) + fragment} data-dest={dest}><span>{text}</span></a>
{/snippet}

{#snippet exercise(route: string, number: number)}
  {@const state = s.done.has(route) ? "done" : route === now ? "now" : "next"}
  <a
    class="item stepRow"
    data-state={state}
    href={"/split" + route}
    data-dest={route}
    aria-current={route === s.route ? "page" : undefined}
    onclick={(e) => resume(e, route)}
  >
    {@render step(state, number)}
    <span>{tree.titles[route]}</span>
    {#if s.catalog.pages[route].position === "final"}<small>Final</small>{/if}
  </a>
{/snippet}

{#snippet projectGroup(p: Project, t: Track)}
  {@const open = opened === key(p, t)}
  {@const done = count(p)}
  <button
    class="item group"
    aria-expanded={open}
    onclick={() => {
      unfold = true;
      opened = open ? "" : key(p, t);
    }}
  >
    <Icon name="right" /><span>{name(p)}</span>
    {#if done === p.lessons.length}<svg class="tick" role="img" aria-label="Done" viewBox="0 0 24 24"><path d="m6 12.5 4 4 8-9" /></svg>
    {:else if done}<small aria-label="{done} of {p.lessons.length} done">{done}/{p.lessons.length}</small>
    {:else if p.optional && t !== languages}<small>Optional</small>{/if}
  </button>
  {#if open}
    <div class="lessons" transition:slide={fold()}>
      <a class="item overview" href={s.readHref(p.route)} data-dest={p.route}><span>Overview</span></a>
      {#each p.lessons as route, i (route)}{@render exercise(route, i + 1)}{/each}
    </div>
  {/if}
{/snippet}

<nav class="roadTree" aria-label="Roadmap" data-path={path}>
  <div class="sideTop">
    <Dropdown label="Show" options={lists} value={level || (career?.id ?? "")} onchange={show} />
    {#if career && !level}
      {@const about = "/goals/" + career.id + "/"}
      <a class="about" href={s.readHref(about)} data-dest={about} title="About this path" aria-label="About this path">
        <Icon name="help" />
      </a>
    {/if}
    <button
      id="dailyReview"
      class="review"
      aria-label={due ? `Daily review, ${due} due` : "Daily review"}
      title="Daily review"
      onclick={() => s.open("review")}
    >
      Review{#if due}<small>{due}</small>{/if}
    </button>
  </div>
  <div class="find">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5" /><path d="m15 15 6 6" /></svg>
    <input
      type="search"
      aria-label="Search roadmap"
      placeholder="Search"
      bind:value={query}
      onkeydown={(event) => {
        if (event.key === "Escape" && query) {
          event.preventDefault();
          query = "";
        }
      }}
    />
  </div>
  <div class="sideList" bind:this={list} onscroll={() => list && places.set(level, list.scrollTop)}>
    {#if term}
      <p class="none" role="status">{status}</p>
      {#each matches as item}
        <a class="item" href={tree.titles[item.href] ? "/split" + item.href : s.readHref(item.href)} data-dest={item.href}>
          <span>{item.title}</span><small>{item.kind}</small>
        </a>
      {/each}
    {:else if level === "specializations"}
      {#each fields as t (t.id)}
        <section id="list-{t.id}" data-path={t.id}>
          <h3 class="part">{title(t)}</h3>
          {#each t.projects as p (p.route)}{@render projectGroup(p, t)}{/each}
        </section>
      {/each}
    {:else if level === "languages"}
      {@render page("C basics", "/prerequisites/", "#2--learn-enough-c-to-read-a-program")}
      <h3>Practice</h3>
      {#each languages.projects.toSorted((a, b) => a.label.localeCompare(b.label)) as p (p.route)}{@render projectGroup(p, languages)}{/each}
    {:else if level === "guides"}
      <h3>Get started</h3>
      {@render page("How to use OSER", "/guide/")}
      {@render page("Prerequisites", "/prerequisites/")}
      {@render page("Development toolchain", "/toolchain/")}
      <h3>Reference</h3>
      {@render page("Concepts", "/topics/")}
      {@render page("Data structures and algorithms", "/dsa/")}
      {@render page("Techniques", "/techniques/")}
      {@render page("Books", "/books/")}
      <h3>Download</h3>
      <a class="item" href="/systems-engineering-roadmap.md" download><span>Markdown</span></a>
      <a class="item" href="/systems-engineering-roadmap.zip" download><span>Obsidian</span></a>
      <h3>About</h3>
      <a class="item" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">
        <span>CC BY 4.0 license</span>
      </a>
      <a class="item" href="/privacy/"><span>Privacy</span></a>
      <p class="credit">By Gabriel Sampson and contributors</p>
    {:else}
      {#if career}
        {#each groups as p}
          <h3 class="part"><a href={s.readHref(p.route)} data-dest={p.route} title="Project overview">{p.label}</a></h3>
          {#each p.lessons as route (route)}{@render exercise(route, career.steps.indexOf(route) + 1)}{/each}
        {/each}
      {:else}
        {#each groups as p, i (p.route)}
          {#if p.stage && p.stage !== groups[i - 1]?.stage}<h3 class="part">{p.stage}</h3>{/if}
          {@render projectGroup(p, foundation)}
        {/each}
      {/if}
    {/if}
  </div>
</nav>

<style>
  .roadTree {
    display: flex;
    flex: 1;
    flex-direction: column;
    width: 100%;
    min-width: 0;
    min-height: 0;
    color: var(--text);
  }
  .find { position: relative; flex: none; padding: 0 8px 4px; }
  .find svg {
    position: absolute;
    top: 6px;
    left: 16px;
    width: 16px;
    height: 16px;
    fill: none;
    stroke: var(--muted);
    pointer-events: none;
  }
  .find input {
    width: 100%;
    height: 28px;
    padding: 0 8px 0 32px;
    border: 0;
    border-radius: 6px;
    color: var(--text);
    font: var(--text-ui) Geist, system-ui, sans-serif;
  }
  .sideList { overscroll-behavior: contain; }
  .none { margin: 8px; color: var(--muted); }
  .none:empty { display: none; }
</style>
