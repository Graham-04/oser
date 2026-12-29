<script lang="ts">
  import { onMount, tick } from "svelte";
  import Dropdown from "./Dropdown.svelte";
  import type { Project, Track } from "../ide/catalog";
  import type { Studio } from "../ide/studio.svelte";
  import { currentPath, remember } from "../lib/journey";
  import { careerProjects, lookup, type Outline, type Result } from "../lib/outline";

  let { tree, current, studio }: { tree: Outline; current: string; studio?: Studio } = $props();
  let query = $state("");
  let term = $derived(query.trim().toLowerCase());
  let matches = $state.raw<Result[]>([]);
  let status = $state("");
  let list: HTMLDivElement;
  let ready = $state(false);
  let readingPath = $state("");
  let selection = $derived(studio?.pathId ?? readingPath);
  let paths = $derived([
    { value: "", label: "Full roadmap", icon: "map", color: "var(--gold)" },
    ...tree.careers.map(p => ({ value: p.id, label: p.name, icon: "compass", color: "var(--teal)" })),
  ]);
  let career = $derived(tree.careers.find(p => p.id === selection));
  let selected = $derived(tree.tracks.find(t => t.id === selection && contains(t.projects)) ??
    tree.tracks.find(t => contains(t.projects)));
  let foundation = $derived(tree.tracks.find(t => t.id === "foundation")!);
  let languages = $derived(tree.tracks.find(t => t.id === "language-practice")!);
  let specializations = $derived(tree.tracks.filter(t => t !== foundation && t !== languages));

  function contains(projects: Project[]) {
    return projects.some(p => p.route === current || p.lessons.includes(current));
  }
  function href(path: string) {
    if (!studio) return path;
    return tree.titles[path] ? "/" + studio.layout + path : studio.readHref(path);
  }
  function focusPath(id: string) {
    if (studio) studio.follow(id);
    else {
      readingPath = id;
      remember(id);
      window.dispatchEvent(new Event("oser:path"));
    }
    list.scrollTop = 0;
  }
  onMount(() => {
    ready = true;
    const restore = () => readingPath = currentPath();
    restore();
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  });
  $effect(() => {
    const q = term;
    if (!q) return;
    let stale = false;
    status = "Searching…";
    matches = [];
    lookup(q).then(items => {
      if (stale) return;
      matches = items.slice(0, 30);
      status = !items.length ? "No results. Try a shorter term." :
        (items.length > matches.length ? "First 30 of " : "") + items.length +
        (items.length === 1 ? " result" : " results") + " across the roadmap";
    }).catch(() => { if (!stale) status = "Search unavailable. Clear your search to browse."; });
    return () => { stale = true; };
  });
  $effect(() => {
    const q = term;
    const route = current;
    const active = career;
    void tick().then(() => {
      if (!list || !route) return;
      list.scrollTop = 0;
      if (q || (active && !active.steps.includes(route))) return;
      const row = list.querySelector<HTMLElement>('[aria-current="page"]');
      // Chromium can report a height for a row inside a collapsed section.
      if (!row || row.closest("details:not([open])") || !row.offsetHeight || !list.clientHeight) return;
      const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
      if (offset > list.clientHeight - 52) list.scrollTop = offset - list.clientHeight / 2;
    });
  });
</script>

