<script lang="ts">
  import type { Snippet } from "svelte";
  import Icon from "./Icon.svelte";
  // Settings and links used now and then. It works without scripts, so the
  // Docs pages can render it as plain HTML.
  let { children }: { children: Snippet } = $props();
</script>

<button id="siteMenuToggle" popovertarget="siteMenu" title="Settings and help" aria-label="Settings and help">
  <Icon name="settings" />
</button>
<div id="siteMenu" popover="auto">{@render children()}</div>
