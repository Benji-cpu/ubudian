import Link from "next/link";
import { nowInBali } from "@/lib/events/bali-time";
import { withPlainTitle } from "@/lib/events/plain-title";
import { addDays, alsoOnThatDay, listingWeek, longDate, pageDay } from "@/lib/events/timetable";
import { formatEventTime } from "@/lib/utils";
import type { Event } from "@/types";

/**
 * "Also on in Ubud …" on a single event's page: a few other things on the same day, for a reader who
 * came from a search or an AI assistant and is still choosing. Renders nothing when the day is empty.
 */
export function AlsoOnThatDay({ event, listings, now = new Date() }: { event: Event; listings: Event[]; now?: Date }) {
  const others = alsoOnThatDay(listings, event, now).map(withPlainTitle);
  if (others.length === 0) return null;

  const today = nowInBali(now).dateStr;
  const day = pageDay(event, now);
  const when = day === today ? "today" : day === addDays(today, 1) ? "tomorrow" : `on ${longDate(day)}`;
  const more =
    day === today
      ? { href: "/ubud-tonight", label: "Everything still on today" }
      : listingWeek(now).days.includes(day)
        ? { href: "/ubud-events-this-week", label: "Everything on this week" }
        : { href: "/events", label: "The full calendar" };

  return (
    <section>
      <h2 className="font-serif text-2xl font-semibold text-brand-deep-green">Also on in Ubud {when}</h2>
      <ul className="mt-3 divide-y divide-border">
        {others.map((e) => (
          <li key={e.id}>
            <Link href={`/events/${e.slug}`} className="group flex gap-4 py-3">
              <span className="w-[4.5rem] shrink-0 text-sm font-semibold leading-6 text-brand-deep-green">
                {e.start_time ? formatEventTime(e.start_time) : "See page"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words font-medium text-foreground underline-offset-4 group-hover:underline">{e.title}</span>
                {e.venue_name ? <span className="block break-words text-sm text-muted-foreground">{e.venue_name}</span> : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link href={more.href} className="mt-2 inline-block py-1 text-sm font-medium text-brand-deep-green underline underline-offset-4">
        {more.label}
      </Link>
    </section>
  );
}
