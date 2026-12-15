import { Fragment } from "react";
import type { Metadata } from "next";
import { WeeklyDeals } from "@/components/specials/weekly-deals";
import { OutboundListBeacon } from "@/components/events/outbound-list-beacon";
import { TimetableJsonLd, TimetableLinks, TimetableNotes, TimetableRow, TimetableSubscribe } from "@/components/events/timetable";
import { listingWeek, dateSpan, eventCount, shortDate, thisWeekByDay, TIMETABLE_SCOPE, updatedLine, weekTitle } from "@/lib/events/timetable";
import { getLastIngestAt, getPublicListings } from "@/lib/events/timetable-queries";
import { SITE_URL } from "@/lib/constants";

// Today's part of the week is read off the Bali clock (the /ubud-tonight rule,
// 30-minute grace). Rebuilt at most every 5 minutes (19 Nov 2026: per-request
// renders got the Vercel team paused).
export const revalidate = 300;

const DESCRIPTION =
  "Dance, ceremony, sound and movement events in Ubud this week, Monday to Sunday, day by day. Times, venues, prices and tickets, updated every day.";

export async function generateMetadata(): Promise<Metadata> {
  const { from, to } = listingWeek();
  const title = weekTitle(from, to);
  const url = `${SITE_URL}/ubud-events-this-week`;
  return {
    title,
    description: DESCRIPTION,
    alternates: { canonical: url },
    openGraph: { title, description: DESCRIPTION, url, type: "website", siteName: "The Ubudian" },
    twitter: { card: "summary_large_image", title, description: DESCRIPTION },
  };
}

/**
 * /ubud-events-this-week: the Bali week, Monday to Sunday, grouped by day
 * from today. Today follows /ubud-tonight; days already over drop off.
 */
export default async function UbudThisWeekPage() {
  const now = new Date();
  const { from, to, rolled } = listingWeek(now);
  const [listings, lastIngest] = await Promise.all([getPublicListings(), getLastIngestAt()]);
  const days = thisWeekByDay(listings, now);
  const rows = days.flatMap((d) => d.events);

  return (
    <div>
      <TimetableJsonLd events={rows} />
      <OutboundListBeacon />

      {/* Literal hex: the brand-deep-green token turns light sage in dark mode, under light text. */}
      <section className="bg-[#2C4A3E] py-12 sm:py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          {lastIngest ? <p className="text-sm text-[#FAF5EC]/75">{updatedLine(lastIngest, now)}</p> : null}
          <h1 className="mt-2 font-serif text-4xl font-medium tracking-tight text-[#FAF5EC] sm:text-5xl">Ubud events this week</h1>
          <p className="mt-3 font-serif text-xl italic text-brand-gold">{rolled ? `Today and the week ahead, ${dateSpan(from, to)}` : `Monday to Sunday, ${dateSpan(from, to)}`}</p>
          <p className="mt-4 max-w-xl text-sm text-[#FAF5EC]/75">{TIMETABLE_SCOPE}</p>
          <p className="mt-3 max-w-xl text-[#FAF5EC]/80">
            {rows.length > 0 ? `${eventCount(rows.length)} from today to ${rolled ? "next " : ""}Sunday, day by day.` : "Nothing else is listed for this week."}
          </p>
          {days.length > 1 ? (
            <nav aria-label="Jump to a day" className="mt-6 flex flex-wrap gap-2">
              {days.map((d) => (
                <a
                  key={d.date}
                  href={`#day-${d.date}`}
                  className="rounded-full border border-[#FAF5EC]/30 px-3 py-1.5 text-sm text-[#FAF5EC] transition-colors hover:border-brand-gold hover:text-brand-gold"
                >
                  {shortDate(d.date).replace(/ \w+$/, "")}
                </a>
              ))}
            </nav>
          ) : null}
        </div>
      </section>

      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="space-y-10">
          {days.map((d, i) => (
            <Fragment key={d.date}>
              <section id={`day-${d.date}`} className="scroll-mt-20">
                <h2 className="border-b border-brand-gold/30 pb-2 font-serif text-2xl text-brand-deep-green dark:text-brand-gold">
                  {d.label}
                </h2>
                {d.events.length > 0 ? (
                  <ul className="divide-y divide-border">
                    {d.events.map((e) => (
                      <TimetableRow key={`${e.id}-${e.start_date}`} event={e} />
                    ))}
                  </ul>
                ) : (
                  <p className="py-4 text-muted-foreground">Nothing listed yet. New events are added every night.</p>
                )}
              </section>
              {i === 0 && <WeeklyDeals pageSlug="ubud-events-this-week" />}
            </Fragment>
          ))}
        </div>

        <div className="mt-10">
          <TimetableSubscribe source="ubud_this_week" />
        </div>

        <div className="mt-6">
          <TimetableNotes events={rows} />
        </div>

        <div className="mt-10">
          <TimetableLinks current="week" />
        </div>
      </div>
    </div>
  );
}
