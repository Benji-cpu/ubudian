import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Event } from "@/types";

const getWeekPicks = vi.fn();
vi.mock("@/lib/events/picks", async (original) => ({
  ...(await original<typeof import("@/lib/events/picks")>()),
  getWeekPicks: (...a: unknown[]) => getWeekPicks(...a),
}));
vi.mock("@/lib/events/listing-checks", () => ({ visibleListings: (e: Event[]) => e }));
const getLiveSpecials = vi.fn();
vi.mock("@/lib/specials/queries", () => ({ getLiveSpecials: () => getLiveSpecials() }));

import { buildWelcomeWeek } from "@/lib/email/welcome-email";

const ev = (id: string, start_date: string, extra: Partial<Event> = {}) =>
  ({ id, slug: id, title: `Event ${id}`, start_date, end_date: null, start_time: "19:00:00", end_time: "21:00:00", venue_name: `Venue ${id}`, short_description: null, description: "", is_recurring: false, ...extra }) as Event;

const db = (data: Event[] | null, error: unknown = null) =>
  ({ from: () => ({ select: () => ({ eq: () => ({ or: async () => ({ data, error }) }) }) }) }) as unknown as SupabaseClient;

// Thursday 15 October 2026, 22:00 in Bali.
const opts = { siteUrl: "https://theubudian.life", unsubUrl: "https://x/u", now: new Date("2026-10-15T22:00:00+08:00") };

describe("welcome email", () => {
  beforeEach(() => {
    getWeekPicks.mockReset().mockResolvedValue([]);
    getLiveSpecials.mockReset().mockResolvedValue([]);
  });

  it("lists picks still to come, topped up to eight from the next seven days", async () => {
    const pick = ev("pick", "2026-10-17");
    const over = ev("over", "2026-10-15");
    getWeekPicks.mockResolvedValue([over, pick].map((event, rank) => ({ event, why: "Worth the evening.", rank })));
    const others = Array.from({ length: 10 }, (_, i) => ev(`o${i}`, `2026-10-${16 + (i % 6)}`));
    const mail = await buildWelcomeWeek(db([pick, over, ...others, ev("later", "2026-10-22")]), opts);
    expect(mail!.html).toContain("/events/pick\"");
    expect(mail!.html).not.toContain("/events/over\"");
    expect(mail!.html).not.toContain("/events/later\"");
    expect(mail!.html.match(/theubudian\.life\/events\//g)).toHaveLength(8);
    expect(mail!.html).toContain("The next seven days");
    expect(mail!.html).toContain("https://x/u");
  });

  it("reads deals only when asked", async () => {
    await buildWelcomeWeek(db([ev("a", "2026-10-16")]), opts);
    expect(getLiveSpecials).not.toHaveBeenCalled();
    await buildWelcomeWeek(db([ev("a", "2026-10-16")]), { ...opts, withDeals: true });
    expect(getLiveSpecials).toHaveBeenCalled();
  });

  it("is null when nothing is on or the read fails", async () => {
    expect(await buildWelcomeWeek(db([]), opts)).toBeNull();
    expect(await buildWelcomeWeek(db(null, { message: "down" }), opts)).toBeNull();
  });
});
