import { mount, unmount } from "svelte";
import Account from "../components/Account.svelte";
import Comments from "../components/Comments.svelte";
import { api, type User } from "./api";
import "./dismiss";

const target = document.getElementById("account")!;
const discussion = document.getElementById("comments");

async function start() {
  let { user } = await api<{ user: User | null }>("me");
  const channel =
    typeof BroadcastChannel !== "undefined"
      ? new BroadcastChannel("ser:account")
      : null;
  const account = mount(Account, {
    target,
    props: {
      user,
      changed,
      quickLogout: document.body.classList.contains("docs"),
    },
  });
  let comments: ReturnType<typeof Comments> | undefined;

  // Reload permissions and discard the previous user's draft on account changes.
  function showComments(viewer: User | null) {
    const id = discussion?.dataset.thread;
    if (comments) void unmount(comments);
    comments = undefined;
    if (!discussion || !id) return;
    comments = mount(Comments, {
      target: discussion,
      props: { id, user: viewer, signIn: account.open },
    });
  }
  function changed(viewer: User | null) {
    user = viewer;
    showComments(viewer);
    channel?.postMessage("changed");
  }
  // Going back shows the page as it was. Reload only for a different account.
  async function returned() {
    try {
      const { user: viewer } = await api<{ user: User | null }>("me");
      if (viewer?.id !== user?.id) location.reload();
    } catch {
      // Offline. The page is still readable.
    }
  }
  showComments(user);
  if (channel) channel.onmessage = () => location.reload();
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) void returned();
  });
}

// A static preview has no API. Keep the entire reading experience available.
export const settled = start().catch(() => {
  if (discussion) discussion.textContent = "Comments are unavailable.";
});
