import Link from "next/link";
import { formatEventDateLine } from "@/lib/events/format";
import { formatEventTime } from "@/lib/utils";
import { addDays, type WeekPick } from "@/lib/events/picks";
import { nowInBali } from "@/lib/events/bali-time";

/** "Today" and "Tomorrow" for a one-day event, else the usual date line. */
function dayLabel(event: WeekPick["event"], now: Date): string {
  const today = nowInBali(now).dateStr;
  const oneDay = event.is_recurring || !event.end_date || event.end_date === event.start_date;
  if (oneDay && event.start_date === today) return "Today";
  if (oneDay && event.start_date === addDays(today, 1)) return "Tomorrow";
  return formatEventDateLine(event, now);
}

/** "This week's picks" at the top of /events, soonest first. Renders nothing without picks. */
export function WeekPicks({ picks, now = new Date() }: { picks: WeekPick[]; now?: Date }) {
  if (picks.length === 0) return null;
  const when = ({ event }: WeekPick) => `${event.start_date} ${event.start_time ?? "99"}`;
  const bySoonest = [...picks].sort((a, b) => when(a).localeCompare(when(b)));
  return (
    <section aria-labelledby="week-picks" className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
      <h2 id="week-picks" className="font-serif text-xl font-semibold text-brand-deep-green sm:text-2xl">
        This week&apos;s picks
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Our pick of what&apos;s on, chosen every Wednesday.
      </p>
      <ol className="mt-4 grid gap-3 sm:grid-cols-2">
        {bySoonest.map(({ event, why }) => {
          const time = formatEventTime(event.start_time, event.end_time);
          return (
            <li key={event.id}>
              <Link
                href={`/events/${event.slug}`}
                className="block h-full rounded-xl border border-brand-deep-green/10 bg-card p-4 transition-colors hover:border-brand-gold/40"
              >
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {dayLabel(event, now)}
                  {time ? ` · ${time}` : ""}
                </p>
                <p className="mt-1 font-serif text-lg font-semibold leading-snug text-foreground">{event.title}</p>
                {event.venue_name && <p className="mt-0.5 text-sm text-muted-foreground">{event.venue_name}</p>}
                <p className="mt-2 text-sm text-foreground/80">{why}</p>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
