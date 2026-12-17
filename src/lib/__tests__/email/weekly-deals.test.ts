import { describe, expect, it } from "vitest";
import { clip, buildWeeklySubject, fallbackOpener, pickDealOfTheWeek, redeemLines, dealTitle, plainDealText, buildDealsBlockHtml, buildPreheader, dealBlurb, dealSourceUrl, issueNumberFor, pickWeeklyDeals } from "@/lib/email/weekly-deals";
import type { Special } from "@/types";

function deal(overrides: Partial<Special>): Special {
  return {
    id: overrides.id ?? Math.random().toString(36).slice(2),
    venue_name: "Venue",
    venue_area: "Ubud",
    venue_address: null,
    google_maps_url: null,
    instagram_handle: null,
    website_url: "https://venue.example",
    source_url: null,
    title: "2-for-1 cocktails",
    description: null,
    price_idr: null,
    weekdays: [],
    start_time: "16:00",
    end_time: "18:00",
    expires_on: "2026-11-01",
    confirmed_at: "2026-10-03T02:00:00Z",
    ...overrides,
  };
}

describe("dealSourceUrl", () => {
  it("prefers the deal's own source, then the website, Instagram, Maps", () => {
    expect(dealSourceUrl(deal({ source_url: "https://venue.example/happy-hour" }))).toBe(
      "https://venue.example/happy-hour"
    );
    expect(dealSourceUrl(deal({}))).toBe("https://venue.example");
    expect(dealSourceUrl(deal({ website_url: null, instagram_handle: "@milkmadu" }))).toBe(
      "https://www.instagram.com/milkmadu/"
    );
    expect(dealSourceUrl(deal({ website_url: null, google_maps_url: "https://maps.app/x" }))).toBe(
      "https://maps.app/x"
    );
    expect(dealSourceUrl(deal({ website_url: null }))).toBeNull();
  });
});

describe("pickWeeklyDeals", () => {
  const tuesday = 2;

  it("drops deals with no public source", () => {
    const picked = pickWeeklyDeals([deal({ website_url: null, venue_name: "No source" })], tuesday);
    expect(picked).toHaveLength(0);
  });

  it("leaves out deals whose days we don't know", () => {
    const picked = pickWeeklyDeals([deal({ venue_name: "CP Lounge", days_stated: false })], tuesday);
    expect(picked).toHaveLength(0);
  });

  it("puts particular-day deals first, spread from the send day, then every day, happy hours last", () => {
    const picked = pickWeeklyDeals(
      [
        deal({ venue_name: "HH one", title: "Happy hour", weekdays: [] }),
        deal({ venue_name: "Every day tea", title: "Afternoon tea", weekdays: [] }),
        deal({ venue_name: "Milk & Madu", title: "2-for-1 pizza", weekdays: [0, 2] }),
        deal({ venue_name: "Kraton", title: "All you can eat", weekdays: [1, 4] }),
        deal({ venue_name: "Melali", title: "GINtastic", weekdays: [4] }),
      ],
      tuesday
    );
    expect(picked.map((d) => d.venue_name)).toEqual([
      "Milk & Madu", // Tue (today)
      "Kraton", // Thu, first of the Thu pair alphabetically
      "Melali", // Thu, second round
      "Every day tea",
      "HH one",
    ]);
  });

  it("caps plain happy hours at two", () => {
    const picked = pickWeeklyDeals(
      Array.from({ length: 5 }, (_, i) => deal({ venue_name: `Bar ${i}`, title: "Happy hour" })),
      tuesday
    );
    expect(picked).toHaveLength(2);
  });

  it("prefers a venue's distinctive deal over its happy hour", () => {
    const picked = pickWeeklyDeals(
      [
        deal({ venue_name: "Blue Door", title: "Happy hour" }),
        deal({ venue_name: "Blue Door", title: "Taco Tuesday", weekdays: [2] }),
      ],
      tuesday
    );
    expect(picked.map((d) => d.title)).toEqual(["Taco Tuesday"]);
  });

  it("keeps one deal per venue and respects the limit", () => {
    const picked = pickWeeklyDeals(
      [
        deal({ venue_name: "Milk & Madu", title: "A" }),
        deal({ venue_name: "milk & madu ", title: "B" }),
        ...Array.from({ length: 10 }, (_, i) => deal({ venue_name: `V${i}` })),
      ],
      tuesday,
      4
    );
    expect(picked).toHaveLength(4);
    expect(picked.filter((d) => d.venue_name.trim().toLowerCase() === "milk & madu")).toHaveLength(1);
  });
});

