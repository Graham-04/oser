const $ = (id) => document.getElementById(id);

export function attachDivider({ small, store }) {
  const dock = $("dock"),
    desk = $("editorDesk");
  bindPane({
    bar: $("lessonSplit"),
    pane: $("reader"),
    area: dock,
    sized: [$("reader"), $("siteHead")],
    name: "reader",
    store,
    stacked: () => small.matches,
    bounds: (stacked) =>
      stacked
        ? [166, Math.max(166, dock.clientHeight - 393)]
        : [310, dock.clientWidth - 495],
  });
  bindPane({
    bar: $("sideSplit"),
    pane: $("sidePane"),
    area: desk,
    sized: [$("sidePane")],
    // Keep the existing saved size across Notes, Memory and Snapshots.
    name: "notes",
    store,
    reverse: true,
    stacked: () => getComputedStyle(desk).flexDirection === "column",
    bounds: (stacked) =>
      stacked
        ? [
            190,
            Math.max(
              190,
              desk.clientHeight -
                ($("workspace").classList.contains("panelsHidden") ? 201 : 428),
            ),
          ]
        : [248, desk.clientWidth - 403],
  });
  // Keep the three pane headers aligned as the editor toolbar changes height.
  new ResizeObserver(([entry]) => {
    const height = entry.borderBoxSize[0].blockSize;
    if (height) dock.style.setProperty("--pane-header-height", height + "px");
  }).observe($("source").querySelector(".toolbar"), { box: "border-box" });
}

// The roadmap grows toward the end of the row. The right pane grows toward the start.
// Keep independent sizes for each pane and each orientation.
function bindPane({
  bar,
  pane,
  area,
  sized,
  name,
  store,
  stacked,
  bounds,
  reverse = false,
}) {
  let horizontal;
  const direction = reverse ? -1 : 1;
  const dimension = () => (horizontal ? "height" : "width");
  const key = () => name + "-" + dimension();
  const size = () => pane.getBoundingClientRect()[dimension()];
  function announce() {
    if (!bar.getClientRects().length) return;
    const [min, max] = bounds(horizontal);
    const actual = Math.round(size());
    bar.setAttribute("aria-valuemin", min);
    bar.setAttribute("aria-valuemax", max);
    bar.setAttribute("aria-valuenow", actual);
    bar.setAttribute(
      "aria-valuetext",
      actual + " pixels " + (horizontal ? "high" : "wide"),
    );
  }
  function set(value) {
    // The boot script sets the saved size on the page until this takes over.
    if (name === "reader")
      document.documentElement.style.removeProperty("--saved-" + dimension());
    for (const { style } of sized)
      if (value) style.setProperty("--pane-size", value + "px");
      else style.removeProperty("--pane-size");
  }
  function orient() {
    const next = stacked();
    if (next !== horizontal) {
      horizontal = next;
      bar.setAttribute(
        "aria-orientation",
        horizontal ? "horizontal" : "vertical",
      );
      bar.classList.toggle("vertical", !horizontal);
      set(store.get(key(), null));
    }
    announce();
  }
  function resize(value, [min, max] = bounds(horizontal)) {
    set(Math.min(max, Math.max(min, Math.round(value))));
  }
  orient();
  new ResizeObserver(orient).observe(area);
  new ResizeObserver(announce).observe(pane);
  bar.onpointerdown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    bar.setPointerCapture(e.pointerId);
    bar.classList.add("dragging");
    const axis = horizontal ? "clientY" : "clientX";
    // Measured once, so moving never waits for layout.
    const initial = size(),
      range = bounds(horizontal);
    bar.onpointermove = (event) => {
      if (e.pointerId === event.pointerId)
        resize(initial + direction * (event[axis] - e[axis]), range);
    };
  };
  bar.onlostpointercapture = () => {
    bar.onpointermove = null;
    bar.classList.remove("dragging");
    store.set(key(), Math.round(size()));
  };
  bar.ondblclick = () => {
    set(null);
    store.set(key(), null);
  };
  bar.onkeydown = (e) => {
    const arrows = horizontal
      ? ["ArrowUp", "ArrowDown"]
      : ["ArrowLeft", "ArrowRight"];
    if (e.key === "Enter") {
      e.preventDefault();
      bar.ondblclick();
    } else if (arrows.includes(e.key) || e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const [min, max] = bounds(horizontal);
      resize(
        e.key === "Home"
          ? min
          : e.key === "End"
            ? max
            : size() + direction * (arrows[0] === e.key ? -24 : 24),
      );
      store.set(key(), Math.round(size()));
    }
  };
}
