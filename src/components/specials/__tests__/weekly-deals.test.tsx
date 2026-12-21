import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WeeklyDeals } from "@/components/specials/weekly-deals";

function deal(venue_name: string, title = "Lunch special", expires_on = "2026-12-31", status = "live") {
  return { id: venue_name + title, venue_name, title, price_idr: null, expires_on, status };
}

let rows: ReturnType<typeof deal>[];

// Exercise the real getLiveSpecials filters against local rows, including the Bali date it passes.
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select() {
        let data = rows;
        return {
          eq(column: "status", value: string) {
            data = data.filter((row) => row[column] === value);
            return this;
          },
          gte(column: "expires_on", value: string) {
            data = data.filter((row) => row[column] >= value);
            return this;
          },
          order: () => ({ data, error: null }),
        };
      },
    }),
  }),
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-14T16:00:00Z")); // 15 Dec, midnight in Bali
  rows = [];
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("WeeklyDeals", () => {
  it("keeps live deals through their last Bali day and links the stored title to the venue", async () => {
    rows = [
      deal("Yesterday", "Expired", "2026-12-14"),
      deal("Café Sari", "TUESDAY | 2 for 1", "2026-12-15"),
      deal("Future"),
      deal("Unlisted", "Draft", "2026-12-31", "pending"),
    ];
    render(await WeeklyDeals({ pageSlug: "ubud-tonight" }));

    expect(screen.getByRole("heading", { name: "Deals in Ubud this week" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See all deals" })).toHaveAttribute("href", "/deals");
    expect(screen.getByRole("link", { name: "List your deal, free." })).toHaveAttribute("href", "/tonight/add?from=ubud-tonight");
    const cards = within(screen.getByRole("list"));
    expect(cards.getAllByRole("link")).toHaveLength(2);
    expect(cards.getByRole("link", { name: "Café Sari TUESDAY | 2 for 1" })).toHaveAttribute("href", "/deals/cafe-sari");
    expect(cards.getByRole("link", { name: /Future/ })).toHaveAttribute("href", "/deals/future");
  });

  it("puts the schedule venue's lead deal first and limits the list to three distinct venues", async () => {
    rows = [
      deal("A"), deal("B"), deal("C"), deal("D"),
      deal("Café Sari"), deal("Café Sari", "50% off lunch"),
    ];
    render(await WeeklyDeals({ pageSlug: "sari-schedule", venueNames: ["Sari", "Cafe Sari"] }));

    const links = within(screen.getByRole("list")).getAllByRole("link");
    expect(links).toHaveLength(3);
    expect(links[0]).toHaveAttribute("href", "/deals/cafe-sari");
    expect(links[0]).toHaveTextContent("50% off lunch");
    expect(new Set(links.map((link) => link.getAttribute("href"))).size).toBe(3);
  });

  it("fills all three slots even if the venue has no live deal", async () => {
    rows = [deal("A"), deal("B"), deal("C"), deal("D"), deal("Host", "Ended", "2026-12-14")];
    render(await WeeklyDeals({ pageSlug: "host-schedule", venueNames: ["Host"] }));
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByText("Host")).not.toBeInTheDocument();
  });

  it("returns no markup when nothing is live", async () => {
    rows = [deal("Past", "Ended", "2026-12-14"), deal("Hidden", "Draft", "2026-12-31", "pending")];
    expect(await WeeklyDeals({ pageSlug: "ubud-events-this-week" })).toBeNull();
  });
});
