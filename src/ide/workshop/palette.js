// How the command palette labels, groups and draws its rows.
export const kinds = {
  Command: "Commands",
  Exercise: "Exercises",
  Project: "Projects",
  Topic: "Concepts",
  Career: "Careers",
  File: "Files",
  Note: "Notes",
  Man: "Man pages",
};

const icons = {
  run: "play",
  check: "check",
  stop: "stop",
  kill: "stop",
  find: "search",
  formatSource: "snippet",
  copy: "copy",
  copyOutput: "copy",
  clear: "trash",
  download: "download",
  addFile: "new",
  addFolder: "folder",
  explorer: "files",
  toggle: "files",
  theme: "sun",
  openSettings: "settings",
  info: "help",
  language: "code",
  standard: "code",
};
const groupIcons = {
  "Build and run": "hammer",
  Editing: "pen",
  Files: "file",
  "Library reference": "book",
  "Panels and focus": "panel",
  "Code assistance": "code",
  Navigation: "arrow",
  Problems: "help",
};
export const commandIcon = (id, group) =>
  icons[id] ?? groupIcons[group] ?? "terminal";

// Rows stay in order, under a heading for each kind.
export function sections(rows) {
  const groups = new Map();
  for (const row of rows) {
    const name = kinds[row.kind];
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(row);
  }
  return Array.from(groups, ([name, rows]) => ({ name, rows, limit: 6 }));
}

// A group past its limit ends in a row that shows the rest.
export const shorten = (groups, expanded) =>
  groups.map(({ name, rows, limit = Infinity }) => {
    if (rows.length <= limit || expanded.includes(name)) return { name, rows };
    const more = { more: name, title: `Show ${rows.length - limit} more` };
    return { name, rows: [...rows.slice(0, limit), more] };
  });

// "⇧⌘↩" and "Ctrl+Shift+Enter" both become one cap for each key.
export const keyCaps = (text) =>
  text.match(/[⌃⌥⇧⌘]|Page \w+|[^⌃⌥⇧⌘+\s]+|\+$/g) ?? [];
