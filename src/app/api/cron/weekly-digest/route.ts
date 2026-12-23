import { NextResponse } from "next/server";
import { addDays, getISOWeek, getISOWeekYear } from "date-fns";
import { createAdminClient } from "@/lib/supabase/admin";
import { nowInBali } from "@/lib/events/bali-time";
import { filterEventsInRange } from "@/lib/events/filter-range";
import { visibleListings } from "@/lib/events/listing-checks";
import { digestRecipients, type DigestProfile, type DigestSubscriber } from "@/lib/email/digest-recipients";
import { buildSpread } from "@/lib/quiz/build-spread";
import { buildWeeklyDigestEmailHtml, buildWeeklyEventsSubject, eventsNamedIn } from "@/lib/email/weekly-digest-email";
import { buildWeeklySubject, issueNumberFor, pickWeeklyDeals } from "@/lib/email/weekly-deals";
import { readWeeklyOpener } from "@/lib/email/weekly-opener";
import { spreadAcrossWeek } from "@/lib/email/week-spread";
import { getWeekPicks } from "@/lib/events/picks";
import { getLiveSpecials } from "@/lib/specials/queries";
import { unsubscribeUrl } from "@/lib/email/unsubscribe";
import { NEWSLETTER_FROM, sendTransactionalEmail } from "@/lib/email";
import { SITE_URL } from "@/lib/constants";
import { ARCHETYPE_IDS } from "@/lib/quiz-data";
import type { ArchetypeId, Event } from "@/types";
import { EVENT_COLUMNS } from "@/lib/events/columns";

export const maxDuration = 60;

/** How many of the events desk's picks the email carries. */
const WEEK_PICKS_LIMIT = 8;

/** Events listed from the week's calendar: the whole list when there are no picks, else a few after them. */
const WEEK_EVENTS_LIMIT = 8;

/**
 * The weekly email — runs Wednesday mornings (Bali) via GitHub Actions
 * (NOT Vercel cron; both Hobby slots are taken). It is the only newsletter:
 * there is no Beehiiv step. Recipients, one email per address:
 *   - active `newsletter_subscribers` (the footer and quiz sign-ups), and
 *   - profiles with a quiz archetype or at least one saved event,
 * minus anyone unsubscribed on either list. Each gets up to 8 events from the
 * next 7 Bali days — spread-matched to their archetype when they have one,
 * the top of the window otherwise — with an unsubscribe link and header.
 * Idempotent per address per ISO week via transactional_sends.
 *
 * Test param: ?only=<email> restricts sends to that address.
 * ?deals=1 closes the issue with this week's live deals (src/lib/email/weekly-deals.ts).
 * The scheduled workflow passes it (Ben's yes on the first deals issue, 5 Oct).
 * ?dry=1 builds the issue's contents and counts and returns them without sending or touching
 * the ledger (the Monday preflight in the workflow reads it); with &html=1 it also returns a
 * sample of the rendered email for the Reviewer; &asof=YYYY-MM-DD dates it for the coming Wednesday.
 * ?copy=1 adds `copy` ({ subject, html }: one generic copy of the issue, with no recipient and no
 * unsubscribe token) to a real send's response; the workflow keeps it in digests/weekly/<date>.json.
 * ?picks=1 leads the events with the events desk's picks for the week (src/lib/events/picks.ts,
 * written by an AI routine). The workflow passes it since the Reviewer passed the first week's "why" lines.
 */
