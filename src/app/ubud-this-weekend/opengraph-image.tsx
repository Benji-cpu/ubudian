import { baliWeekend, weekendSpan } from "@/lib/events/timetable";
import { renderTimetableOg, timetableOgSize } from "@/lib/og/timetable-card";

export const alt = "Ubud this weekend, on The Ubudian";
export const size = timetableOgSize;
export const contentType = "image/png";
// The share card shows the weekend's dates; an hour-old copy is fine.
export const revalidate = 3600;

export default async function UbudThisWeekendOgImage() {
  const { friday, sunday } = baliWeekend();
  return renderTimetableOg({
    eyebrow: "This weekend",
    headline: "Ubud this weekend",
    dates: weekendSpan(friday, sunday),
    line: "Events day by day, and the deals on at Ubud venues",
    footer: "theubudian.life/ubud-this-weekend",
  });
}
