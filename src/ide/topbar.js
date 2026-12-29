// Check, the language and Run sit in the site header, beside the name of the
// exercise. Without room for both they join the file tabs above the code.
const room = 560;

export function attachBuildBar() {
  const header = document.querySelector("#lab .labbar"),
    site = document.getElementById("siteHead"),
    slot = document.getElementById("barSlot"),
    toolbar = document.querySelector("#source .toolbar"),
    bar = document.getElementById("buildBar"),
    stacked = matchMedia("(max-width: 820px)");
  function place() {
    const fits =
      !stacked.matches && header.clientWidth - site.offsetWidth >= room;
    const home = fits ? slot : toolbar;
    if (bar.parentElement === home) return;
    const focused = document.activeElement;
    home.append(bar);
    if (bar.contains(focused)) focused.focus({ preventScroll: true });
  }
  const observer = new ResizeObserver(place);
  observer.observe(header);
  observer.observe(site);
  place();
}