describe("dealBlurb", () => {
  it("drops a description that is only the source note", () => {
    expect(dealBlurb({ title: "Happy hour", description: "Happy hour (Finn's guide, 24 Aug 2026)." })).toBeNull();
    expect(dealBlurb({ title: "Happy hour", description: "Happy hour (Finn's guide)." })).toBeNull();
  });
  it("keeps a real one", () => {
    const d = "Buy one pizza, get one free, all evening on the terrace.";
    expect(dealBlurb({ title: "2-for-1 pizza", description: d })).toBe(d);
  });
});

describe("buildPreheader", () => {
  it("names the first two deals and counts the events", () => {
    expect(
      buildPreheader(
        [
          deal({ venue_name: "Milk & Madu", title: "2-for-1 pizza", weekdays: [0, 2] }),
          deal({ venue_name: "Kraton", title: "all-you-can-eat", weekdays: [1, 4] }),
        ],
        5
      )
    ).toBe("2-for-1 pizza at Milk & Madu on Sun and Tue; all-you-can-eat at Kraton on Mon and Thu. Plus 5 things on in Ubud this week.");
  });
});

describe("buildPreheader day wording", () => {
  it("lowercases weekdays but keeps a day name's capital", () => {
    expect(buildPreheader([deal({ title: "Brunch", venue_name: "A", weekdays: [1, 2, 3, 4, 5] })], 0)).toBe("Brunch at A on weekdays.");
    expect(buildPreheader([deal({ title: "Roast", venue_name: "B", weekdays: [0] })], 0)).toBe("Roast at B on Sun.");
    expect(buildPreheader([deal({ title: "Sunday cookout", venue_name: "C", weekdays: [0] })], 2)).toBe("Sunday cookout at C. Plus 2 things on in Ubud this week.");
  });
});

describe("dealBlurb source note", () => {
  it("strips a trailing source note from a real description", () => {
    expect(
      dealBlurb({ title: "Brunch", description: "IDR 400k a person; beer and cocktail add-ons (Honeycombers, 5 Jan 2026)." })
    ).toBe("IDR 400k a person; beer and cocktail add-ons.");
  });
});

describe("buildDealsBlockHtml", () => {
  it("says once that prices often add tax and service", () => {
    const html = buildDealsBlockHtml([deal({ price_idr: 95000 }), deal({ venue_name: "B", price_idr: 80000 })], "https://theubudian.life");
    expect(html.match(/often add tax and service/g)).toHaveLength(1);
  });
  it("leaves the note out when no price is shown", () => {
    const html = buildDealsBlockHtml([deal({ title: "2-for-1 pizza", price_idr: null, description: null })], "https://theubudian.life");
    expect(html).not.toContain("tax and service");
  });

  it("is empty with no deals", () => {
    expect(buildDealsBlockHtml([], "https://theubudian.life")).toBe("");
  });

  it("links each deal's title to its venue page", () => {
    const html = buildDealsBlockHtml([deal({ venue_name: "Café Wayan & Bakery", title: "Free dessert" })], "https://theubudian.life");
    expect(html).toContain('<a href="https://theubudian.life/deals/cafe-wayan-bakery"');
  });

  it("leaves the title unlinked when the venue name gives no page address", () => {
    const html = buildDealsBlockHtml([deal({ venue_name: "!!!", title: "Free dessert" })], "https://theubudian.life");
    expect(html).toContain("Free dessert");
    expect(html).not.toContain("/deals/");
  });

  it("shows 12-hour times, no source line, and escapes text", () => {
    const html = buildDealsBlockHtml(
      [deal({ title: "Tacos <b>2-for-1</b>", weekdays: [0, 2], price_idr: 135000 })],
      "https://theubudian.life"
    );
    expect(html).toContain("This week's deals");
    expect(html).not.toContain("checked");
    expect(html).toContain("Sun, Tue · 4 PM – 6 PM · IDR 135k");
    expect(html).not.toContain("<b>2-for-1</b>");
    expect(html).toContain("https://theubudian.life/deals");
  });
});

describe("issue rotation", () => {
  it("numbers issues from Wed 7 Oct 2026, whichever weekday the run lands", () => {
    expect(issueNumberFor("2026-10-07")).toBe(0);
    expect(issueNumberFor("2026-10-06")).toBe(0);
    expect(issueNumberFor("2026-10-14")).toBe(1);
    expect(issueNumberFor("2026-10-21")).toBe(2);
  });

  it("gives the next issue different deals when there are enough", () => {
    const pool = Array.from({ length: 12 }, (_, i) =>
      deal({ venue_name: `V${String(i).padStart(2, "0")}`, title: "Taco night", weekdays: [i % 7] })
    );
    const first = pickWeeklyDeals(pool, 3, 6, 0).map((d) => d.venue_name);
    const second = pickWeeklyDeals(pool, 3, 6, 1).map((d) => d.venue_name);
    expect(second.filter((v) => first.includes(v))).toHaveLength(0);
    expect(pickWeeklyDeals(pool, 3, 6)).toEqual(pickWeeklyDeals(pool, 3, 6, 0));
  });
});

