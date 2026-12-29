// The curriculum separates names, sources and links with dots and long dashes.
// The Workshop shows the same text as ordinary sentences and lists.
const block =
  /(<br>|<\/?(?:p|li|h\d|td|th|tr|table|summary|details|ul|ol|div|blockquote|hr)\b[^>]*>)/;

function line(text: string) {
  const parts = text.replaceAll(" — ", " - ").split(" · ");
  if (parts.length === 1) return parts[0];
  let out = parts[0];
  let last = -1;
  const breaks: { at: number; end: number }[] = [];
  for (const part of parts.slice(1)) {
    const inLink = out.lastIndexOf("<a ") > out.lastIndexOf("</a>");
    const start = out.replace(/<[^>]+>/g, "").trim();
    let mark = ", ";
    if (part === "Optional" || /^Optional</.test(part)) {
      out += part.replace("Optional", " (optional)");
      continue;
    }
    if (/^\d+(?: steps)?$/.test(start)) mark = ". ";
    else if (/^(?:Final project|Optional|Exercise \d+)$/.test(start))
      mark = ": ";
    else if (/^\s*<strong>[^·]*<\/strong>$/.test(out)) mark = " - ";
    else if (!inLink && /^(?:<a |<em>|<strong>)/.test(part)) {
      breaks.push({ at: out.length, end: out.length + 2 });
      last = breaks.length - 1;
    } else if (
      !inLink &&
      out.endsWith("</a>") &&
      /^[A-Z][a-z]+ [a-z]/.test(part)
    )
      mark = ". ";
    // Several sections of the same book.
    else if (/§[\d.–, p]+$/.test(out) && /^§/.test(part)) mark = "; ";
    out += mark + part;
  }
  // The last item in a list reads "and".
  if (last >= 0) {
    const { at, end } = breaks[last];
    out = out.slice(0, at) + " and " + out.slice(end);
  }
  return out;
}

// A browser breaks lines after a hyphen, which would split "-g" in two.
const flags = (code: string) =>
  code.replace(
    /(?<=[\s>])-[^\s<]{1,35}(?=[\s<])/g,
    '<span class="flag">$&</span>',
  );

// Keep quoted attribute values intact, including values containing >.
const attributes = String.raw`(?:[^"'<>]|"[^"]*"|'[^']*')*`;
const markup = new RegExp(
  String.raw`<!--[\s\S]*?-->|` +
    String.raw`<(pre|code|kbd|samp|script|style|textarea)(?=[\s>])${attributes}>[\s\S]*?</\1\s*>|` +
    String.raw`<(\/?[a-z][\w:-]*)(\s*)(${attributes})>`,
  "gi",
);

export function tidy(html: string) {
  const fragments: string[] = [];
  const keep = (fragment: string) => `\0${fragments.push(fragment) - 1}\0`;

  // Leave tag names visible so prose around links and emphasis still reads
  // as a single line. Restore literal content and attributes after formatting.
  const prose = html.replace(markup, (tag, _literal, name, space, attrs) => {
    if (!name) return keep(/^<code>[^<]*<\/code>$/.test(tag) ? flags(tag) : tag);
    // The curriculum generates these lists with a dedicated class.
    if ((name === "ol" || name === "ul") && attrs === 'class="instances"')
      return `<${name} class="exerciseList">`;
    return `<${name}${space}${attrs ? keep(attrs) : ""}>`;
  });

  return prose
    .replace(
      /<ol>(?=\s*<li><a [^>]*>(?:(?!<\/a>).)*<\/a><\/li>)/g,
      '<ol class="exerciseList">',
    )
    .split(block)
    .map((text, i) => (i % 2 ? text : line(text)))
    .join("")
    .replace(/\0(\d+)\0/g, (_, index) => fragments[Number(index)]);
}

export const tidyTitle = (title: string) =>
  title
    .replace(/ · Optional$/, " (optional)")
    .replace(/^(Final project|Exercise \d+) · /, "$1: ")
    .replaceAll(" · ", ", ")
    .replaceAll(" — ", " - ");
