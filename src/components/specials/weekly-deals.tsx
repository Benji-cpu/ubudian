import { ListYourDeal } from "@/components/specials/list-your-deal";
import { leadDeal, moreDeals, venueSlug } from "@/lib/specials/deal-page";
import { getLiveSpecials } from "@/lib/specials/queries";
import type { Special } from "@/types";

interface WeeklyDealsProps {
  pageSlug: string;
  venueNames?: string[];
  /** The weekend timetable already reads these for its full weekend list. */
  liveDeals?: Special[];
}

export async function WeeklyDeals({ pageSlug, venueNames = [], liveDeals }: WeeklyDealsProps) {
  const live = liveDeals ?? (await getLiveSpecials());
  const slugs = new Set(venueNames.map(venueSlug).filter(Boolean));
  const own = slugs.size ? leadDeal(live.filter((d) => slugs.has(venueSlug(d.venue_name)))) : undefined;
  const others = moreDeals(live, own ? venueSlug(own.venue_name) : "", own ? 2 : 3, pageSlug);
  const deals = own ? [own, ...others] : others;
  if (!deals.length) return null;

  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 className="font-serif text-2xl font-medium text-brand-deep-green dark:text-brand-gold">
          Deals in Ubud this week
        </h2>
        {/* Native links keep this block entirely server-rendered, without hydration or prefetch. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/deals"
          className="inline-flex min-h-11 items-center text-sm font-medium text-brand-deep-green underline underline-offset-4 dark:text-brand-gold"
        >
          See all deals
        </a>
      </div>
      <ul className="mt-3 grid gap-3 sm:grid-cols-3">
        {deals.map((deal) => (
          <li key={deal.id} className="min-w-0">
            <a
              href={`/deals/${venueSlug(deal.venue_name)}`}
              className="block h-full rounded-xl border border-brand-gold/20 bg-card p-4 wrap-anywhere shadow-sm transition-colors hover:border-brand-gold"
            >
              <p className="text-xs font-semibold uppercase tracking-widest text-brand-terracotta">
                {deal.venue_name}
              </p>
              <h3 className="mt-1 font-serif text-lg leading-snug text-brand-deep-green dark:text-brand-gold">
                {deal.title}
              </h3>
            </a>
          </li>
        ))}
      </ul>
      <ListYourDeal pageSlug={pageSlug} />
    </section>
  );
}