describe("pickWeeklyDeals tie-break", () => {
  it("picks the same deal for a venue whatever the row order, preferring the bigger stated saving", () => {
    const samosa = deal({ id: "s", venue_name: "Chai", title: "Chai and samosa special only 35k++" });
    const momos = deal({ id: "m", venue_name: "Chai", title: "Steamed momos 50% off until 15 October" });
    expect(pickWeeklyDeals([samosa, momos], 3).map((d) => d.id)).toEqual(["m"]);
    expect(pickWeeklyDeals([momos, samosa], 3).map((d) => d.id)).toEqual(["m"]);
  });
});

describe("dealTitle", () => {
  it("drops a leading day label and keeps everything else", () => {
    expect(dealTitle({ title: "MONDAY | Curry Cure" })).toBe("Curry Cure");
    expect(dealTitle({ title: "Sunday cookout" })).toBe("Sunday cookout");
    expect(dealTitle({ title: "TUESDAY |" })).toBe("TUESDAY |");
  });
});

describe("plainDealText", () => {
  it("drops ++, matches the IDR style and writes hours in 12-hour style", () => {
    expect(plainDealText("Chai and samosa special only 35k++")).toBe("Chai and samosa special only 35k");
    expect(plainDealText("vegetarian curries for just Rp110K++")).toBe("vegetarian curries for just IDR 110k");
    expect(plainDealText("mention the 10:00–14:00 offer")).toBe("mention the 10 AM – 2 PM offer");
    expect(plainDealText("2-for-1 pizza")).toBe("2-for-1 pizza");
  });

  it("is applied to deal titles and blurbs", () => {
    expect(dealTitle({ title: "Chai special only 35k++" })).toBe("Chai special only 35k");
    expect(dealBlurb({ title: "Curry Cure", description: "Start the week with something comforting. Enjoy our vegetarian curries for just Rp110K++" })).toContain("IDR 110k");
  });
});

describe("weekly subject, deal of the week and openers", () => {
  const moksa = deal({ id: "m", venue_name: "Moksa", title: "Free dessert with every main", weekdays: [], source: "form" });
  const spa = deal({ id: "k", venue_name: "Kaveri Spa", title: "30% off spa treatments", weekdays: [2, 4] });
  const hh = deal({ id: "h", venue_name: "Bar", title: "Happy hour 2-for-1 cocktails" });

  it("leads the subject with the deal of the week and its venue, under 50 characters", () => {
    const subject = buildWeeklySubject([hh, spa, moksa]);
    expect(subject).toBe("Free dessert at Moksa, and 2 more deals");
    expect(subject.length).toBeLessThanOrEqual(50);
    expect(subject).not.toContain("!");
  });
  it("falls back to the old subjects with no deals or no clear offer", () => {
    expect(buildWeeklySubject([])).toBe("This week in Ubud");
    expect(buildWeeklySubject([hh])).toBe("This week in Ubud: deals and what's on");
  });
  it("drops the second offer rather than pass 50 characters", () => {
    const long = deal({ venue_name: "X", title: "Free chocolate brownie sundae with every main" });
    expect(buildWeeklySubject([long, spa, hh, moksa, moksa, moksa]).length).toBeLessThanOrEqual(50);
  });
  it("picks a free item over a percentage, and says how to claim it", () => {
    const star = pickDealOfTheWeek([hh, spa, moksa]);
    expect(star?.venue_name).toBe("Moksa");
    expect(redeemLines(star!)[0]).toBe("Show this email at Moksa.");
    expect(pickDealOfTheWeek([hh])).toBeNull();
    expect(pickDealOfTheWeek([spa, deal({ title: "50% off brunch" })])?.title).toBe("50% off brunch");
  });
  it("prefers a venue-confirmed deal for the deal of the week, even when a scraped one is stronger", () => {
    const scrapedFree = deal({ id: "s", venue_name: "Scraped", title: "Free dessert", source: "scout" });
    const confirmedPct = deal({ id: "c", venue_name: "Confirmed", title: "20% off massage", source: "form" });
    expect(pickDealOfTheWeek([scrapedFree, confirmedPct])?.venue_name).toBe("Confirmed");
    expect(pickDealOfTheWeek([scrapedFree])?.venue_name).toBe("Scraped");
  });
  it("says 'show this email' only for venue-confirmed deals; otherwise only the deal's own line, else nothing", () => {
    expect(redeemLines(deal({ venue_name: "A", source: "scout", title: "Free tea" }))).toEqual([]);
    expect(redeemLines(deal({ venue_name: "B", source: "seed", title: "Free tea", description: "Mention The Ubudian when you book." }))).toEqual([
      "Mention The Ubudian when you book.",
    ]);
    expect(redeemLines(deal({ venue_name: "C", source: "form", title: "Free tea" }))).toEqual(["Show this email at C."]);
  });
  it("adds the venue's own code line when it gave one", () => {
    const coded = deal({ venue_name: "Z", title: "Free tea", source: "form", description: "Book with code UBUD10 and get a free tea with every pot." });
    expect(redeemLines(coded).join(" ")).toContain("UBUD10");
  });
  it("builds a factual opener from the data", () => {
    expect(fallbackOpener([spa, moksa, hh], 5)).toBe("Moksa: Free dessert with every main, and 2 more deals are below.");
  });
});

