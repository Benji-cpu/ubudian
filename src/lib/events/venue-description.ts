import { addDays, format, parseISO } from "date-fns";
import { expandRecurrence, parseRecurrenceRule } from "@/lib/recurrence";
import { sameGathering, type SlotFields } from "@/lib/events/listing-checks";
import { formatEventTime } from "@/lib/utils";

const MAX_LENGTH = 155;
const MAX_TITLE = 42;
const WINDOW_DAYS = 14;

/** "5Rhythms with Sophie" → "5Rhythms"; "Dissolve :: Play | Journey" → "Dissolve Play". */
function shortTitle(title: string): string {
  const [head] = title.split(/\s+[—–|]\s*|\s+-\s+|(?<=[^\s:]):\s+|\s+w\/\s*|\s+with\s+/i);
  const joined = head.replace(/\s*::\s*/g, " ").trim();
  return joined.length <= MAX_TITLE ? joined : head.split("::")[0].trim();
}

/** First date the event happens from `today` on, inside the window; null if none. */
function nextDate(event: SlotFields, today: string): string | null {
  const rule = parseRecurrenceRule(event.recurrence_rule ?? null);
  const start = parseISO(today);
  const end = addDays(start, WINDOW_DAYS);
  if (!event.is_recurring || !rule) {
    return event.start_date >= today && event.start_date < format(end, "yyyy-MM-dd") ? event.start_date : null;
  }
  // Monthly rows here are moon nights: the calendar-month step gives the wrong day.
  if (rule.frequency === "monthly") return null;
  const [first] = expandRecurrence(
    { start_date: event.start_date, recurrence_rule: event.recurrence_rule ?? null },
    start,
    end
  );
  return first ? format(first, "yyyy-MM-dd") : null;
}

/**
 * The line Google shows under a venue page's title: the next real events with
 * their dates, e.g. "Next at Paradiso Ubud: 5Rhythms, Fri 8 Jan 11 AM; …".
 * Every item carries its date, so an old copy in Google is still true.
 * Null when fewer than two events fit; the caller keeps its fixed text.
 */
export function venueDescription(venue: string, events: SlotFields[], today: string): string | null {
  const upcoming = events
    .flatMap((event) => {
      const date = event.start_time ? nextDate(event, today) : null;
      return date ? [{ event, date, title: shortTitle(event.title) }] : [];
    })
    .filter((u) => u.title.length > 2 && u.title.length <= MAX_TITLE)
    .sort((a, b) => `${a.date}${a.event.start_time}`.localeCompare(`${b.date}${b.event.start_time}`));

  const picked: typeof upcoming = [];
  let text = "";
  for (const u of upcoming) {
    if (picked.some((p) => p.title === u.title || sameGathering(p.event, u.event))) continue;
    const item = `${u.title}, ${format(parseISO(u.date), "EEE d MMM")} ${formatEventTime(u.event.start_time)}`;
    const next = text ? `${text}; ${item}` : `Next at ${venue}: ${item}`;
    if (next.length + 1 > MAX_LENGTH) continue;
    text = next;
    picked.push(u);
  }
  return picked.length >= 2 ? `${text}.` : null;
}
