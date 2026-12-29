<script>
  import Icon from "../Icon.svelte";
  import { placeMenu } from "../../lib/popover";
  let { language } = $props();
  const names = { c: "C", cpp: "C++", zig: "Zig", rs: "Rust" };
  const version = "0.17.1";
  let trigger, menu;
  let expanded = $state(false);
  let current = $derived(language.lang);
  let label = $derived(language.label || names[current]);
  function place() {
    expanded = menu.matches(":popover-open");
    if (expanded) placeMenu(trigger, menu);
  }
  function choose(lang) {
    menu.hidePopover();
    if (current !== lang) language.select(lang);
    else trigger.focus();
  }
</script>

<svelte:window onresize={place} />
<fieldset id="languages" aria-label="Language">
  <button
    id="languageChoice"
    bind:this={trigger}
    popovertarget="languageMenu"
    aria-expanded={expanded}
    title={"Language and standard: " + names[current]}
    aria-label={"Language: " + label}
  >
    <Icon name={current} /><span>{label}</span><Icon name="down" />
  </button>
  <span id="zigVersion" hidden>{version}</span>
  <div id="languageMenu" class="toolbarMenu" bind:this={menu} popover="auto" ontoggle={place}>
    {#each Object.entries(names) as [lang, name]}
      <button
        aria-pressed={lang === current}
        aria-label={name}
        title={lang === "rs" ? "Rust 2024. Downloads 26 MiB on first use" : undefined}
        onclick={() => choose(lang)}
      >
        <Icon name={lang} />{name}{#if lang === "rs"}<small>
            Preview
          </small>{:else if lang === "zig"}<small>{version}</small>{/if}
      </button>
    {/each}
    {#each ["c", "cpp"] as lang}
      <span class="languageStandard" hidden={current !== lang}>
        Standard<span id={lang + "Standard"}></span>
      </span>
    {/each}
  </div>
</fieldset>
