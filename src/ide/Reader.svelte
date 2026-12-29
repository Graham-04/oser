<script lang="ts">
  import Quiz from "./Quiz.svelte";
  import Icon from "./Icon.svelte";
  import Footer from "./Footer.svelte";
  import Course from "./Course.svelte";
  import Comments from "../components/Comments.svelte";
  import { prefersReducedMotion } from "svelte/motion";
  import { label } from "./catalog";
  import type { Studio } from "./studio.svelte";
  import type { User } from "../lib/api";

  let {
    studio: s,
    user,
    signIn,
    unavailable,
  }: {
    studio: Studio;
    user: User | null | undefined;
    signIn: () => void;
    unavailable: boolean;
  } = $props();
  const tabs = [
    { name: "lesson", label: "Exercise", icon: "lesson" },
    { name: "quiz", label: "Quiz", icon: "quiz" },
    { name: "discussion", label: "Discussion", icon: "talk" },
  ];
  let view = $derived(s.view);
  let page = $derived(s.page);
  let linked = $derived(["lesson", "discussion", "quiz"].includes(view));
  let paper = $derived(s.catalog.pages[s.active]);
  let last = $derived(!s.neighbor(1));
  // Only the path chosen in the roadmap numbers its exercises.
  let career = $derived(s.career?.id === s.pathId ? s.career : undefined);
  let nextTitle = $derived(
    last
      ? "Roadmap"
      : !career && s.route === s.project.lessons.at(-1)
        ? "Next project"
        : "Next exercise",
  );
  let steps = $derived(career?.steps ?? s.project.lessons);
  let step = $derived(steps.indexOf(s.route) + 1);
  let reader = $state<HTMLElement>();

  // Views slide in from the side they are on: exercises are to the right of the
  // roadmap. Views next to each other only fade.
  const depth = (name: string) =>
    name === "projects" ? 0 : ["lesson", "quiz", "discussion"].includes(name) ? 2 : 1;
  let shown = { place: "", depth: 0 };
  $effect(() => {
    const from = shown;
    shown = { place: s.route + s.active, depth: depth(view) };
    if (
      from.place === shown.place ||
      s.layout !== "split" ||
      "loading" in document.documentElement.dataset ||
      prefersReducedMotion.current
    )
      return;
    const side = Math.sign(shown.depth - from.depth);
    const enter = (selector: string, x: number) => {
      for (const node of reader!.querySelectorAll(selector))
        node.animate(
          [{ opacity: 0, transform: `translateX(${x}px)` }, {}],
          { duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" },
        );
    };
    enter("#splitPaper, #splitQuiz, #splitThread, #reading, .find, .sideList", side * 12);
    if (side) enter("#lessonNav", 0);
  });
  let discuss = $derived("https://oser.cc" + s.route + "#comments");
</script>

{#snippet origin()}
  {#if s.origin && s.catalog.pages[s.origin]}
    <nav class="trail" aria-label="Where you came from">
      <button onclick={() => history.back()}>
        <Icon name="left" />
        <span>Back to {s.origin === "/dsa/" ? "Data structures and algorithms" : s.catalog.pages[s.origin].title}</span>
      </button>
    </nav>
  {/if}
{/snippet}

{#snippet resume()}
  <button id="returnLesson" title={s.catalog.pages[s.resume]?.title} disabled={s.resuming} onclick={() => s.continueExercise()}>
    Continue <Icon name="arrow" />
  </button>
{/snippet}

<article id="reader" aria-label="Roadmap and lessons" data-screen={view} bind:this={reader}>
  <nav id="projectBar" aria-label="Place in the roadmap" hidden={s.layout !== "split" || (!linked && view !== "overview")}>
    <button id="toRoadmap" title={"Show " + s.project.label + " in the roadmap"} onclick={() => s.browseProject()}>
      <Icon name="left" /><span>{s.project.label}</span>
    </button>
    {#if view === "overview"}{@render resume()}
    {:else}
      <div id="siteTabs" role="group" aria-label="Current exercise">
        {#each tabs as { name, label, icon } (name)}
          <button title={label} aria-label={label} aria-pressed={view === name} onclick={() => s.open(name)}>
            <Icon name={icon} />
          </button>
        {/each}
      </div>
    {/if}
  </nav>
  <div id="siteBack" class="refBar" hidden={linked || ["projects", "overview"].includes(view)}>
    <button id="sitePrevious" onclick={() => (s.canGoBack ? history.back() : s.map())}>
      <Icon name="left" />{s.canGoBack ? "Back" : "Roadmap"}
    </button>
    {#if view !== "overview"}{@render resume()}{/if}
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Allow keyboard scrolling within this pane.) -->
  <div class="prose splitPage" tabindex="0" id="splitPaper" hidden={!paper}>
    {#if paper}
      {@html paper.body}
      <Footer page={paper} title={s.catalog.home.title} />
    {/if}
  </div>
  <div id="splitQuiz" class="prose splitPage" hidden={view !== "quiz" && view !== "review"}>
    {#if view === "quiz" || view === "review"}
      {#key view + s.route}
        {#if view === "quiz"}{@render origin()}{/if}
        <Quiz studio={s} />
      {/key}
    {/if}
  </div>
  <div class="splitPage" id="splitList" hidden={view !== "projects"}>
    {#if s.hasProjects}<Course studio={s} />{/if}
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Allow keyboard scrolling within this pane.) -->
  <div class="prose splitPage" tabindex="0" id="splitThread" hidden={view !== "discussion"}>
    <div class="eyebrow" id="threadLabel">{label(page)} discussion</div>
    <h1 id="threadTitle">{page.title}</h1>
    <div id="comments" data-thread={s.hasDiscussion ? page.thread : undefined}>
      {#if unavailable}Comments are unavailable.
      {:else if s.hasDiscussion && user !== undefined}
        {#key page.thread + ":" + user?.id}<Comments id={page.thread} {user} {signIn} />{/key}
      {/if}
    </div>
  </div>
  <div class="readerbar">
    <button data-overview onclick={() => s.read(page.project)}>
      <Icon name="book" /><span>Project overview</span>
    </button>
    <a
      id="discuss"
      hidden={!!page.lang}
      href={discuss}
      target="_blank"
      rel="noopener noreferrer"
      title="Open exercise discussion on oser.cc"
    >
      <Icon name="talk" /> Discuss <Icon name="external" />
    </a>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Allow keyboard scrolling within this pane.) -->
  <div id="reading" class="prose" tabindex="0">
    {#if s.layout === "split"}
      {@render origin()}
      <div class="eyebrow">Exercise {step} of {steps.length}</div>
    {/if}
    {@html s.content.html}
    <div class="readerExtras">
      <button data-overview onclick={() => s.read(page.project)}>Project overview</button><a
        target="_blank"
        rel="noopener noreferrer"
        href={discuss}
      >
        Discuss on OSER ↗
      </a>
    </div>
    <Footer {page} title={s.catalog.home.title} />
  </div>
  <div id="lessonNav">
    <button
      id="prev"
      aria-label="Previous exercise"
      disabled={!s.neighbor(-1)}
      onclick={() => s.next(-1)}
    >
      <Icon name="left" />
    </button>
    <button
      id="complete"
      title={user ? "Sync completion to your account" : "Remember completion in this browser"}
      aria-pressed={s.done.has(s.route)}
      onclick={() => s.complete()}
    >
      <Icon name="check" /> <span>{s.done.has(s.route) ? "Completed" : "Mark complete"}</span>
    </button>
    <button id="next" title={nextTitle} aria-label={nextTitle} onclick={() => s.next(1)}>
      {last ? "Roadmap" : "Next"}
      <Icon name="arrow" />
    </button>
  </div>
</article>
