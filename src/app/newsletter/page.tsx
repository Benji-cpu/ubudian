import type { Metadata } from "next";
import Link from "next/link";
import { NewsletterSignup } from "@/components/layout/newsletter-signup";
import { nowInBali } from "@/lib/events/bali-time";
import { formatHours, formatWeekdays } from "@/lib/specials";
import { getLiveSpecials } from "@/lib/specials/queries";
import { shortDate, thisWeekendByDay } from "@/lib/events/timetable";
import { getPublicListings } from "@/lib/events/timetable-queries";
import { formatEventTime } from "@/lib/utils";
import { DEALS_PATH, pickWeeklyDeals } from "@/lib/email/weekly-deals";
import { SITE_URL } from "@/lib/constants";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "The Ubudian weekly — what's on in Ubud, and the best deals",
  description:
    "One email every Wednesday morning: the gatherings in Ubud worth clearing an evening for, and the week's best deals. Free.",
  alternates: { canonical: `${SITE_URL}/newsletter` },
};

/**
 * The newsletter's own sign-up page — the link and QR target for flyers and
 * chats. It previews real deals from this week's issue so the promise is
 * concrete, and tags sign-ups `newsletter_page`.
 */
export default async function NewsletterPage() {
  const [specials, listings] = await Promise.all([getLiveSpecials(), getPublicListings()]);
  const preview = pickWeeklyDeals(specials, nowInBali().dayOfWeek, 3);
  // The Reel sends people here for the weekend, so show it: the one-offs, or one event a day if there are few.
  const days = thisWeekendByDay(listings);
  const oneOffs = days.flatMap(({ events }) => events.filter((e) => !e.is_recurring && e.start_time)).slice(0, 6);
  const weekend =
    oneOffs.length >= 3 ? oneOffs : days.flatMap(({ events }) => events.filter((e) => e.start_time).slice(0, 1));

  return (
    <div>
      <section className="bg-brand-deep-green px-4 py-14 text-center sm:py-20">
        <div className="mx-auto max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
            Every Wednesday morning
          </p>
          <h1 className="mt-3 font-serif text-4xl font-medium tracking-tight text-brand-off-white sm:text-5xl">
            What&apos;s on in Ubud, every week
          </h1>
          <p className="mt-4 text-lg text-brand-off-white/80">
            One short email: the ceremonies, music, dance and gatherings worth clearing
            an evening for, then the week&apos;s best deals. Free.
          </p>
          <NewsletterSignup
            variant="dark"
            source="newsletter_page"
            className="mx-auto mt-8 max-w-md text-left"
          />
          <p className="mt-3 text-sm text-brand-off-white/60">This week&apos;s events as soon as you sign up, then one email a week. Unsubscribe in one tap.</p>
        </div>
      </section>

      {weekend.length > 0 && (
        <section className="mx-auto max-w-2xl px-4 pt-10 sm:px-6">
          <h2 className="font-serif text-2xl text-brand-deep-green dark:text-brand-gold">On this weekend</h2>
          <ul className="mt-4 divide-y divide-border">
            {weekend.map((event) => (
              <li key={`${event.id}-${event.start_date}`}>
                <Link href={`/events/${event.slug}`} className="block py-3">
                  <p className="font-medium text-brand-deep-green dark:text-brand-gold">{event.title}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {[shortDate(event.start_date), formatEventTime(event.start_time), event.venue_name].filter(Boolean).join(" · ")}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href="/ubud-this-weekend"
            className="inline-flex min-h-11 items-center text-sm font-medium text-brand-deep-green underline underline-offset-4 dark:text-brand-gold"
          >
            Everything on this weekend
          </Link>
        </section>
      )}

      {preview.length > 0 && (
        <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
          <h2 className="font-serif text-2xl text-brand-deep-green dark:text-brand-gold">
            This week&apos;s deals
          </h2>
          <ul className="mt-6 space-y-4">
            {preview.map((deal) => {
              const when = [formatWeekdays(deal.weekdays), formatHours(deal.start_time, deal.end_time)]
                .filter(Boolean)
                .join(" · ");
              return (
                <li
                  key={deal.id}
                  className="rounded-lg border border-brand-gold/20 bg-card px-5 py-4"
                >
                  <p className="font-serif text-lg text-brand-deep-green dark:text-brand-gold">
                    {deal.title}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {[deal.venue_name, deal.venue_area].filter(Boolean).join(" · ")}
                    {when ? ` · ${when}` : ""}
                  </p>
                </li>
              );
            })}
          </ul>
          <p className="mt-6 text-sm text-muted-foreground">
            Each Wednesday&apos;s email brings the week&apos;s events, then the deals.{" "}
            <Link href={DEALS_PATH} className="font-medium text-brand-deep-green underline dark:text-brand-gold">
              See every deal
            </Link>
          </p>
        </section>
      )}
    </div>
  );
}
