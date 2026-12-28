const input = document.querySelector("#address");
const button = document.querySelector("#connect");
const result = document.querySelector("#result");
const entry = document.querySelector("#entry");
const visit = document.querySelector("#visit");
const messages = {
  checking: "Checking the three files on this Mac…",
  saving: "Checks passed. Saving the private address to Cloudflare…",
  verifying: "Saved. Comparing the public files with the originals…",
  live: "Connected. All three public files match Robert’s build.",
  pending:
    "Cloudflare saved the address, but the live files could not be verified. Try the public link again in a few minutes.",
  invalid:
    "Use the final HTTPS address without credentials, query parameters or a fragment.",
  unavailable:
    "Couldn’t verify the standalone IDE. Check that the server is online and serves the page and both compiler files without exposing its hostname.",
  failed:
    "Cloudflare couldn’t confirm the update. Check the Wrangler login and try again.",
  offline: "Setup is unavailable. Run npm run compiler:connect to reopen it.",
};
function display(stage) {
  result.textContent = messages[stage];
  result.classList.toggle(
    "error",
    ["invalid", "unavailable", "failed", "offline", "pending"].includes(stage),
  );
  if (stage === "live" || stage === "pending") {
    entry.hidden = true;
    visit.hidden = false;
  }
}
button.onclick = async () => {
  if (!input.value.trim()) return input.focus();
  const body = JSON.stringify({ url: input.value });
  input.value = "";
  button.disabled = input.disabled = true;
  display("checking");
  try {
    const r = await fetch("/connect", {
      method: "POST",
      credentials: "omit",
      headers: {
        "Content-Type": "application/json",
        "X-Setup": document.querySelector('meta[name="setup"]').content,
      },
      body,
    });
    if (!r.ok) throw Error();
    const stream = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      const lines = (buffer + value).split("\n");
      buffer = lines.pop();
      for (const line of lines) display(JSON.parse(line).stage);
    }
  } catch {
    display("offline");
  } finally {
    button.disabled = input.disabled = false;
  }
};
input.onkeydown = (e) => {
  if (e.key === "Enter") button.click();
};
window.addEventListener("pagehide", () => {
  input.value = "";
});
