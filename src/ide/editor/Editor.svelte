<script>
  import { onMount } from "svelte";
  import Languages from "./Languages.svelte";
  import Tools from "./Tools.svelte";
  import markup from "./markup.html?raw";

  let { studio, ui } = $props();

  // CORE owns the surrounding editor DOM. Keep these controls live in Svelte.
  onMount(() => {
    for (const [slot, control] of [
      ["langSlot", "languages"],
      ["testSlot", "tests"],
      ["toolSlot", "tools"],
    ]) {
      document.getElementById(slot).replaceWith(document.getElementById(control));
    }
  });
</script>

<!-- Static, reviewed markup bundled with the application. -->
{@html markup}
<Languages language={ui.language} />
<Tools {studio} />
<div id="tests" class="workshop" role="tabpanel" tabindex="0" aria-labelledby="testsTab" hidden>
  {#if studio?.route && studio.testRequest}
    {#key studio.bufferKey}
      {#await import("../workshop/Tests.svelte")}
        <p>Loading tests…</p>
      {:then module}
        {@const Tests = module.default}
        <Tests {studio} />
      {:catch problem}
        <p role="alert">{problem.message}</p>
      {/await}
    {/key}
  {/if}
</div>
