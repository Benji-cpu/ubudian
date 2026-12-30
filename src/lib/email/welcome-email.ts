import type { SupabaseClient } from "@supabase/supabase-js";
import type { Event } from "@/types";
import { eventEndedToday, nowInBali } from "@/lib/events/bali-time";
import { EVENT_COLUMNS } from "@/lib/events/columns";
import { filterEventsInRange } from "@/lib/events/filter-range";
import { visibleListings } from "@/lib/events/listing-checks";
import { addDays, getWeekPicks } from "@/lib/events/picks";
import { getLiveSpecials } from "@/lib/specials/queries";
import { spreadAcrossWeek } from "@/lib/email/week-spread";
import { issueNumberFor, pickWeeklyDeals } from "@/lib/email/weekly-deals";
import { buildWeeklyDigestEmailHtml } from "@/lib/email/weekly-digest-email";

export const WELCOME_SUBJECT = "What's on in Ubud this week";

const LIST_LIMIT = 8;

const OPENER =
  "Thanks for signing up. Here is what's on in Ubud over the next seven days. Tap any event for its time and price.";
const NEXT = "After this, I'll email you every Wednesday morning.";

/**
 * The welcome email: what the sign-up box promises, so the reader has something the same minute
 * instead of waiting for Wednesday. The desk's picks that are still to come, topped up from the
 * next seven days, in the weekly email's own layout. Someone who signed up on a deals page gets
 * the week's deals too. Null when there is nothing to list or the read fails: the caller then
 * sends the plain welcome.
 */
export async function buildWelcomeWeek(
  supabase: SupabaseClient,
  opts: { siteUrl: string; unsubUrl: string; withDeals?: boolean; now?: Date }
): Promise<{ subject: string; html: string } | null> {
  const now = opts.now ?? new Date();
  const bali = nowInBali(now);
  const { data, error } = await supabase
    .from("events")
    .select(EVENT_COLUMNS)
    .eq("status", "approved")
    .or(`start_date.gte.${bali.dateStr},is_recurring.eq.true`);
  if (error) {
    console.error("[welcome] events read failed:", error);
    return null;
  }

  const toCome = (e: Event) => !eventEndedToday(e, bali);
  const week = filterEventsInRange(
    visibleListings((data ?? []) as unknown as Event[]),
    bali.dateStr,
    addDays(bali.dateStr, 6),
    now
  ).filter(toCome);
  const picks = (await getWeekPicks(supabase, now)).filter((p) => toCome(p.event)).slice(0, LIST_LIMIT);
  const pickIds = new Set(picks.map((p) => p.event.id));
  const issue = issueNumberFor(bali.dateStr);
  const rest = spreadAcrossWeek(
    week.filter((e) => !pickIds.has(e.id)),
    LIST_LIMIT - picks.length,
    bali.dateStr,
    issue
  );
  if (picks.length + rest.length === 0) return null;

  const deals = opts.withDeals
    ? pickWeeklyDeals(
        (await getLiveSpecials()).filter((s) => !s.expires_on || s.expires_on >= bali.dateStr),
        bali.dayOfWeek,
        undefined,
        issue
      )
    : [];

  return {
    subject: WELCOME_SUBJECT,
    html: buildWeeklyDigestEmailHtml({
      archetype: null,
      events: rest,
      alsoOnLimit: rest.length,
      siteUrl: opts.siteUrl,
      unsubUrl: opts.unsubUrl,
      weekLabel: "The next seven days",
      picks: picks.map(({ event, why }) => ({ event, why })),
      deals,
      opener: `${OPENER}${deals.length > 0 ? " The deals are at the end." : ""} ${NEXT}`,
    }),
  };
}
