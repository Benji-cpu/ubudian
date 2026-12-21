import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SpecialCard } from "@/components/specials/special-card";
import { NewsletterSignup } from "@/components/layout/newsletter-signup";
import { ChannelFollow } from "@/components/whatsapp/channel-follow";
import { nowInBali } from "@/lib/events/bali-time";
import { DAYS_ASK_THE_VENUE, daysUnknown, isOnNow, runsOn, specialsForToday, WEEKDAY_NAMES } from "@/lib/specials";
import { getLiveSpecials } from "@/lib/specials/queries";
import { SITE_URL } from "@/lib/constants";

// "On now" and "today" are read off the clock: rebuilt at most every 5 minutes
// (19 Nov 2026: per-request renders got the Vercel team paused).
export const revalidate = 300;

// The hero and the meta description say the same thing, and name no deal that can end.
const DEALS_LINE =
  "Real savings at Ubud cafés, spas and classes. Each deal says what you get or save.";

export const metadata: Metadata = {
  title: "Ubud deals — real savings on food and wellness",
  description: DEALS_LINE,
  alternates: { canonical: `${SITE_URL}/deals` },
};

export default async function DealsPage() {
  const now = nowInBali();
  const deals = await getLiveSpecials();
  const today = specialsForToday(deals, now);

  // The rest of the week: each deal once, with its days, soonest first from tomorrow
  // (listing it under every day it runs showed one breakfast card five times).
  const daysUntil = (d: (typeof deals)[number]) =>
    Math.min(...Array.from({ length: 6 }, (_, i) => i).filter((i) => runsOn(d, (now.dayOfWeek + 1 + i) % 7)), 99);
  // A set-day deal still on today, with no other day this week, is already in "Today": skip the repeat.
  const todayIds = new Set(today.map((d) => d.id));
  const week = deals
    .filter((d) => d.weekdays.length > 0 && !(todayIds.has(d.id) && daysUntil(d) === 99))
    .sort((a, b) => daysUntil(a) - daysUntil(b));
  // Every-day deals still on are already under Today; this group keeps the ones whose hours have passed.
  const everyDay = deals.filter((d) => d.weekdays.length === 0 && !daysUnknown(d) && !todayIds.has(d.id));
  const askDays = deals.filter((d) => daysUnknown(d));

  return (
    <div>
      {/* Literal hex: the brand-deep-green token turns light sage in dark mode, under light text. */}
      <section className="bg-[#2C4A3E] px-4 py-14 text-center sm:py-20">
        <div className="mx-auto max-w-3xl">
          <h1 className="mt-3 font-serif text-4xl font-medium tracking-tight text-brand-off-white sm:text-5xl">
            Ubud deals
          </h1>
          <p className="mt-4 text-lg text-brand-off-white/80">{DEALS_LINE}</p>
          <div className="mx-auto mt-8 max-w-md text-left">
            <p className="mb-2 text-center text-sm text-brand-off-white/70">
              Get the week&apos;s best deals and what&apos;s on, by email every Wednesday. Free.
            </p>
            <NewsletterSignup variant="dark" source="deals_top" />
            <div className="mt-5 text-center">
              <p className="text-sm text-brand-off-white/70">Want events picked for you too?</p>
              <Button
                asChild
                variant="outline"
                className="mt-2 border-brand-gold/70 bg-transparent text-brand-gold hover:bg-brand-gold/10 hover:text-brand-gold"
              >
                <Link href="/quiz">
                  <Sparkles className="h-4 w-4" aria-hidden />
                  Find your Ubud: a 90-second quiz
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <h2 className="font-serif text-2xl text-brand-deep-green dark:text-brand-gold sm:text-3xl">
          Today, {WEEKDAY_NAMES[now.dayOfWeek]}
        </h2>
        {today.length > 0 ? (
          <div className="mt-6 space-y-4">
            {today.map((d) => (
              <SpecialCard key={d.id} special={d} showDays={false} onNow={isOnNow(d, now)} />
            ))}
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-brand-gold/30 p-6 text-muted-foreground">
            Quiet today. This week&apos;s deals are below.
          </p>
        )}
      </section>

      {(week.length > 0 || everyDay.length > 0 || askDays.length > 0) && (
        <section className="bg-brand-warm-cream px-4 py-12 dark:bg-transparent">
          <div className="mx-auto max-w-3xl sm:px-2">
            <h2 className="font-serif text-2xl text-brand-deep-green dark:text-brand-gold sm:text-3xl">
              The rest of the week
            </h2>
            <div className="mt-6 divide-y divide-brand-gold/20 border-y border-brand-gold/20">
              {week.length > 0 && (
                <DayGroup label="On other days" count={week.length}>
                  {week.map((s) => (
                    <SpecialCard key={s.id} special={s} showDays />
                  ))}
                </DayGroup>
              )}
              {everyDay.length > 0 && (
                <DayGroup label="Every day" count={everyDay.length}>
                  {everyDay.map((s) => (
                    <SpecialCard key={s.id} special={s} showDays={false} />
                  ))}
                </DayGroup>
              )}
            </div>

            {askDays.length > 0 && (
              <div className="mt-12">
                {/* Same words as the card's day line for these deals. */}
                <h2 className="font-serif text-xl text-brand-deep-green dark:text-brand-gold sm:text-2xl">
                  {DAYS_ASK_THE_VENUE}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  We don&apos;t know which days these run yet. Check with the venue before you go.
                </p>
                <div className="mt-4 border-y border-brand-gold/20">
                  <DayGroup label="Ask the venue" count={askDays.length}>
                    {askDays.map((s) => (
                      <SpecialCard key={s.id} special={s} showDays={false} />
                    ))}
                  </DayGroup>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* The sign-up is at the top of the page and in the footer. Renders nothing until WHATSAPP_CHANNEL_URL is set. */}
      <ChannelFollow className="mx-auto my-8 max-w-md px-4" />

      <section className="bg-brand-pale-green px-4 py-14 text-center">
        <div className="mx-auto max-w-xl">
          <h2 className="font-serif text-2xl text-brand-deep-green sm:text-3xl">Run a café, restaurant, spa, class or studio in Ubud?</h2>
          <p className="mt-3 text-brand-charcoal-light">
            List your deal for free. Food deals must be at least 25% off your normal price. Classes, spas and studios must be at least 20% off.
            Your deal shows here on the days it runs. Once a month we ask you if it is still running. We don&apos;t list drink deals.
          </p>
          <Button asChild size="lg" className="mt-6">
            <Link href="/tonight/add?from=deals">Add your deal</Link>
          </Button>
          <p className="mt-4 text-sm">
            <Link href="/for-venues" className="font-medium text-brand-deep-green underline underline-offset-4">
              How it works, and how many people read us
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}

/** A folded day: the name and count show; the deals open on tap. No JS needed. */
function DayGroup({ label, count, children }: { label: string; count: number; children: React.ReactNode }) {
  return (
    <details className="group py-1">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 [&::-webkit-details-marker]:hidden">
        <span className="font-serif text-lg text-brand-deep-green dark:text-brand-gold">{label}</span>
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          {count} {count === 1 ? "deal" : "deals"}
          <span aria-hidden className="transition-transform group-open:rotate-180">⌄</span>
        </span>
      </summary>
      <div className="space-y-4 pb-5 pt-1">{children}</div>
    </details>
  );
}
