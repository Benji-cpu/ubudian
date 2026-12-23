import { describe, expect, it } from "vitest";
import { pickLineWithoutTimes, buildWeeklyDigestEmailHtml } from "@/lib/email/weekly-digest-email";
import type { Event } from "@/types";

const ev = (id: string, extra: Partial<Event> = {}) =>
  ({ id, slug: id, title: `Event ${id}`, start_date: "2026-10-14", start_time: "18:00", end_time: null, venue_name: "Moksa", short_description: null, description: "", ...extra }) as Event;

const base = { archetype: null, siteUrl: "https://theubudian.life", unsubUrl: "https://x/u", weekLabel: "Week of 14 October" };

describe("weekly email with the events desk's picks", () => {
  it("keeps today's layout when there are no picks", () => {
    const html = buildWeeklyDigestEmailHtml({ ...base, events: [ev("a"), ev("b")] });
    expect(html).not.toContain("This week's picks");
    expect(html).not.toContain("Also on this week");
    expect(html).toContain("Event a");
  });

  it("shows picks with their why, then a short 'Also on' without repeats", () => {
    const events = [ev("a"), ev("b"), ev("c"), ev("d"), ev("e"), ev("f")];
    const html = buildWeeklyDigestEmailHtml({ ...base, events, picks: [{ event: events[0], why: "A rare teacher in town for one week." }] });
    expect(html).toContain("This week's picks");
    expect(html).toContain("A rare teacher in town for one week.");
    expect(html).toContain("Also on this week");
    expect(html.match(/Event a</g)).toHaveLength(1);
    expect((html.match(/href="https:\/\/theubudian.life\/events\//g) ?? []).length).toBe(4); // 1 pick + 3 also-on
  });

  it("escapes the why", () => {
    const e = ev("a");
    const html = buildWeeklyDigestEmailHtml({ ...base, events: [e], picks: [{ event: e, why: "<b>bold</b>" }] });
    expect(html).not.toContain("<b>bold</b>");
  });
});

describe("pickLineWithoutTimes", () => {
  it("drops sentences that state a time and keeps the rest", () => {
    expect(
      pickLineWithoutTimes("Live music around a cacao ceremony at The Yoga Barn. Saturday 7.30pm, Rp 300-350K."),
    ).toBe("Live music around a cacao ceremony at The Yoga Barn.");
    expect(pickLineWithoutTimes("A free talk on calming the nervous system. Sunday 5pm.")).toBe(
      "A free talk on calming the nervous system.",
    );
  });
  it("leaves a line with no time alone", () => {
    expect(pickLineWithoutTimes("A women's writing circle: writing and sharing in a small group.")).toBe(
      "A women's writing circle: writing and sharing in a small group.",
    );
  });
  it("falls back to the event blurb when every sentence had a time", () => {
    const html = buildWeeklyDigestEmailHtml({
      ...base,
      events: [],
      picks: [{ event: ev("a", { short_description: "Barefoot dance at the studio." }), why: "Friday 6pm, Rp 185K." }],
    });
    expect(html).not.toContain("6pm");
  });
});

describe("weekly email layout", () => {
  const moksa = {
    id: "m", venue_name: "Moksa", venue_area: "Sayan", venue_address: null, google_maps_url: null, instagram_handle: null,
    website_url: "https://moksa.example", source_url: null, title: "Free dessert with every main", description: null, price_idr: null,
    weekdays: [], start_time: null, end_time: null, expires_on: "2026-12-30", confirmed_at: "2026-11-20T02:00:00Z", source: "form",
  } as Parameters<typeof buildWeeklyDigestEmailHtml>[0]["deals"] extends (infer T)[] | undefined ? T : never;
  const html = buildWeeklyDigestEmailHtml({ ...base, events: [ev("a")], deals: [moksa, { ...moksa, id: "2", venue_name: "Other", title: "20% off massage" }], opener: "Moksa has a new dessert.\n\nTry it." });
  it("puts the deal of the week first, then the forward ask, buttons and reply line", () => {
    const order = ["Moksa has a new dessert.", "Deal of the week", "Show this email at Moksa.", "Going together? Send this deal on", "More deals this week", "See all deals", "See all events", "Reply and tell me which deal you used", "Komang, The Ubudian"];
    const at = order.map((t) => html.indexOf(t));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((x, y) => x - y)).toEqual(at);
    expect(html).not.toContain("Ben");
  });
  it("links to the deal form once in the footer, even in events-only issues", () => {
    for (const issue of [html, buildWeeklyDigestEmailHtml({ ...base, events: [ev("a")] })]) {
      expect(issue.match(/List your deal, free\./g)).toHaveLength(1);
      expect(issue).toContain('Run a venue in Ubud? <a href="https://theubudian.life/tonight/add?from=weekly-email"');
      expect(issue.indexOf("Run a venue")).toBeGreaterThan(issue.indexOf("Komang, The Ubudian"));
      expect(issue.indexOf("Run a venue")).toBeLessThan(issue.indexOf("Unsubscribe"));
    }
  });
  it("keeps punctuation inside each link and shares the featured deal", () => {
    expect(html).toMatch(/Going together\? Send this deal on <a [^>]+>WhatsApp\.<\/a>\s*<\/p>/);
    expect(html).toMatch(/A friend can <a [^>]+\/newsletter\?src=email"[^>]*>sign up here\.<\/a>\s*<\/p>/);
    const share = html.match(/https:\/\/wa\.me\/\?text=([^"]+)/);
    expect(decodeURIComponent(share![1])).toBe("Free dessert with every main at Moksa https://theubudian.life/deals/moksa");
  });
  it("follows the opener even with another venue first and clips both deal blurbs cleanly", () => {
    const tail = "another word ".repeat(20);
    const deals = [
      { ...moksa, id: "b", venue_name: "Bam Bam", title: "Free sauna", description: "Book a court first. " + tail },
      { ...moksa, venue_name: "Moksa Ubud", description: "The kitchen chooses the dessert, " + tail },
    ];
    const issue = buildWeeklyDigestEmailHtml({ ...base, events: [], deals, opener: "Moksa's team wrote to us." });
    expect(issue).toMatch(/<div [^>]+>Free dessert with every main at Moksa Ubud/);
    expect(issue.split("Deal of the week")[1].split("More deals this week")[0]).toContain("Show this email at Moksa Ubud.");
    expect(issue).toContain("The kitchen chooses the dessert.</p>");
    expect(issue).toContain("Book a court first.</p>");
    expect(issue).not.toMatch(/another word|…|\.{3}/);
  });
  it("keeps imported ellipses out of titles, claims and event picks", () => {
    const issue = buildWeeklyDigestEmailHtml({
      ...base, events: [], deals: [{ ...moksa, title: "Free dessert…", description: "Mention The Ubudian to get..." }],
      picks: [{ event: ev("a", { title: "Gamelan..." }), why: "Hear the youth ensemble. Bring a…" }],
    });
    expect(issue).toContain("Hear the youth ensemble.</p>");
    expect(issue).not.toMatch(/…|\.{3}|Mention The Ubudian to get/);
  });
  it("has no photo markup without photos, and a thumbnail with one", () => {
    expect(html).not.toContain("<img");
    const withPhoto = buildWeeklyDigestEmailHtml({ ...base, events: [], deals: [{ ...moksa, image_url: "https://img.example/a.jpg" }, { ...moksa, id: "2", venue_name: "Other", title: "20% off massage", image_url: "https://img.example/b.jpg" }] });
    expect(withPhoto.match(/<img/g)).toHaveLength(2);
    expect(buildWeeklyDigestEmailHtml({ ...base, events: [], deals: [{ ...moksa, image_url: "javascript:alert(1)" }] })).not.toContain("<img");
  });
  it("falls back to a factual opener when none is written", () => {
    const f = buildWeeklyDigestEmailHtml({ ...base, events: [], deals: [moksa] });
    expect(f).toContain("Moksa: Free dessert with every main.");
    expect(f).not.toContain("This week&#39;s deals, then what&#39;s on in Ubud");
  });
});
