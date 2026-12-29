<script>
  import Icon from "../Icon.svelte";
  import { placeMenu } from "../../lib/popover";
  let { studio } = $props();
  const tools = [
    ["notes", "Notes", "note"],
    ["memory", "Memory", "trace"],
    ["snapshots", "Snapshots", "history"],
  ];
  let trigger, menu;
  let expanded = $state(false);
  function place() {
    expanded = menu.matches(":popover-open");
    if (expanded) placeMenu(trigger, menu);
  }
  function choose(name) {
    menu.hidePopover();
    studio.setSide(studio.side === name ? "" : name);
  }
</script>

<svelte:window onresize={place} />
<div id="tools">
  <button
    id="toolsToggle"
    bind:this={trigger}
    popovertarget="toolMenu"
    aria-expanded={expanded}
    title="More tools"
    aria-label="More tools"
    disabled={!studio?.route}
  >
    <Icon name="more" />
  </button>
  <div id="toolMenu" class="toolbarMenu" bind:this={menu} popover="auto" ontoggle={place}>
    {#each tools as [name, title, icon]}
      <button aria-controls="sidePane" aria-pressed={studio?.side === name} onclick={() => choose(name)}>
        <Icon name={icon} />{title}
      </button>
    {/each}
  </div>
</div>