export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const only = url.searchParams.get("only")?.toLowerCase().trim() || null;
  const includeDeals = url.searchParams.get("deals") === "1";
  const includePicks = url.searchParams.get("picks") === "1";
  const dryRun = url.searchParams.get("dry") === "1";
  const withHtml = url.searchParams.get("html") === "1";
  const withCopy = url.searchParams.get("copy") === "1";

  // A dry run may be dated for the coming Wednesday (?asof=YYYY-MM-DD); a real send never is.
  const asOf = dryRun ? url.searchParams.get("asof") : null;
  const clock = asOf && /^\d{4}-\d{2}-\d{2}$/.test(asOf) ? new Date(`${asOf}T08:00:00+08:00`) : new Date();
  const bali = nowInBali(clock);
  const [y, m, d] = bali.dateStr.split("-").map(Number);
  const today = new Date(y, m - 1, d);
  const toStr = ymd(addDays(today, 6));
  const weekKey = `${getISOWeekYear(today)}-W${String(getISOWeek(today)).padStart(2, "0")}`;
  const weekLabel = `Week of ${today.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`;

  const supabase = createAdminClient();

  const [profilesRes, subscribersRes, savesRes, eventsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, email_opt_out, primary_archetype")
      .not("email", "is", null),
    supabase.from("newsletter_subscribers").select("email, status, archetype"),
    supabase.from("saved_events").select("profile_id"),
    supabase
      .from("events")
      .select(EVENT_COLUMNS)
      .eq("status", "approved")
      .or(`start_date.gte.${bali.dateStr},is_recurring.eq.true`),
  ]);

  const fetchError = profilesRes.error ?? subscribersRes.error ?? savesRes.error ?? eventsRes.error;
  if (fetchError) {
    console.error("[weekly-digest] fetch failed:", fetchError);
    return NextResponse.json({ error: "Fetch failed" }, { status: 500 });
  }

  const saverIds = new Set((savesRes.data ?? []).map((s) => s.profile_id as string));

  // Events occurring in the next 7 Bali days, recurring rolled forward.
  const weekEvents = filterEventsInRange(
    visibleListings((eventsRes.data ?? []) as Event[]),
    bali.dateStr,
    toStr
  );

  // The events desk's picks for the week (empty until the routine has run): the email then keeps its usual list.
  const weekPicks = includePicks
    ? (await getWeekPicks(supabase, clock)).slice(0, WEEK_PICKS_LIMIT).map(({ event, why }) => ({ event, why }))
    : [];

  const issueNumber = issueNumberFor(bali.dateStr);
  const opener = readWeeklyOpener(bali.dateStr);
  const named = eventsNamedIn(opener, weekEvents);
  const deals = includeDeals
    ? pickWeeklyDeals((await getLiveSpecials()).filter((s) => !s.expires_on || s.expires_on >= bali.dateStr), bali.dayOfWeek, undefined, issueNumber, opener)
    : [];
  // Events lead (Ben, 23 Dec 2026); a week with no events at all falls back to the deals.
  const subject = weekPicks.length > 0 || weekEvents.length > 0 ? buildWeeklyEventsSubject(weekPicks, named) : buildWeeklySubject(deals, opener);

  const recipients = digestRecipients(
    (profilesRes.data ?? []) as DigestProfile[],
    (subscribersRes.data ?? []) as DigestSubscriber[],
    saverIds
  ).filter((r) => !only || r.email === only);

  if (dryRun) {
    return NextResponse.json({
      data: {
        dry: true,
        week: weekKey,
        recipients: recipients.length,
        subject,
        opener: opener ? "written" : "fallback",
        deals: deals.map((x) => `${x.venue_name}: ${x.title}`),
        picks: weekPicks.map((x) => x.event.title),
        events: weekEvents.length,
        // A reader-less sample of the issue (no archetype, placeholder unsubscribe link) for the Reviewer.
        ...(withHtml && {
          html: buildWeeklyDigestEmailHtml({
            archetype: null,
            events: spreadAcrossWeek(weekEvents, WEEK_EVENTS_LIMIT, bali.dateStr, issueNumber),
            siteUrl: SITE_URL,
            unsubUrl: `${SITE_URL}/unsubscribe`,
            weekLabel,
            deals,
            picks: weekPicks,
            opener,
            named,
          }),
        }),
      },
      error: null,
    });
  }

  let sent = 0;
  let skippedDuplicate = 0;
  let skippedEmpty = 0;
  let failed = 0;

  for (const recipient of recipients) {
    const archetype: ArchetypeId | null = ARCHETYPE_IDS.includes(recipient.archetype as ArchetypeId)
      ? (recipient.archetype as ArchetypeId)
      : null;

    const picks = archetype
      ? buildSpread(archetype, weekEvents, { eventLimit: WEEK_EVENTS_LIMIT }).events
      : spreadAcrossWeek(weekEvents, WEEK_EVENTS_LIMIT, bali.dateStr, issueNumber);

    if (picks.length === 0 && weekPicks.length === 0 && deals.length === 0) {
      skippedEmpty++;
      continue;
    }

    // A test send (?only=) never touches the ledger, so it can be repeated and
    // doesn't use up that reader's real issue for the week.
    const dedupeKey = `digest:${recipient.email}:${weekKey}`;
    const { error: ledgerError } = only
      ? { error: null }
      : await supabase.from("transactional_sends").insert({
          kind: "digest",
          email: recipient.email,
          dedupe_key: dedupeKey,
        });
    if (ledgerError) {
      if (ledgerError.code === "23505") skippedDuplicate++;
      else {
        console.error("[weekly-digest] ledger insert failed:", ledgerError);
        failed++;
      }
      continue;
    }

    const unsubUrl = unsubscribeUrl(recipient.email, SITE_URL);
    const html = buildWeeklyDigestEmailHtml({
      archetype,
      events: picks,
      siteUrl: SITE_URL,
      unsubUrl,
      weekLabel,
      deals,
      picks: weekPicks,
      opener,
      named,
    });
    const ok = await sendTransactionalEmail(recipient.email, subject, html, {
      unsubUrl,
      from: NEWSLETTER_FROM,
    });
    if (ok) {
      sent++;
    } else {
      failed++;
      if (!only) await supabase.from("transactional_sends").delete().eq("dedupe_key", dedupeKey);
    }
  }

  console.log(
    `[weekly-digest] week=${weekKey} recipients=${recipients.length} sent=${sent} dup=${skippedDuplicate} empty=${skippedEmpty} failed=${failed}`
  );
  // One generic copy for the archive: the no-archetype issue, a placeholder unsubscribe link, no address.
  const copy =
    withCopy && !only
      ? {
          subject,
          html: buildWeeklyDigestEmailHtml({
            archetype: null,
            events: spreadAcrossWeek(weekEvents, WEEK_EVENTS_LIMIT, bali.dateStr, issueNumber),
            siteUrl: SITE_URL,
            unsubUrl: `${SITE_URL}/newsletter`,
            weekLabel,
            deals,
            picks: weekPicks,
            opener,
            named,
          }),
        }
      : undefined;
  return NextResponse.json({
    data: {
      week: weekKey,
      subject,
      ...(copy && { copy }),
      deals: deals.length,
      recipients: recipients.length,
      sent,
      skipped_duplicate: skippedDuplicate,
      skipped_empty: skippedEmpty,
      failed,
    },
    error: null,
  });
}

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
