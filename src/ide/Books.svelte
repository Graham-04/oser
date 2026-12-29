<script>
  import { onMount, untrack, tick } from "svelte";
  import { SvelteMap } from "svelte/reactivity";
  import Icon from "./Icon.svelte";
  import BookReader from "./BookReader.svelte";
  let { studio } = $props();
  const shelf = untrack(() => studio.shelf);
  const sessions = new SvelteMap();
  let dialog, picker, choose, reader;
  let selected = $state.raw();
  let saving = $state(false);
  let remove = $state(false);
  let dropping = $state(false);
  let error = $state("");
  let existing = $state("");
  let active = $derived(sessions.get(studio.bookTab));
  let request = $state.raw();
  let sequence = 0;
  const load = () => import("./pdf.js");

  onMount(() => {
    document.getElementById("editor").append(reader);
    return () => {
      sequence++;
      reader.remove();
    };
  });

  $effect(() => {
    const intent = studio.bookRequest;
    if (intent)
      untrack(() => {
        studio.bookRequest = undefined;
        void handle(intent);
      });
  });

  async function handle(intent) {
    const book = studio.books.get(intent.name);
    const current = { ...book, locator: intent.locator };
    const ticket = ++sequence;
    let file;
    error = "";
    try {
      file = await shelf.file(book.key);
    } catch {
      error = "Allow site storage to attach a PDF on this device.";
    }
    if (ticket !== sequence) return;
    if (!file || intent.manage) {
      selected = current;
      existing = file ? file.name || current.key + ".pdf" : "";
      remove = false;
      picker.value = "";
      dropping = false;
      dialog.showModal();
      await tick();
      choose?.focus({ focusVisible: false });
      return;
    }
    open(current);
  }

  function open(book, prepared) {
    studio.closeDialogs();
    if (studio.layout === "tabs") studio.showPanel("code");
    const session = sessions.get(book.key) || { ...book, prepared, zoom: "page-width" };
    sessions.set(book.key, session);
    request = book.locator ? { key: book.key, locator: book.locator } : undefined;
    studio.editor.openBook(book.key);
    void tick().then(() => reader.focus({ preventScroll: true }));
  }

  async function replace(file) {
    const previous = sessions.get(selected.key);
    if (previous) previous.discard = true;
    try {
      await shelf.replace(selected.key, file);
      sessions.delete(selected.key);
    } catch (error) {
      if (previous) previous.discard = false;
      throw error;
    }
  }

  async function attach(file) {
    if (!file || saving) return;
    saving = true;
    error = "";
    let document;
    try {
      const library = await load();
      document = await library.openDocument(file);
      await document.getPage(1);
      await replace(file);
      await studio.refreshBooks();
      dialog.close();
      open(selected, document);
      document = null;
    } catch (e) {
      error =
        e.name === "PasswordException"
          ? "Choose an unlocked copy of the PDF."
          : e.name === "QuotaExceededError"
            ? "Not enough browser storage. Free up space and try again."
            : "Couldn't open or store that PDF. Check the file and browser storage.";
    } finally {
      if (document) await document.loadingTask.destroy();
      saving = false;
      picker.value = "";
    }
  }

  async function detach() {
    saving = true;
    try {
      await replace(null);
      studio.editor.closeBook(selected.key);
      await studio.refreshBooks();
      dialog.close();
    } catch {
      error = "Couldn't remove this copy. Try again.";
    } finally {
      saving = false;
    }
  }
</script>

<!-- A drop stops here, or the editor would add the PDF to the project files. -->
<dialog
  class="bookDialog"
  bind:this={dialog}
  aria-labelledby="bookName"
  oncancel={(e) => {
    if (saving) e.preventDefault();
  }}
  ondragover={(e) => {
    e.preventDefault();
    e.stopPropagation();
    dropping = !saving;
  }}
  ondragleave={(e) => {
    if (!dialog.contains(e.relatedTarget)) dropping = false;
  }}
  ondrop={(e) => {
    e.preventDefault();
    e.stopPropagation();
    dropping = false;
    attach(e.dataTransfer.files[0]);
  }}
