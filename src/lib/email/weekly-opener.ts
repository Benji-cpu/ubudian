import { readFileSync } from "node:fs";
import path from "node:path";

/** Longest opener we will print: a short note, not an essay. */
export const OPENER_MAX = 600;

function previousDay(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

/** Tidy a hand-written opener: trimmed, blank-line paragraphs kept, capped. Empty string when there is nothing. */
export function cleanOpener(raw: string): string {
  const text = raw
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n\n");
  return text.length <= OPENER_MAX ? text : `${text.slice(0, OPENER_MAX - 1).trimEnd()}…`;
}

/**
 * Komang's hand-written opener for the issue sent on Bali date `dateStr` (the Wednesday):
 * `digests/opener-<YYYY-MM-DD>.txt`, committed to the repo (Tuesday's date works too, as the
 * workflow fires Tuesday evening UTC). Null when none is written: the email then builds a factual
 * line from the deals. `dir` is for tests.
 */
export function readWeeklyOpener(dateStr: string, dir = path.join(process.cwd(), "digests")): string | null {
  for (const day of [dateStr, previousDay(dateStr)]) {
    try {
      const text = cleanOpener(readFileSync(path.join(dir, `opener-${day}.txt`), "utf8"));
      if (text) return text;
    } catch {
      // No file for that day.
    }
  }
  return null;
}
