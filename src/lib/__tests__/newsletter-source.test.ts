import { expect, it } from "vitest";
import { sourceFromVisit } from "@/lib/newsletter-source";

it.each([
  ["?src=reel", "https://l.instagram.com/", "reel"],
  ["", "https://l.instagram.com/?u=x", "instagram"],
  ["", "https://www.instagram.com/theubudianlife/", "instagram"],
  ["?utm_source=ig&utm_medium=social", "", "instagram"],
  ["?src=NOPE", "", null],
  ["", "https://notinstagram.com/", null],
  ["", "https://www.google.com/", null],
  ["", "", null],
])("reads the visit source from %s and %s", (search, referrer, expected) => {
  expect(sourceFromVisit(search, referrer)).toBe(expected);
});
