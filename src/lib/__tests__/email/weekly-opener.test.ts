import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cleanOpener, readWeeklyOpener } from "@/lib/email/weekly-opener";

describe("readWeeklyOpener", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "opener-"));
  writeFileSync(path.join(dir, "opener-2026-12-02.txt"), "  Moksa now gives a free dessert.\n\nSee you there.  \n");
  writeFileSync(path.join(dir, "opener-2026-12-09.txt"), "   \n");
  it("reads the file for the send date, paragraphs kept", () => {
    expect(readWeeklyOpener("2026-12-02", dir)).toBe("Moksa now gives a free dessert.\n\nSee you there.");
  });
  it("accepts the day before, and null when there is none or it is empty", () => {
    expect(readWeeklyOpener("2026-12-03", dir)).toBe("Moksa now gives a free dessert.\n\nSee you there.");
    expect(readWeeklyOpener("2026-12-09", dir)).toBeNull();
    expect(readWeeklyOpener("2026-12-16", dir)).toBeNull();
  });
  it("caps a long opener", () => {
    expect(cleanOpener("Moksa is open. " + "a ".repeat(500))).toBe("Moksa is open.");
    expect(cleanOpener("Bring a friend, " + "a ".repeat(500))).toBe("Bring a friend.");
    expect(cleanOpener("a ".repeat(500))).toBe("");
  });
});
