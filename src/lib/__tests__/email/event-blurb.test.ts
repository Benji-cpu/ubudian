import { describe, expect, it } from "vitest";
import { eventBlurb, eventEmailTitle } from "@/lib/email/weekly-digest-email";

describe("eventBlurb", () => {
  it("prefers the short description", () => {
    expect(eventBlurb({ title: "Class", short_description: "A technical contact improvisation class. All levels.", description: "Long text." })).toBe(
      "A technical contact improvisation class."
    );
  });
  it("skips a pasted date-and-time form", () => {
    const form = "Date : Saturday, December 26th\n\nTime : 14:00pm - 16:30pm\n\nCost : 280K";
    expect(eventBlurb({ title: "Circle", short_description: null, description: form })).toBe("");
  });
  it("falls back to the first sentence of the description", () => {
    expect(eventBlurb({ title: "Class", short_description: null, description: "Weekly breathwork at Moksa. Bring water." })).toBe(
      "Weekly breathwork at Moksa."
    );
  });
  it("uses a complete clause or falls back to the longer description", () => {
    const long = "word ".repeat(40);
    expect(eventBlurb({ title: "Class", short_description: "Bring water, " + long, description: "" })).toBe("Bring water.");
    expect(eventBlurb({ title: "Class", short_description: long, description: "Meet on the terrace." })).toBe("Meet on the terrace.");
  });
  it("omits a long run-on or empty description", () => {
    expect(eventBlurb({ title: "Class", short_description: null, description: "x".repeat(300) })).toBe("");
    expect(eventBlurb({ title: "Class", short_description: null, description: "" })).toBe("");
  });
});

describe("eventBlurb repeats", () => {
  it("is empty when the text only restates the title", () => {
    expect(eventBlurb({ title: "Cacao Ceremony & Medicine Song", short_description: "Cacao Ceremony & Medicine Song.", description: "" })).toBe("");
  });
  it("uses the description when the short one restates the title", () => {
    expect(
      eventBlurb({ title: "Lyre Sound Circle", short_description: "Lyre Sound Circle.", description: "An intuitive music session on the lyre. Bring a mat." })
    ).toBe("An intuitive music session on the lyre.");
  });
});

describe("eventEmailTitle", () => {
  it("writes w/ as with and drops the stray full stop before it", () => {
    expect(eventEmailTitle("Cacao Ceremony & Medicine Song. w/ Siti Naturaleza")).toBe("Cacao Ceremony & Medicine Song with Siti Naturaleza");
    expect(eventEmailTitle("Contact Class w/ Sima")).toBe("Contact Class with Sima");
    expect(eventEmailTitle("5Rhythms with Sophie")).toBe("5Rhythms with Sophie");
  });
});
