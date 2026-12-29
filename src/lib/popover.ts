const edge = 6;
const clamp = (at: number, size: number, room: number) =>
  Math.max(edge, Math.min(at, room - size - edge));

// Opens a menu under its button, or above it when there is no room below.
export function placeMenu(
  trigger: HTMLElement,
  menu: HTMLElement,
  align: "start" | "end" = "end",
) {
  const box = trigger.getBoundingClientRect();
  const left = align === "end" ? box.right - menu.offsetWidth : box.left;
  const below = box.bottom + edge;
  const fits = below + menu.offsetHeight < innerHeight;
  menu.style.left = clamp(left, menu.offsetWidth, innerWidth) + "px";
  menu.style.top =
    (fits ? below : Math.max(edge, box.top - menu.offsetHeight - edge)) + "px";
}

// Opens a submenu beside its row, with their first rows in line. A screen too
// narrow for both gets it under the row.
export function placeSubmenu(row: HTMLElement, menu: HTMLElement) {
  const box = row.getBoundingClientRect();
  const right = box.right + edge,
    left = box.left - menu.offsetWidth - edge;
  const fitsRight = right + menu.offsetWidth + edge < innerWidth;
  const beside = fitsRight || left >= edge;
  const inset = parseFloat(getComputedStyle(menu).paddingTop);
  const x = fitsRight ? right : beside ? left : box.left + 16;
  const y = beside ? box.top - inset : box.bottom + edge;
  menu.style.left = clamp(x, menu.offsetWidth, innerWidth) + "px";
  menu.style.top = clamp(y, menu.offsetHeight, innerHeight) + "px";
}

type Point = { x: number; y: number };

// The safe triangle runs from where the pointer left a row to the near side of
// the row's submenu. A pointer inside it is on its way there, so the rows it
// crosses should not react.
export function inSafeTriangle(from: Point, at: Point, submenu: DOMRect) {
  const right = submenu.left + submenu.width / 2 > from.x;
  const x = right ? submenu.left : submenu.right;
  // Start a little further back, which forgives a steep first move.
  const start = { x: from.x + (right ? -8 : 8), y: from.y };
  const top = { x, y: submenu.top - 8 },
    bottom = { x, y: submenu.bottom + 8 };
  const side = (a: Point, b: Point) =>
    (at.x - b.x) * (a.y - b.y) - (a.x - b.x) * (at.y - b.y);
  const sides = [side(start, top), side(top, bottom), side(bottom, start)];
  return sides.every((s) => s >= 0) || sides.every((s) => s <= 0);
}
