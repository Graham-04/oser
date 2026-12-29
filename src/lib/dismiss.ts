// Clicking outside a modal closes it, the way Escape does. The dialog gets the
// same cancel event first, so one that is still saving can stay open.
let pressed: EventTarget | null = null;

function outside(event: MouseEvent) {
  const dialog = event.target;
  if (!(dialog instanceof HTMLDialogElement) || !dialog.matches(":modal"))
    return null;
  const box = dialog.getBoundingClientRect();
  const inside =
    event.clientX >= box.left &&
    event.clientX <= box.right &&
    event.clientY >= box.top &&
    event.clientY <= box.bottom;
  return inside ? null : dialog;
}

// A press that starts inside, such as selecting text, may end outside.
addEventListener("pointerdown", (event) => (pressed = outside(event)), true);
addEventListener(
  "click",
  (event) => {
    const dialog = outside(event);
    if (!dialog || dialog !== pressed) return;
    event.stopPropagation();
    if (dialog.dispatchEvent(new Event("cancel", { cancelable: true })))
      dialog.close();
  },
  true,
);
