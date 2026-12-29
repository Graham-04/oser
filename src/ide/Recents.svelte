<script lang="ts">
  import Icon from "./Icon.svelte";
  import type { Recent } from "./practice.svelte";
  let {
    items,
    current = "",
    choose,
    opened,
  }: {
    items: Recent[];
    current?: string;
    choose: (route: string) => void;
    opened?: () => void;
  } = $props();
  let trigger = $state<HTMLButtonElement>()!;
  let popover = $state<HTMLDivElement>()!;
  let expanded = $state(false);
  function position() {
    const box = trigger.getBoundingClientRect();
    popover.style.top = box.bottom + 6 + "px";
    popover.style.left = Math.max(8, Math.min(innerWidth - 328, box.left - 4)) + "px";
  }
  function toggle() {
    if (popover.matches(":popover-open")) return popover.hidePopover();
    position();
    popover.showPopover();
    opened?.();
  }
</script>

<svelte:window onresize={() => { if (popover?.matches(":popover-open")) position(); }}/>
{#if items.length}
  <button
    bind:this={trigger}
    id="recentExercises"
    aria-controls="recentList"
    aria-expanded={expanded}
    title="Recently opened exercises"
    onclick={toggle}
  ><Icon name="history" />Recent</button>
  <div id="recentList" popover="auto" bind:this={popover}
    ontoggle={(e) => expanded = e.newState === "open"}>
    {#each items as { route, title, project } (route)}
      <button
        onclick={() => { popover.hidePopover(); choose(route); }}
        aria-current={route === current ? "page" : undefined}
      >
        <span {title}>{title}</span>
        <small>{project}</small>
      </button>
    {/each}
  </div>
{/if}

<style>
  #recentExercises:focus-visible { outline:1px solid var(--muted) !important; outline-offset:-1px; }
  #recentList { margin:0; inset:auto; width:min(320px, 100vw - 16px); max-height:70dvh; overflow:auto; padding:4px; border:0; border-radius:10px; background:var(--float); color:var(--text); box-shadow:0 8px 28px var(--shadow); }
  #recentList button { display:block; width:100%; height:auto; padding:6px 8px; border:0; border-radius:6px; background:none; color:var(--text); font:400 13px/18px Geist, system-ui, sans-serif; text-align:left; cursor:pointer; }
  #recentList button + button { margin-top:2px; }
  #recentList button:hover { background:var(--fill); }
  #recentList button[aria-current] { background:var(--fill); }
  #recentList :is(span, small) { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  #recentList small { color:var(--muted); font-size:12px; line-height:16px; }
</style>
