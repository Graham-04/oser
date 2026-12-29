<script lang="ts" module>
  export type Option<T> = {
    label: string;
    value?: T;
    // A name from Icon.svelte, drawn in any CSS color.
    icon?: string;
    color?: string;
    detail?: string;
    disabled?: boolean;
    // Opens beside this row. The row itself then has no value.
    options?: Option<T>[];
  };
</script>

<script lang="ts" generics="T extends string | number">
  import { tick } from "svelte";
  import Icon from "../ide/Icon.svelte";
  import { inSafeTriangle, placeMenu, placeSubmenu } from "../lib/popover";

  let {
    label,
    options,
    value,
    onchange,
    disabled = false,
    search = false,
    align = "start",
  }: {
    label: string;
    options: Option<T>[];
    value: T | undefined;
    onchange: (value: T) => void;
    disabled?: boolean;
    // Adds a field that filters a long list.
    search?: boolean;
    // The side of the button that the menu lines up with.
    align?: "start" | "end";
  } = $props();

  const id = $props.id();
  let trigger = $state<HTMLButtonElement>()!;
  let menu = $state<HTMLDivElement>()!;
  let submenu = $state<HTMLDivElement>();
  let open = $state(false);
  let branch = $state.raw<Option<T>>();
  let field = $state<HTMLInputElement>();
  let query = $state("");
  let current = $derived(options.flatMap((o) => o.options ?? o).find((o) => o.value === value));

  let shown = $derived.by(() => {
    const words = query.trim().toLowerCase();
    return words ? options.filter((o) => o.label.toLowerCase().includes(words)) : options;
  });

  // Where the pointer last was on the open branch, and a wait for it to settle.
  let left = { x: 0, y: 0 };
  let settle: ReturnType<typeof setTimeout> | undefined;

  const rows = (list: HTMLElement) =>
    [...list.querySelectorAll<HTMLButtonElement>(":scope > button:enabled")];
  const focus = (row?: HTMLElement | null) => {
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "nearest" });
  };
  const chosen = (list: HTMLElement) =>
    list.querySelector<HTMLElement>(":scope > :is([aria-checked=true], [data-chosen])") ?? rows(list)[0];

  function toggled(event: ToggleEvent) {
    clearTimeout(settle);
    if (event.newState !== "open") {
      open = false;
      branch = undefined;
      query = "";
      return;
    }
    placeMenu(trigger, menu, align);
    focus(chosen(menu));
    field?.focus({ preventScroll: true });
  }
  async function filter() {
    await tick();
    menu.scrollTop = 0;
    placeMenu(trigger, menu, align);
  }
  function close() {
    menu.hidePopover();
    trigger.focus({ preventScroll: true });
  }
  function choose(option: Option<T>) {
    if (option.options) return void enter(option);
    close();
    if (option.value !== undefined && option.value !== value) onchange(option.value);
  }
  async function enter(option: Option<T>) {
    branch = option;
    await tick();
    if (submenu) focus(chosen(submenu));
  }
  function leave() {
    const row = menu.querySelector<HTMLElement>("[aria-expanded=true]");
    branch = undefined;
    focus(row);
  }
  function beside(node: HTMLElement) {
    node.showPopover();
    placeSubmenu(menu.querySelector<HTMLElement>("[aria-expanded=true]")!, node);
  }

  function hover(event: PointerEvent, option: Option<T>) {
    if (event.pointerType !== "mouse") return;
    clearTimeout(settle);
    const row = event.currentTarget as HTMLElement;
    const at = { x: event.clientX, y: event.clientY };
    const inner = submenu?.contains(row);
    const point = () => {
      if (!inner) {
        left = at;
        branch = option.options && option;
      }
      row.focus({ preventScroll: true });
    };
    if (
      submenu &&
      !inner &&
      branch !== option &&
      inSafeTriangle(left, at, submenu.getBoundingClientRect())
    )
      // Stopping on the way there means this row was the target after all.
      settle = setTimeout(point, 200);
    else point();
  }

  function keydown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const inner = submenu?.contains(document.activeElement);
    const typing = document.activeElement === field;
    const list = rows(inner ? submenu! : menu);
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const letter = event.key.toLowerCase();
    if (event.key === "ArrowDown") focus(list[(at + 1) % list.length]);
    else if (event.key === "ArrowUp") focus(list.at(at < 0 ? -1 : at - 1));
    else if (typing && event.key === "Enter") list[0]?.click();
    else if (typing && !["Escape", "Tab"].includes(event.key)) return event.stopPropagation();
    else if (event.key === "Home") focus(list[0]);
    else if (event.key === "End") focus(list.at(-1));
    else if (event.key === "ArrowRight") {
      if (!inner && list[at]?.ariaHasPopup) list[at].click();
    } else if (event.key === "ArrowLeft") {
      if (inner) leave();
    } else if (event.key === "Escape") inner ? leave() : close();
    else if (event.key === "Tab") close();
    else if (field && /^(\S|backspace)$/.test(letter)) {
      // The key lands in the field once that has the focus.
      field.focus({ preventScroll: true });
      return event.stopPropagation();
    } else if (/^\S$/.test(letter)) {
      // Typing a letter goes to the next row that starts with it.
      const next = [...list.slice(at + 1), ...list.slice(0, at + 1)];
      focus(next.find((row) => row.textContent!.trim().toLowerCase().startsWith(letter)));
    } else return;
    event.stopPropagation();
    if (event.key !== "Tab") event.preventDefault();
  }
</script>

