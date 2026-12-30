import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ADMIN_DIR = join(process.cwd(), "src/app/admin");
const pages = readdirSync(ADMIN_DIR, { recursive: true })
  .map(String)
  .filter((f) => f.endsWith("page.tsx"));

describe("admin pages", () => {
  it("finds the pages", () => {
    expect(pages.length).toBeGreaterThan(40);
  });

  it.each(pages)("%s checks for an admin before anything else", (page) => {
    const source = readFileSync(join(ADMIN_DIR, page), "utf8");
    const body = source.slice(source.indexOf("export default"));
    const firstAwait = body.match(/await [^;]+;/)?.[0] ?? "";
    expect(firstAwait).toMatch(/^await (requireAdmin\(\);|isAdmin\(\))/);
  });
});
