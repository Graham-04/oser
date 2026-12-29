<script>
  import { onMount } from "svelte";
  import Palette from "./Palette.svelte";
  let { studio } = $props();
  let modal;
  // The shortcut that opens the palette also closes it.
  function onkeydown(e) {
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
      e.preventDefault();
      modal.close();
    }
  }
  onMount(() => {
    modal.showModal();
    return () => modal.close();
  });
</script>

<dialog
  class="workshop labDialog palette"
  aria-label="Command palette"
  bind:this={modal}
  {onkeydown}
  onclose={() => (studio.paletteOpen = false)}
>
  <Palette {studio} close={() => modal.close()} />
</dialog>