<svelte:window
  onresize={() => open && menu.hidePopover()}
  onscrollcapture={(e) => {
    if (open && !menu.contains(e.target as Node)) menu.hidePopover();
  }}
/>

{#snippet list(options: Option<T>[])}
  {#each options as option}
    <button
      type="button"
      class="option"
      tabindex="-1"
      role={option.options ? "menuitem" : "menuitemradio"}
      aria-checked={option.options ? undefined : option.value === value}
      aria-haspopup={option.options ? "menu" : undefined}
      aria-expanded={option.options ? branch === option : undefined}
      data-chosen={option.options?.some((o) => o.value === value) || undefined}
      disabled={option.disabled}
      onpointermove={(e) => hover(e, option)}
      onclick={() => choose(option)}
    >
      {#if option.icon}<span class="icon" style:color={option.color}><Icon name={option.icon} /></span>{/if}
      <span class="label">{option.label}</span>
      {#if option.detail}<small>{option.detail}</small>{/if}
      {#if option.options}<span class="end"><Icon name="right" /></span>
      {:else if option.value === value}<span class="end"><Icon name="check" /></span>{/if}
    </button>
  {/each}
{/snippet}

<div class="dropdown">
  <button
    type="button"
    class="trigger"
    bind:this={trigger}
    popovertarget={id}
    aria-haspopup="menu"
    aria-expanded={open}
    aria-label={current ? `${label}: ${current.label}` : label}
    {disabled}
    onkeydown={(e) => {
      if (open || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
      e.preventDefault();
      menu.showPopover();
    }}
  >
    <span class="label">{current?.label ?? label}</span><Icon name="down" />
  </button>
  <!-- svelte-ignore a11y_interactive_supports_focus (Its rows take the focus.) -->
  <div
    {id}
    class="menu"
    role="menu"
    aria-label={label}
    popover="auto"
    bind:this={menu}
    onbeforetoggle={(e) => e.newState === "open" && (open = true)}
    ontoggle={toggled}
    onkeydown={keydown}
    onpointerleave={() => clearTimeout(settle)}
  >
    {#if open}
      {#if search}
        <input
          type="search"
          aria-label="Search {label.toLowerCase()}"
          placeholder="Search"
          autocomplete="off"
          spellcheck="false"
          bind:this={field}
          bind:value={query}
          oninput={filter}
        />
      {/if}
      {@render list(shown)}
      {#if !shown.length}<p>No results</p>{/if}
    {/if}
    {#if branch?.options}
      {#key branch}
        <div
          class="menu"
          role="menu"
          tabindex="-1"
          aria-label={branch.label}
          popover="manual"
          bind:this={submenu}
          {@attach beside}
          ontoggle={(e) => e.stopPropagation()}
          onpointerenter={() => clearTimeout(settle)}
        >
          {@render list(branch.options)}
        </div>
      {/key}
    {/if}
  </div>
</div>

<style>
  .dropdown { display: flex; min-width: 0; }
  /* The :not() outranks a page's own button and field styles, which use ids. */
  .dropdown:not(#_#_#_) :is(.trigger, .option) {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    height: 28px;
    margin: 0;
    padding: 0 8px;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--text);
    font: 400 13px/20px Geist, system-ui, sans-serif;
    text-align: left;
    white-space: nowrap;
    cursor: pointer;
  }
  .dropdown:not(#_#_#_) .trigger {
    gap: 6px;
    min-width: 0;
    background: var(--dropdown-fill, none);
    font-weight: var(--dropdown-weight, 400);
  }
  .dropdown:not(#_#_#_) .trigger:is(:hover, [aria-expanded="true"]) {
    background: var(--dropdown-fill-hover, var(--hover));
  }
  .dropdown:not(#_#_#_) :is(.trigger, .option):disabled { opacity: 0.5; cursor: default; }
  .dropdown .label { overflow: hidden; text-overflow: ellipsis; }
  .dropdown:not(#_#_#_) :global(svg) {
    display: block;
    flex: none;
    width: 16px;
    height: 16px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .dropdown:not(#_#_#_) .trigger > :global(svg) { width: 12px; height: 12px; color: var(--muted); }
  .menu {
    position: fixed;
    inset: auto;
    box-sizing: border-box;
    min-width: 160px;
    max-width: min(320px, 100vw - 12px);
    max-height: min(400px, 100dvh - 12px);
    margin: 0;
    padding: 4px;
    border: 0;
    border-radius: 10px;
    overflow: hidden auto;
    overscroll-behavior: contain;
    background: var(--float);
    color: var(--text);
    box-shadow: 0 8px 28px var(--shadow);
  }
  .dropdown:not(#_#_#_) .option { gap: 8px; width: 100%; }
  .dropdown:not(#_#_#_) .option:is(:focus, [aria-expanded="true"]) {
    outline: none;
    background: var(--fill);
  }
  .icon, .end { flex: none; color: var(--muted); }
  .end { margin-left: auto; padding-left: 8px; }
  .dropdown:not(#_#_#_) .end :global(svg) { width: 14px; height: 14px; }
  .dropdown:not(#_#_#_) input {
    position: sticky;
    top: -4px;
    z-index: 1;
    display: block;
    width: calc(100% + 8px);
    height: 36px;
    margin: -4px -4px 4px;
    padding: 0 12px;
    border: 0;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    outline: none;
    background: var(--float);
    color: var(--text);
    font: 400 13px/20px Geist, system-ui, sans-serif;
  }
  p { margin: 4px 8px; color: var(--muted); font-size: 13px; }
  small { flex: none; margin-left: auto; color: var(--muted); font-size: 12px; }
  small + .end { margin-left: 0; }
</style>