{#snippet link(path: string, text: string, fragment = "")}
  <a href={href(path) + fragment} data-dest={path} aria-current={current === path && !fragment ? "page" : undefined}>{text}</a>
{/snippet}

{#snippet project(p: Project, path: string, active: boolean)}
  {@const here = active && contains([p])}
  <details class="project" open={here}>
    <summary class:here>
      <span>{p.label}{p.optional && !p.route.endsWith("-practice/") ? " (optional)" : ""}</span>
      <small>{p.lessons.length}</small>
    </summary>
    <div class="branch" data-path={path}>
      {@render link(p.route, "Project overview")}
      {#each p.lessons as route, i}
        {@const step = career ? career.steps.indexOf(route) + 1 : i + 1}
        <a href={href(route)} data-dest={route} aria-current={here && current === route ? "page" : undefined}>
          <span class:done={studio?.done.has(route)} class="number">{studio?.done.has(route) ? "✓" : !career && i === p.lessons.length - 1 ? "◆" : step}</span>
          <span>{tree.titles[route]}</span>
        </a>
      {/each}
    </div>
  </details>
{/snippet}

{#snippet track(t: Track, name: string)}
  {@const active = selected === t}
  <details data-group={t.id} open={active}>
    <summary class:here={active}>{name}</summary>
    <div class="branch">
      {#if t === languages}
        {@render link("/prerequisites/", "C basics", "#2--learn-enough-c-to-read-a-program")}
      {/if}
      {#each t.projects as p, i}
        {#if p.stage && t.projects[i-1]?.stage !== p.stage}
          <div class="stage">{p.stage}</div>
        {/if}
        {@render project(p, t.id, active)}
      {/each}
    </div>
  </details>
{/snippet}

<nav class="roadTree" aria-label="Roadmap">
  <div class="focus">
    <Dropdown label="Career path" options={paths} value={career?.id ?? ""}
      onchange={(id) => { query = ""; focusPath(id); }} />
  </div>
  <div class="find">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg>
    <input type="search" aria-label="Search roadmap" placeholder="Search" bind:value={query}
      onkeydown={(event) => { if (event.key === "Escape" && query) {event.preventDefault(); query = "";} }} />
  </div>
  <div class="treeList" bind:this={list}>
    {#if term}
      <p role="status">{status}</p>
      {#each matches as item}
        <a class="result" href={href(item.href)} data-dest={item.href}>
          <small>{item.kind}</small><span>{item.title}</span>
        </a>
      {/each}
    {/if}
    <div hidden={!!term}>
      {#if !ready}
        <div class="plain">{@render link("/goals/", "Career paths")}</div>
      {/if}
      {#if career}
        {@const start = career.steps.find(r => !studio?.done.has(r)) ?? career.steps[0]}
        <div class="caption">{studio ? career.steps.filter(r => studio.done.has(r)).length + " of " + career.steps.length + " steps done" : career.steps.length + " steps"}</div>
        {@render link("/goals/" + career.id + "/", "Why these projects?")}
        {#if !career.steps.includes(current)}
        <a class="startPath" data-dest={start} data-path={career.id} href={href(start)}>
          {start === career.steps[0] ? "Start path" : "Continue path"} <span>→</span>
        </a>
        {/if}
        {#each careerProjects(tree, career.steps) as p}
          {@render project(p, career.id, true)}
        {/each}
      {:else}
        {@render link("/guide/", "How to use OSER")}
        {@render link("/prerequisites/", "Prerequisites")}
        {@render link("/toolchain/", "Development toolchain")}
        <div class="caption">Projects</div>
        {@render track(foundation, "Foundation")}
        <details data-group="specializations" open={selected && specializations.includes(selected)}>
          <summary class:here={selected && specializations.includes(selected)}>Specializations</summary>
          <div class="branch">
            {#each specializations as t}{@render track(t, t.name)}{/each}
          </div>
        </details>
        {@render track(languages, "Languages")}
      {/if}
      <div class="caption">Reference</div>
      {@render link("/topics/", "Concepts")}
      {@render link("/dsa/", "Data structures and algorithms")}
      {@render link("/techniques/", "Techniques")}
      {@render link("/books/", "Books")}
    </div>
  </div>
</nav>

<style>
  /* Boot.astro sets the theme, so without one there are no scripts. Offer a
     plain link then, instead of controls that need them. */
  :global(html:not([data-theme])) :is(.find, .focus) { display:none; }
  :global(html[data-theme]) .plain { display:none; }
  .roadTree {
    color: var(--text);
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    min-width: 0;
    width: 100%;
    font: var(--text-ui)/1.4 Geist, system-ui, sans-serif;
  }
  .treeList { padding: 0 8px 24px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
  .treeList [hidden] { display:none }
  .find { position: relative; flex: none; padding: 0 8px 4px; }
  .find svg { width:16px; height:16px; position:absolute; left:16px; top:6px; stroke:var(--muted); stroke-width:1.6; fill:none; pointer-events:none; }
  .roadTree input {
    min-width:0; width:100%; height:28px; font:inherit; color:var(--text); border:0; border-radius:6px;
  }
  .roadTree input { padding:0 8px 0 32px; background:var(--raised); }
  .focus { --dropdown-weight:500; display:flex; flex:none; align-items:center; height:40px; padding:0 8px; }
  .caption, .stage { font-size:var(--text-caption); color:var(--muted); }
  .caption { margin:16px 8px 4px; }
  .stage { margin:8px 8px 2px; }
  .roadTree .treeList a, .roadTree summary {
    display:flex; align-items:baseline; gap:8px; padding:5px 8px; color:var(--subtle); font-weight:400;
    text-decoration:none; border-radius:6px; cursor:pointer; overflow-wrap:anywhere; list-style:none;
  }
  .roadTree summary { color:var(--text); }
  .roadTree summary::-webkit-details-marker { display:none; }
  /* The chevron follows the name, so names and links share one left edge. */
  .roadTree summary::after {
    content:""; flex:none; align-self:center; width:5px; height:5px; border:solid var(--muted); border-width:0 1.25px 1.25px 0;
    transform:rotate(-45deg); margin-left:-2px;
  }
  .roadTree details[open] > summary::after { transform:translateY(-1px) rotate(45deg); }
  .roadTree summary small { order:1; margin-left:auto; color:var(--muted); font-size:var(--text-caption); font-variant-numeric:tabular-nums; }
  .roadTree .branch { padding-left:12px; }
  .roadTree .number { flex:none; min-width:16px; color:var(--muted); font-size:var(--text-caption); font-variant-numeric:tabular-nums; }
  .roadTree .done { color:var(--green); }
  .roadTree .treeList :is(a,summary):hover { background:var(--hover); color:var(--text); }
  .roadTree .treeList a[aria-current] { color:var(--text); background:var(--selected); }
  .roadTree a[aria-current] .number:not(.done) { color:var(--gold); }
  .roadTree p { padding:0 8px; color:var(--muted); }
  .roadTree .treeList .result { display:grid; gap:0; }
  .roadTree .result small { font-size:12px; color:var(--muted); }
</style>