>
  <header>
    <div>
      <h2 id="bookName">{selected?.name}</h2>
      <p>{selected?.edition}</p>
    </div>
    <button class="close" aria-label="Close" disabled={saving} onclick={() => dialog.close()}>
      <Icon name="close" />
    </button>
  </header>
  <input
    hidden
    type="file"
    accept="application/pdf,.pdf"
    aria-label="Choose a PDF"
    bind:this={picker}
    onchange={() => attach(picker.files[0])}
  />
  {#if existing}
    <div class="copy" class:dropping>
      <Icon name="book" />
      <span>{saving ? "One moment…" : remove ? "Remove this copy?" : existing}</span>
      {#if remove}
        <button disabled={saving} onclick={() => (remove = false)}>Keep</button>
        <button class="danger" disabled={saving} onclick={detach}>Remove</button>
      {:else}
        <button bind:this={choose} disabled={saving} onclick={() => picker.click()}>Replace</button>
        <button disabled={saving} onclick={() => (remove = true)}>Remove</button>
      {/if}
    </div>
  {:else}
    <button
      class="choose"
      class:dropping
      bind:this={choose}
      disabled={saving}
      onclick={() => picker.click()}
    >
      <Icon name="book" />
      <span>{saving ? "Opening…" : "Choose your PDF or drop it here"}</span>
      {#if selected?.locator}<small>Opens at {selected.locator}</small>{/if}
    </button>
  {/if}
  {#if error}<p class="problem" role="alert">{error}</p>{/if}
  <p class="note">Your PDF stays in this browser until you clear its site data.</p>
</dialog>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<section
  id="bookView"
  aria-label="PDF reader"
  tabindex="0"
  bind:this={reader}
  hidden={!studio.bookTab}
>
  {#if active}
    {#key active}
      <BookReader session={active} {shelf} {request} consumed={() => (request = undefined)} />
    {/key}
  {/if}
</section>

<style>
  .bookDialog {
    width: min(400px, calc(100vw - 24px));
    margin: auto;
    padding: 16px;
    border-radius: 12px;
    font:
      13px/20px Geist,
      system-ui,
      sans-serif;
  }
  header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }
  .bookDialog h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 500;
    line-height: 20px;
  }
  .bookDialog p {
    margin: 0;
    color: var(--muted);
  }
  .bookDialog button {
    height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: 6px;
    background: var(--fill);
    color: var(--text);
    font-size: 13px;
    font-weight: 400;
  }
  .bookDialog button:hover:enabled {
    background: var(--fill-strong);
  }
  .bookDialog .close {
    flex: none;
    width: 28px;
    margin: -4px -4px 0 0;
    padding: 0;
    background: none;
    color: var(--muted);
  }
  .bookDialog .close:hover:enabled {
    background: none;
    color: var(--text);
  }
  .bookDialog :global(svg) {
    flex: none;
    width: 16px;
    height: 16px;
  }
  .bookDialog .choose {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 120px;
    margin: 16px 0 12px;
    border-radius: 8px;
    line-height: 20px;
  }
  .choose :global(svg) {
    width: 20px;
    height: 20px;
    margin-bottom: 8px;
  }
  .bookDialog :is(.choose, .copy) > :global(svg) {
    color: var(--gold);
  }
  .choose small {
    color: var(--muted);
    font-size: 12px;
  }
  .copy {
    display: flex;
    align-items: center;
    gap: 4px;
    margin: 16px 0 12px;
    padding: 6px 6px 6px 12px;
    border-radius: 8px;
    background: var(--fill);
  }
  .copy span {
    flex: 1;
    min-width: 0;
    margin-left: 6px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bookDialog .copy .danger {
    color: var(--danger);
  }
  .bookDialog :is(.choose, .copy).dropping {
    background: var(--fill-strong);
  }
  .bookDialog .problem {
    margin-bottom: 8px;
    color: var(--danger);
  }
  .bookDialog .note {
    font-size: 12px;
    line-height: 16px;
  }
  #bookView:not([hidden]) {
    display: flex;
  }
  #bookView {
    position: absolute;
    inset: 0;
    z-index: 4;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    background: var(--base);
    outline: none;
  }
  #bookView {
    container: book / inline-size;
  }
</style>
