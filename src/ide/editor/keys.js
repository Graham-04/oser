// Shortcuts are stored and matched as "Ctrl+Shift+K". Macs show their own symbols.
export const mac =
  typeof navigator !== "undefined" &&
  /Mac|iP(?:hone|ad|od)/.test(navigator.platform);

const symbols = {
  Shift: "⇧",
  Alt: "⌥",
  Enter: "↩",
  Tab: "⇥",
  Up: "↑",
  Down: "↓",
  Left: "←",
  Right: "→",
  Backspace: "⌫",
  Delete: "⌦",
  PageUp: "Page Up",
  PageDown: "Page Down",
};
// macOS keeps ⌘ with these for itself, so they are pressed with the Control key.
const control = new Set(
  "Space Q H Left Right Home End Backspace Delete".split(" "),
);

export function keyText(key, { apple = mac, vim = false } = {}) {
  if (!apple) return key;
  // A trailing plus is the key itself.
  const parts = key.split(/\+(?=.)/);
  const name = parts.pop();
  if (parts.some((p) => !["Ctrl", "Alt", "Shift"].includes(p))) return key;
  const mods = parts
    .map((p) =>
      p !== "Ctrl"
        ? symbols[p]
        : vim || (parts.length === 1 && control.has(name))
          ? "⌃"
          : "⌘",
    )
    .sort((a, b) => "⌃⌥⇧⌘".indexOf(a) - "⌃⌥⇧⌘".indexOf(b))
    .join("");
  const text = symbols[name] ?? name;
  const gap = mods && text.length > 1 && !/^F\d/.test(text) ? " " : "";
  return mods + gap + text;
}
