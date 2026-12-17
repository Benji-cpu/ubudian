/** Titles can arrive with an ellipsis already in them. Keep the words on both sides. */
export function cleanLabel(text: string): string {
  return text.replace(/\s*(?:…|\.{3,})\s*/g, " ").trim();
}

/** Keep complete sentences, or close the last clause when even the first sentence won't fit. */
export function clip(text: string, max: number, firstOnly = false): string {
  // A listing may itself have been cut off. Don't print its unfinished last sentence.
  const [source] = text.split(/…|\.{3,}/, 1);
  const fits = source.length === text.length && source.length <= max;
  if (fits && !firstOnly) return source;

  let end = 0;
  for (const match of source.matchAll(/[.!?]["”’)]?(?=\s|$)/g)) {
    const next = match.index + match[0].length;
    if (next > max) break;
    if (/(?:^|\s)(?:jl|jln|no|rp|approx|incl|e\.g|i\.e|dr|mr|mrs|ms)\.$/i.test(source.slice(0, next))) continue;
    end = next;
    if (firstOnly) break;
  }
  if (end) return source.slice(0, end);
  if (fits) return source;

  let last = "";
  for (const match of source.matchAll(/[,;:](?=\s)|\s[–—-](?=\s)/g)) {
    if (match.index >= max) break;
    last = source.slice(0, match.index).trimEnd();
  }
  return last ? last + "." : "";
}
