import { describe, expect, it } from "vitest";
import { venueDescription } from "./venue-description";

const row = (id: string, title: string, start_date: string, start_time: string | null, rule?: string) => ({
  id,
  title,
  start_date,
  start_time,
  end_time: null,
  end_date: null,
  venue_name: "Paradiso Ubud",
  is_recurring: !!rule,
  recurrence_rule: rule ?? null,
});

describe("venueDescription", () => {
  const today = "2027-01-01"; // a Friday

  it("lists the next events in date order, with dates and short titles", () => {
    const text = venueDescription(
      "Paradiso Ubud",
      [
        row("a", "Human Play", "2027-01-07", "19:00:00"),
        row("b", "5Rhythms with Sophie", "2026-05-08", "11:00:00", '{"frequency":"weekly","day_of_week":5}'),
      ],
      today
    );
    expect(text).toBe("Next at Paradiso Ubud: 5Rhythms, Fri 1 Jan 11 AM; Human Play, Thu 7 Jan 7 PM.");
  });

  it("leaves out events with no time, past events, ended series and monthly moon nights", () => {
    expect(
      venueDescription(
        "Paradiso Ubud",
        [
          row("a", "Human Play", "2027-01-07", "19:00:00"),
          row("b", "No time", "2027-01-08", null),
          row("c", "Past", "2026-12-20", "19:00:00"),
          row("d", "Ended", "2026-05-08", "11:00:00", '{"frequency":"weekly","day_of_week":5,"until":"2026-12-30"}'),
          row("e", "Full Moon", "2026-12-05", "18:00:00", '{"frequency":"monthly"}'),
        ],
        today
      )
    ).toBeNull();
  });

  it("writes double-colon titles cleanly", () => {
    expect(
      venueDescription(
        "Paradiso Ubud",
        [
          row("a", "Dissolve :: Play | Intuitive Contact Improv Journey", "2027-01-02", "11:30:00"),
          row("b", "Dance Temple :: A Deep & Delicious Dance Journey", "2027-01-04", "18:00:00"),
        ],
        today
      )
    ).toBe("Next at Paradiso Ubud: Dissolve Play, Sat 2 Jan 11:30 AM; Dance Temple, Mon 4 Jan 6 PM.");
  });

  it("names one gathering once and stays within Google's length", () => {
    const weekly = '{"frequency":"weekly","day_of_week":2}';
    const many = Array.from({ length: 9 }, (_, i) => row(`m${i}`, `Gathering number ${i}`, `2027-01-0${i + 1}`, "10:00:00"));
    const text = venueDescription(
      "Paradiso Ubud",
      [row("x", "Dissolve Eros w/ Tara", "2026-09-01", "18:00:00", weekly), row("y", "Dissolve :: Eros", "2026-05-12", "18:00:00", weekly)],
      today
    );
    expect(text).toBeNull();
    expect(venueDescription("Paradiso Ubud", many, today)!.length).toBeLessThanOrEqual(155);
  });
});