describe("the opener's venue", () => {
  const bam = deal({ venue_name: "Bam Bam Padel Recovery Spa", title: "Free sauna with a booking", source: "form" });
  const small = deal({ venue_name: "Moksa Ubud", title: "20% off lunch", weekdays: [3] });
  const big = deal({ venue_name: "Moksa Ubud", title: "35% off dinner" });
  const pool = [bam, small, big];
  const opener = "Try mOKSa’s dinner this week.";

  it("leads with the strongest matching offer in the subject, preheader and box", () => {
    expect(pickDealOfTheWeek(pool, opener)).toBe(big);
    expect(pickDealOfTheWeek(pool, "Dinner at MOKSA UBUD.")).toBe(big);
    expect(pickDealOfTheWeek(pool, "Bam Bam has a sauna.")).toBe(bam);
    expect(buildWeeklySubject(pool, opener)).toBe("35% off dinner at Moksa Ubud, and 2 more deals");
    expect(buildPreheader(pool, 5, opener)).toMatch(/^35% off dinner at Moksa Ubud/);
  });

  it("reserves a slot before venue selection and rotation, keeping source and day checks", () => {
    const other = Array.from({ length: 8 }, (_, i) => deal({ venue_name: `Cafe ${i}` }));
    const all = [...pool, ...other, { ...big, title: "Free tea", website_url: null }, { ...big, title: "Free rice", days_stated: false }];
    expect(pickWeeklyDeals(all, 3, 6, 1)).not.toContain(big);
    const picked = pickWeeklyDeals(all, 3, 6, 1, opener);
    expect(picked).toHaveLength(6);
    expect(picked[0]).toBe(big);
    expect(picked).not.toContain(small);
  });

  it("keeps the original selection and order without a whole venue name or short form", () => {
    const note = "A walk from Amoksa to Ubud.";
    expect(pickDealOfTheWeek(pool, note)).toBe(bam);
    expect(pickWeeklyDeals(pool, 3, 2, 1, note)).toEqual(pickWeeklyDeals(pool, 3, 2, 1));
    expect(buildWeeklySubject(pool, note)).toBe(buildWeeklySubject(pool));
    expect(buildPreheader(pool, 2, note)).toBe(buildPreheader(pool, 2));
  });

  it("uses the named venue even when its title has no percentage or free item", () => {
    const brunch = { ...big, title: "Two-for-one brunch" };
    expect(pickDealOfTheWeek([bam, brunch], opener)).toBe(brunch);
    expect(buildWeeklySubject([bam, brunch], opener)).toContain("Two-for-one brunch at Moksa Ubud");
  });
});

describe("clip", () => {
  it("omits a run-on without a safe stopping point", () => {
    expect(clip("Free gulab jamun on bills above IDR 300k and a welcome drink for every guest", 60)).toBe("");
    expect(clip("Meet on Jl. Raya Ubud at 7.30 tomorrow morning.", 27)).toBe("");
  });
  it("keeps all complete sentences even when they fill less than half the space", () => {
    expect(clip("Come in. Hungry? " + "word ".repeat(25), 60)).toBe("Come in. Hungry?");
  });
  it("ends the last fitting clause with a full stop and skips price separators", () => {
    expect(clip("Tea is included, lunch costs IDR 150,000; " + "word ".repeat(25), 48)).toBe("Tea is included, lunch costs IDR 150,000.");
    expect(clip("Lunch costs IDR 150,000 for two people.", 21)).toBe("");
  });
  it("drops a fragment already cut off in the listing", () => {
    expect(clip("Bring a mat. No need to…", 40)).toBe("Bring a mat.");
    expect(clip("No need to...", 40)).toBe("");
  });
  it("prefers a full sentence when one fits", () => {
    expect(clip("Three thalis daily. Free dessert with every thali and more besides for the table.", 36)).toBe("Three thalis daily.");
  });
  it("leaves short text alone", () => {
    expect(clip("Short.", 40)).toBe("Short.");
  });
});
