import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EVENT_COLUMNS, PRIVATE_EVENT_COLUMNS, VISITOR_EVENT_COLUMNS } from "./columns";

/** Column names of `events` in the generated schema snapshot. */
function schemaEventColumns(): string[] {
  const sql = readFileSync(join(process.cwd(), "supabase/schema.sql"), "utf8");
  const table = sql.match(/CREATE TABLE events \(([\s\S]*?)\n\);/);
  if (!table) throw new Error("events table not found in supabase/schema.sql");
  return table[1]
    .split("\n")
    .map((line) => line.trim().split(/\s+/)[0])
    .filter((name) => name && name !== "PRIMARY");
}

describe("EVENT_COLUMNS", () => {
  const listed = EVENT_COLUMNS.split(", ");

  it("never selects the embedding", () => {
    expect(listed).not.toContain("embedding");
  });

  it("lists every other column of events, and only real ones", () => {
    const real = schemaEventColumns().filter((c) => c !== "embedding");
    expect([...listed].sort()).toEqual([...real].sort());
  });
});

describe("VISITOR_EVENT_COLUMNS", () => {
  const listed = VISITOR_EVENT_COLUMNS.split(", ");

  it("leaves out every private column and nothing else", () => {
    for (const column of PRIVATE_EVENT_COLUMNS) expect(listed).not.toContain(column);
    expect(listed.length).toBe(EVENT_COLUMNS.split(", ").length - PRIVATE_EVENT_COLUMNS.length);
  });

  it("is what the public event pages select", () => {
    for (const page of [
      "src/app/events/(index)/page.tsx",
      "src/app/events/[slug]/page.tsx",
      "src/app/(hubs)/[hubSlug]/page.tsx",
      "src/lib/events/picks.ts",
    ]) {
      const code = readFileSync(join(process.cwd(), page), "utf8");
      expect(code, page).toContain("VISITOR_EVENT_COLUMNS");
      expect(code.replaceAll("VISITOR_EVENT_COLUMNS", "").replaceAll("PRIVATE_EVENT_COLUMNS", ""), page).not.toContain("EVENT_COLUMNS");
    }
  });
});
