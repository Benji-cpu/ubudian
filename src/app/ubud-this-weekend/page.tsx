import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { WeeklyDeals } from "@/components/specials/weekly-deals";
import { OutboundListBeacon } from "@/components/events/outbound-list-beacon";
import { SpecialCard } from "@/components/specials/special-card";
import { TimetableJsonLd, TimetableLinks, TimetableNotes, TimetableRow, TimetableSubscribe } from "@/components/events/timetable";
import { baliWeekend, eventCount, shortDate, thisWeekendByDay, TIMETABLE_SCOPE, updatedLine, weekendSpan, weekendTitle } from "@/lib/events/timetable";
import { getLastIngestAt, getPublicListings } from "@/lib/events/timetable-queries";
import { daysUnknown, runsOn } from "@/lib/specials";
import { getLiveSpecials } from "@/lib/specials/queries";
import { SITE_URL } from "@/lib/constants";

// Read off the Bali clock like /ubud-events-this-week: rebuilt at most every 5 minutes.
// Nothing here reads cookies or headers, so the page stays cacheable.
export const revalidate = 300;

const DESCRIPTION =
  "Dance, ceremony, sound and movement events in Ubud this weekend, Friday to Sunday, day by day, plus the deals on at Ubud venues. Times, venues, prices and tickets, updated every day.";

export async function generateMetadata(): Promise<Metadata> {
  const { friday, sunday } = baliWeekend();
  const title = weekendTitle(friday, sunday);
  const url = `${SITE_URL}/ubud-this-weekend`;
  return {
    title,
    description: DESCRIPTION,
    alternates: { canonical: url },
    openGraph: { title, description: DESCRIPTION, url, type: "website", siteName: "The Ubudian" },
    twitter: { card: "summary_large_image", title, description: DESCRIPTION },
  };
}

/**
 * /ubud-this-weekend: Friday, Saturday and Sunday (Bali time) day by day, then the live
 * deals that run on at least one of those days.
 */
export default async function UbudThisWeekendPage() {
  const now = new Date();
  const { friday, sunday } = baliWeekend(now);
  const [listings, lastIngest, specials] = await Promise.all([getPublicListings(), getLastIngestAt(), getLiveSpecials()]);
  const days = thisWeekendByDay(listings, now);
  const rows = days.flatMap((d) => d.events);
  // Deals with a known day on Fri, Sat or Sun (every-day deals included). Deals that give no
  // days are left out: we can't say they run this weekend.
  const deals = specials.filter((s) => !daysUnknown(s) && [5, 6, 0].some((dow) => runsOn(s, dow)));

  return (
    <div>
      <TimetableJsonLd events={rows} />
      <OutboundListBeacon />

      {/* Literal hex: the brand-deep-green token turns light sage in dark mode, under light text. */}
      <section className="bg-[#2C4A3E] py-12 sm:py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          {lastIngest ? <p className="text-sm text-[#FAF5EC]/75">{updatedLine(lastIngest, now)}</p> : null}
          <h1 className="mt-2 font-serif text-4xl font-medium tracking-tight text-[#FAF5EC] sm:text-5xl">Ubud this weekend</h1>
          <p className="mt-3 font-serif text-xl italic text-brand-gold">{weekendSpan(friday, sunday)}</p>
          <p className="mt-4 max-w-xl text-sm text-[#FAF5EC]/75">{TIMETABLE_SCOPE}</p>
          <p className="mt-3 max-w-xl text-[#FAF5EC]/80">
            {rows.length > 0 ? `${eventCount(rows.length)} this weekend, day by day.` : "Nothing else is listed for this weekend."}
            {deals.length > 0 ? ` ${deals.length === 1 ? "1 deal" : `${deals.length} deals`} at Ubud venues below.` : ""}
          </p>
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
            {deals.length > 0 ? (
              <a
                href="#deals"
                className="rounded-full border border-[#FAF5EC]/30 px-3 py-1.5 text-sm text-[#FAF5EC] transition-colors hover:border-brand-gold hover:text-brand-gold"
              >
                Deals
              </a>
            ) : null}
          </nav>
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
              {i === 0 && <WeeklyDeals pageSlug="ubud-this-weekend" liveDeals={specials} />}
            </Fragment>
          ))}

          {deals.length > 0 ? (
            <section id="deals" className="scroll-mt-20">
              <h2 className="border-b border-brand-gold/30 pb-2 font-serif text-2xl text-brand-deep-green dark:text-brand-gold">
                Deals this weekend
              </h2>
              <p className="mt-3 text-sm text-muted-foreground">
                Live deals at Ubud venues that run on at least one day of the weekend. Each card says which days and hours.
              </p>
              <div className="mt-4 space-y-4">
                {deals.map((s) => (
                  <SpecialCard key={s.id} special={s} showDays />
                ))}
              </div>
              <p className="mt-4 text-sm">
                <Link href="/deals" className="font-medium text-brand-deep-green underline underline-offset-4 dark:text-brand-gold">
                  All Ubud deals
                </Link>
              </p>
            </section>
          ) : null}
        </div>

        <div className="mt-10">
          <TimetableSubscribe source="ubud_this_weekend" />
        </div>

        <div className="mt-6">
          <TimetableNotes events={rows} />
        </div>

        <div className="mt-10">
          <TimetableLinks current="weekend" />
        </div>
      </div>
    </div>
  );
}
