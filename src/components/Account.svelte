<script lang="ts">
  import { tick } from "svelte";
  import { api, reason, type User } from "../lib/api";

  let {
    user,
    changed,
    quickLogout = false,
    beforeLogout,
  }: {
    user: User | null;
    changed: (viewer: User | null, copyGuest?: boolean) => void;
    beforeLogout?: () => Promise<boolean>;
    quickLogout?: boolean;
  } = $props();
  const titles = {
    login: "Sign in",
    register: "Create account",
    account: "Your account",
    password: "Change password",
    "delete-account": "Delete account",
  };
  type Mode = keyof typeof titles;
  let modal: HTMLDialogElement;
  let mode = $state<Mode>("login");
  let username = $state("");
  let password = $state("");
  let next = $state("");
  let copyGuest = $state(false);
  let busy = $state(false);
  let message = $state("");

  function reset() {
    password = "";
    next = "";
    message = "";
  }
  async function show(page: Mode) {
    reset();
    mode = page;
    await tick();
    if (!modal.open) modal.showModal();
    modal.querySelector<HTMLElement>("input, .actions button")?.focus();
  }
  export function open() {
    copyGuest = false;
    username = "";
    void show(user ? "account" : "login");
  }
  async function submit(action: Mode | "logout") {
    if (busy) return;
    busy = true;
    message = "";
    try {
      if (action === "logout" && beforeLogout && !(await beforeLogout()))
        return;
      await api(
        action,
        action === "logout" ? {} : { username, password, next },
      );
      reset();
      if (action === "password") {
        mode = "account";
        message = "Password changed. Other sessions signed out.";
        return;
      }
      user =
        action === "logout" || action === "delete-account"
          ? null
          : (await api<{ user: User | null }>("me")).user;
      if (!user && (action === "login" || action === "register"))
        throw Error(
          "Could not start a session. Allow cookies and try signing in.",
        );
      modal.close();
      changed(user, copyGuest);
    } catch (error) {
      if (action === "logout" && !modal.open) await show("account");
      message = reason(error);
    } finally {
      busy = false;
    }
  }
</script>

<button class="plain" aria-haspopup="dialog" onclick={open}>
  {user ? "Account" : "Sign in"}
</button>
{#if user && quickLogout}
  <button
    class="quick-logout"
    title="Sign out"
    aria-label="Sign out"
    disabled={busy}
    onclick={() => submit("logout")}
  >
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M10 4H4v16h6M9 12h12m-4-4 4 4-4 4" />
    </svg>
  </button>
{/if}
<dialog
  class="account"
  bind:this={modal}
  aria-labelledby="account-heading"
  onclose={reset}
  oncancel={(e) => {
    if (busy) e.preventDefault();
  }}
>
  <div class="account-title">
    <h2 id="account-heading">{titles[mode]}</h2>
    <button
      class="close"
      aria-label="Close account"
      disabled={busy}
      onclick={() => modal.close()}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
    </button>
  </div>
  {#if mode === "account" && user}
    <p>Signed in as <strong>@{user.username}</strong></p>
    <div class="actions">
      <button class="action" disabled={busy} onclick={() => submit("logout")}>
        Sign out
      </button>
      <button class="plain" disabled={busy} onclick={() => show("password")}>
        Change password
      </button>
      <button
        class="plain"
        disabled={busy}
        onclick={() => show("delete-account")}
      >
        Delete account
      </button>
    </div>
  {:else}
    <form
      method="dialog"
      onsubmit={(e) => {
        e.preventDefault();
        void submit(mode);
      }}
    >
      {#if mode === "register" || mode === "login"}
        <label>
          Username
          <input
            required
            autocomplete="username"
            autocapitalize="none"
            spellcheck="false"
            minlength="3"
            maxlength="24"
            pattern={"[A-Za-z][A-Za-z0-9_]{2,23}"}
            bind:value={username}
          />
          {#if mode === "register"}
            <small>Public. Start with a letter, then use letters, numbers or underscores.</small>
          {/if}
        </label>
      {:else if mode === "delete-account"}
        <p role="alert">
          This permanently deletes your account, comments, reports, synced
          notes, progress, project files and earlier study data. Enter your
          password to confirm.
        </p>
      {/if}
      <label>
        {mode === "password" ? "Current password" : "Password"}
        <input
          required
          type="password"
          autocomplete={mode === "register"
            ? "new-password"
            : "current-password"}
          minlength="12"
          maxlength="128"
          bind:value={password}
        />
        {#if mode === "register"}
          <small>At least 12 characters. There’s no email reset, so save it somewhere safe.</small>
        {/if}
      </label>
      {#if mode === "password"}
        <label>
          New password
          <input
            required
            type="password"
            minlength="12"
            maxlength="128"
            bind:value={next}
            autocomplete="new-password"
          />
          <small>At least 12 characters. There’s no email reset, so save it somewhere safe.</small>
        </label>
      {/if}
      {#if beforeLogout && (mode === "register" || mode === "login")}
        <label class="guest-copy">
          <input type="checkbox" bind:checked={copyGuest} /> Copy my guest work to this account
        </label>
      {/if}
      <div class="actions">
        <button class="action" disabled={busy}>
          {busy ? "Working…" : titles[mode]}
        </button>
        <button
          type="button"
          class="plain"
          disabled={busy}
          onclick={() =>
            show(user ? "account" : mode === "login" ? "register" : "login")}
        >
          {user
            ? "Back"
            : mode === "login"
              ? "Create account"
              : "I have an account"}
        </button>
      </div>
    </form>
  {/if}
  {#if message}<p role="status">{message}</p>{/if}
</dialog>

<style>
  .account-title .close {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    color: var(--muted);
    background: none;
  }
  .close svg {
    width: 16px;
    height: 16px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
  }
</style>
