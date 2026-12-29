// Favor whole names and adjacent letters, then allow omitted letters.
function score(text, word) {
  const exact = text.indexOf(word);
  if (exact !== -1)
    return (text === word ? 0 : exact === 0 ? 1 : 4) + exact / 100;
  let last = -1,
    first;
  for (const c of word) {
    last = text.indexOf(c, last + 1);
    if (last < 0) return Infinity;
    first ??= last;
  }
  return 16 + last - first - word.length + first / 100;
}

// Scattered letters are a last resort, for when no name or word matches.
export function search(rows, query) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = [];
  for (const row of rows) {
    const title = row.title.toLowerCase();
    const context = (
      row.kind +
      " " +
      row.detail +
      " " +
      (row.keywords || "")
    ).toLowerCase();
    let rank = 0,
      loose = false;
    for (const word of words) {
      const best = Math.min(
        row.slug === word ? 0 : score(title, word),
        context.includes(word) ? 9 : Infinity,
      );
      rank += best;
      loose ||= best >= 16;
    }
    if (isFinite(rank)) matches.push({ rank, loose, row });
  }
  const close = matches.filter((m) => !m.loose);
  return (close.length ? close : matches)
    .sort((a, b) => a.rank - b.rank)
    .map((m) => m.row);
}
