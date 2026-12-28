// Read preferences before the editor starts. Keep distinct playground ports
// separate, even though cookies on the same host normally share ports.
export function preferences() {
  const prefix =
    "playground_" + (location.port || location.protocol.slice(0, -1)) + "=";
  const path = "/";
  const read = () =>
    document.cookie
      .split(/;\s*/)
      .find((s) => s.startsWith(prefix))
      ?.slice(prefix.length);
  const version = 2;
  const cookie = read();
  let saved;
  try {
    const data = JSON.parse(decodeURIComponent(cookie || "null"));
    // OSER's previous preferences already stored explicit shortcut overrides.
    // Let CORE validate those overrides against the new preset on startup.
    if (data && (data.version === version || data.version === undefined))
      saved = data;
  } catch {}
  const prefs = {
    language: ["zig", "c", "cpp", "rs"].includes(saved?.language)
      ? saved.language
      : "c",
    mode: saved?.mode === "vim" ? "vim" : "standard",
    theme: saved?.theme === "light" ? "light" : "dark",
    inlays: saved?.inlays,
    shortcuts: saved?.shortcuts ?? {},
    outputScroll: ["top", "return"].includes(saved?.outputScroll)
      ? saved.outputScroll
      : undefined,
    save() {
      try {
        const { language, mode, theme, shortcuts, inlays, outputScroll } = this;
        const value = encodeURIComponent(
          JSON.stringify({
            version,
            language,
            mode,
            theme,
            shortcuts,
            inlays,
            outputScroll,
          }),
        );
        document.cookie =
          prefix +
          value +
          "; Path=" +
          path +
          "; Max-Age=34560000; SameSite=Strict" +
          (location.protocol === "https:" ? "; Secure" : "");
        this.blocked = read() !== value;
      } catch {
        this.blocked = true;
      }
    },
  };
  if (cookie !== undefined) prefs.save();
  return prefs;
}
