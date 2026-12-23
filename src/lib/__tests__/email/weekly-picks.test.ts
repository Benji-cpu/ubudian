import { describe, expect, it } from "vitest";
import { pickLineWithoutTimes, buildWeeklyDigestEmailHtml, buildWeeklyEventsSubject, eventsNamedIn, shortEventTitle } from "@/lib/email/weekly-digest-email";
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

describe("events lead the issue", () => {
  const picks = [
    { event: ev("moon", { title: "ABUELA LUNA - Full Moon Ecstatic Cacao Ceremony", start_date: "2026-12-26" }), why: "Dance." },
    { event: ev("fest", { title: "Community Christmas Fest in Ubud | Ecstatic Dance, Fire Ceremony & Vegan Feast", start_date: "2026-12-25" }), why: "Feast." },
    { event: ev("kirtan", { title: "Christmas Kirtan Celebration", start_date: "2026-12-24" }), why: "Singing." },
  ];
  it("names the desk's first pick in the subject, or the one the opener names", () => {
    expect(buildWeeklyEventsSubject(picks)).toBe("Full Moon Ecstatic Cacao Ceremony, and 2 more picks");
    expect(buildWeeklyEventsSubject(picks, eventsNamedIn("I'd go to the Christmas Kirtan Celebration.", picks.map((p) => p.event)))).toBe("Christmas Kirtan Celebration, and 2 more picks");
    expect(buildWeeklyEventsSubject(picks.slice(2))).toBe("Christmas Kirtan Celebration in Ubud this week");
    expect(buildWeeklyEventsSubject([])).toBe("What's on in Ubud this week");
    const long = [{ event: ev("x", { title: "A".repeat(80) }), why: "" }];
    expect(buildWeeklyEventsSubject(long)).toBe("What's on in Ubud this week");
  });
  it("orders one day's events by start time", () => {
    const html = buildWeeklyDigestEmailHtml({ ...base, events: [ev("late", { start_time: "19:30" }), ev("early", { start_time: "16:00" })] });
    expect(html.indexOf("/events/early")).toBeLessThan(html.indexOf("/events/late"));
  });
  it("links and lists the events the note names, even when the desk didn't pick them", () => {
    const kirtan = ev("maha", { title: "New Year Maha Kirtan: A Night of Devotional Ecstasy", start_date: "2027-01-01" });
    const dance = ev("cosmo", { title: "The First Dance of the Year with Cosmo", start_date: "2027-01-02" });
    const opener = "On Friday, the New Year Maha Kirtan has a fire. Or The First Dance of the Year with Cosmo <3.";
    const named = eventsNamedIn(opener, [dance, ev("other"), kirtan]);
    expect(named.map((e) => e.id)).toEqual(["maha", "cosmo"]);
    expect(buildWeeklyEventsSubject(picks, named)).toBe("New Year Maha Kirtan, and 3 more picks");
    expect(buildWeeklyEventsSubject(picks, [dance])).toBe("The First Dance of the Year with Cosmo, and 3 more");
    const html = buildWeeklyDigestEmailHtml({ ...base, events: [ev("a"), ev("b"), ev("c")], picks, opener, named });
    expect(html).toMatch(/On Friday, the <a href="[^"]+\/events\/maha"[^>]*>New Year Maha Kirtan<\/a> has a fire/);
    expect(html).toContain("Cosmo</a> &lt;3.");
    expect(html.match(/\/events\/maha"/g)).toHaveLength(2);
    expect(html.match(/\/events\/cosmo"/g)).toHaveLength(2);
  });
  it("shortens titles to their most telling part and calms capitals", () => {
    expect(shortEventTitle("I Baluan: A Shadow Puppet Performance by Gerhana", 40)).toBe("A Shadow Puppet Performance by Gerhana");
    expect(shortEventTitle("CREMOSO NIGHT", 40)).toBe("Cremoso Night");
  });
  it("lists picks by date and previews two the subject doesn't name", () => {
    const html = buildWeeklyDigestEmailHtml({ ...base, events: [], picks });
    const at = ["/events/kirtan", "/events/fest", "/events/moon"].map((t) => html.indexOf(t));
    expect([...at].sort((x, y) => x - y)).toEqual(at);
    expect(html).toContain("Also on: Christmas Kirtan Celebration; Ecstatic Dance, Fire Ceremony &amp; Vegan Feast.");
    expect(html).toContain("Here are 3 things on in Ubud this week, listed by day.");
  });
});

describe("weekly email layout", () => {
  const moksa = {
    id: "m", venue_name: "Moksa", venue_area: "Sayan", venue_address: null, google_maps_url: null, instagram_handle: null,
    website_url: "https://moksa.example", source_url: null, title: "Free dessert with every main", description: null, price_idr: null,
    weekdays: [], start_time: null, end_time: null, expires_on: "2026-12-30", confirmed_at: "2026-11-20T02:00:00Z", source: "form",
  } as Parameters<typeof buildWeeklyDigestEmailHtml>[0]["deals"] extends (infer T)[] | undefined ? T : never;
  const html = buildWeeklyDigestEmailHtml({ ...base, events: [ev("a")], deals: [moksa, { ...moksa, id: "2", venue_name: "Other", title: "20% off massage" }], opener: "Moksa has a new dessert.\n\nTry it." });
  it("puts the events first, then the forward ask, the deals, buttons and reply line", () => {
    const order = ["Moksa has a new dessert.", "What's on", "Event a<", "Know someone in Ubud this week?", "Deal of the week", "Show this email at Moksa.", "More deals this week", "See all events", "See all deals", "Reply and tell me what you went to", "Komang, The Ubudian"];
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
    const dealsOnly = buildWeeklyDigestEmailHtml({ ...base, events: [], deals: [moksa], opener: "Moksa has a new dessert." });
    expect(dealsOnly).toMatch(/Going together\? Send this deal on <a [^>]+>WhatsApp\.<\/a>\s*<\/p>/);
    expect(html).toMatch(/A friend can <a [^>]+\/newsletter\?src=email"[^>]*>sign up here\.<\/a>\s*<\/p>/);
    const share = dealsOnly.match(/https:\/\/wa\.me\/\?text=([^"]+)/);
    expect(decodeURIComponent(share![1])).toBe("Free dessert with every main at Moksa https://theubudian.life/deals/moksa");
    const week = html.match(/https:\/\/wa\.me\/\?text=([^"]+)/);
    expect(decodeURIComponent(week![1])).toBe("What's on in Ubud this week: https://theubudian.life/ubud-events-this-week?src=email");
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
