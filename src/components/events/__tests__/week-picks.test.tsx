import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { WeekPicks } from "@/components/events/week-picks";
import type { Event } from "@/types";

const pick = (id: string, start_date: string, start_time: string | null, extra: Partial<Event> = {}) => ({
  event: { id, slug: id, title: id, start_date, start_time, end_time: null, end_date: null, is_recurring: false, venue_name: null, ...extra } as unknown as Event,
  why: `why ${id}`,
  rank: 1,
});

describe("WeekPicks", () => {
  afterEach(cleanup);

  // 09:30 on Thu 24 Dec in Bali, still Wed 23 in UTC-3.
  const now = new Date("2026-12-24T01:30:00Z");

  it("lists the soonest first and names today and tomorrow in Bali time", () => {
    render(
      <WeekPicks
        now={now}
        picks={[pick("sat", "2026-12-26", "18:00:00"), pick("xmas", "2026-12-25", "17:00:00"), pick("late", "2026-12-24", "20:00:00"), pick("early", "2026-12-24", "18:00:00")]}
      />
    );
    const items = screen.getAllByRole("listitem").map((li) => li.textContent ?? "");
    expect(items.map((t) => ["early", "late", "xmas", "sat"].find((id) => t.includes(`why ${id}`)))).toEqual(["early", "late", "xmas", "sat"]);
    expect(items[0]).toContain("Today");
    expect(items[2]).toContain("Tomorrow");
    expect(items[3]).toContain("Dec 26");
  });

  it("keeps the span for an event that runs over several days", () => {
    render(<WeekPicks now={now} picks={[pick("retreat", "2026-12-24", null, { end_date: "2026-12-27" })]} />);
    expect(screen.getByRole("listitem").textContent).toContain("Starts today");
  });
});
