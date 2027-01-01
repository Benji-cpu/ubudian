import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { HUBS } from "@/lib/hubs";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { queryWithRetry } from "@/lib/supabase/retry";
import { getCurrentProfile } from "@/lib/auth";
import { ARCHETYPES } from "@/lib/quiz-data";
import { AgendaFeed } from "@/components/events/agenda-feed";
import { PriceFilteredEvents } from "@/components/events/price-filtered-events";
import { EventFilters } from "@/components/events/event-filters";
import { EventSearch } from "@/components/events/event-search";
import { MapView } from "@/components/events/map-view";
import { EventsHero } from "@/components/events/events-hero";
import { ArchetypeExplainer } from "@/components/quiz/archetype-explainer";
import { RefreshOnFocus } from "@/components/events/refresh-on-focus";
import { CrossSectionRibbon } from "@/components/journeys/cross-section-ribbon";
import { NewsletterSignup } from "@/components/layout/newsletter-signup";
import { WeeklyDeals } from "@/components/specials/weekly-deals";
import { eventIsHappeningNow, nowInBali } from "@/lib/events/bali-time";
import { filterEventsInRange } from "@/lib/events/filter-range";
import { splitByTier, pickSpotlight, bannerEyebrow } from "@/lib/events/discovery";
import { stripEmbeddings } from "@/lib/events/strip-embedding";
import { visibleListings } from "@/lib/events/listing-checks";
import { countListedEvents } from "@/lib/events/group-by-date";
import { filterByPrice, type PriceBracket } from "@/lib/price-parser";
import { FestivalBanner } from "@/components/events/festival-banner";
import { MoreHappenings } from "@/components/events/more-happenings";
import { WeekPicks } from "@/components/events/week-picks";
import { SuggestSource } from "@/components/events/suggest-source";
import { getWeekPicks, type WeekPick } from "@/lib/events/picks";
import type { ArchetypeId, Event, QuizResultRecord } from "@/types";
import { VISITOR_EVENT_COLUMNS } from "@/lib/events/columns";
import { cachedRead, CACHE_TAGS } from "@/lib/cached-read";

const VIEWS_USING_OWN_VIEWPORT = new Set(["calendar", "week"]);

export const metadata: Metadata = {
  title: "Events in Ubud",
  description:
    "What's on in Ubud tonight, this weekend and this week: dance, music, ceremonies, sound and workshops, with times, venues and prices. Checked every night.",
};

const ARCHETYPE_NAMES: Record<string, string> = {
  seeker: "The Seeker",
  explorer: "The Explorer",
  creative: "The Creative",
  connector: "The Connector",
  epicurean: "The Epicurean",
};

interface EventsPageProps {
  searchParams: Promise<{
    view?: string;
    category?: string;
    from?: string;
    to?: string;
    q?: string;
    month?: string;
    week?: string;
    time?: string;
    sort?: string;
    venue?: string;
    happening?: string;
    price?: string;
    archetype?: string;
    free?: string;
    intents?: string;
    festivals?: string;
  }>;
}

/** The filters that change the database read. Free-text ones (q, venue) are not cached. */
type ListFilters = Pick<
  Awaited<EventsPageProps["searchParams"]>,
  "sort" | "happening" | "category" | "q" | "time" | "venue" | "archetype" | "intents"
>;

function buildEventsQuery(
  client: ReturnType<typeof createAdminClient>,
  params: ListFilters,
  view: string,
  today: string
) {
  const sortByNewest = params.sort === "newest";
  let query = client.from("events").select(VISITOR_EVENT_COLUMNS).eq("status", "approved");
  // For "newest" we can sort DB-side on created_at — recurring rolling
  // doesn't move the row's authored timestamp. For "date" (default) we
  // sort client-side after roll-forward; the DB's `start_date` column is
  // the seed date, which is misleading once we re-anchor to the next
  // occurrence.
  if (sortByNewest) {
    query = query.order("created_at", { ascending: false });
  }

  // Happening Now filter
  if (params.happening === "true") {
    query = query
      .lte("start_date", today)
      .or(`end_date.gte.${today},end_date.is.null`);
  } else if (view === "list" || view === "grid" || view === "feed") {
    // Feed/list/grid: future events, recurring past-start (rolled forward
    // by the bucket logic), AND multi-day events still in their span
    // (so day-3-of-5 retreats land in the in_progress bucket instead of
    // being filtered out by the start_date floor).
    query = query.or(
      `start_date.gte.${today},is_recurring.eq.true,end_date.gte.${today}`
    );
  }

  if (params.category) {
    query = query.eq("category", params.category);
  }

  // NOTE: `params.from` / `params.to` are intentionally NOT applied at the
  // DB layer. Recurring events store their seed `start_date`, so a DB-side
  // BETWEEN would strip every recurring class whose original date sits
  // outside the window — including weekly events whose next occurrence
  // lands squarely inside it. The range is applied in `filterEventsInRange`
  // below, after roll-forward, for views that share the page-level events
  // array (feed, list, grid, map). Calendar and Week views manage their
  // own viewport via `expandRecurrence`.

  if (params.q) {
    const q = `%${params.q}%`;
    query = query.or(
      `title.ilike.${q},short_description.ilike.${q},venue_name.ilike.${q},category.ilike.${q}`
    );
  }

  if (params.time === "morning") {
    query = query.or("start_time.is.null,start_time.lt.12:00:00");
  } else if (params.time === "afternoon") {
    query = query.or(
      "start_time.is.null,and(start_time.gte.12:00:00,start_time.lt.17:00:00)"
    );
  } else if (params.time === "evening") {
    query = query.or("start_time.is.null,start_time.gte.17:00:00");
  }

  if (params.venue) {
    query = query.ilike("venue_name", `%${params.venue}%`);
  }

  if (params.archetype) {
    query = query.contains("archetype_tags", [params.archetype]);
  }

  if (params.intents) {
    // Comma-separated intent ids — match events that carry at least one.
    const intents = params.intents
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (intents.length > 0) {
      query = query.overlaps("intent_tags", intents);
    }
  }

  return query;
}

/**
 * The list read, cached for 15 minutes per Bali date and filter set, so a
 * crawler walking the filter links costs one database read per combination,
 * not one per hit. Approved events are public, so the admin client reads the
 * same rows a visitor would. Throws on error (never cached).
 */
const readEventListRows = cachedRead(
  async (today: string, view: string, filterKey: string): Promise<Event[]> => {
    const filters = JSON.parse(filterKey) as ListFilters;
    const { data, error } = await queryWithRetry(
      () => buildEventsQuery(createAdminClient(), filters, view, today),
      "events-list"
    );
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as Event[];
  },
  "events-list-v2",
  { seconds: 900, tag: CACHE_TAGS.events }
);

export default async function EventsPage({ searchParams }: EventsPageProps) {
  const params = await searchParams;
  const view = params.view || "list";

  let allEvents: Event[] = [];
  let currentProfileId: string | null = null;
  let savedEventIds: string[] = [];
  let viewerArchetypes: ArchetypeId[] | null = null;
  let archetypeLabel: string | null = null;
  let tasteSimByEventId: Map<string, number> | undefined;
  let weekPicks: WeekPick[] = [];

  try {
    const supabase = await createClient();
    const profile = await getCurrentProfile();
    // event_picks is admin-only under RLS; picks are public content, read server-side.
    weekPicks = await getWeekPicks(createAdminClient()).catch(() => []);
    if (profile) {
      currentProfileId = profile.id;

      const [savedResult, quizResult] = await Promise.all([
        supabase.from("saved_events").select("event_id").eq("profile_id", profile.id),
        supabase
          .from("quiz_results")
          .select("primary_archetype, secondary_archetype")
          .eq("profile_id", profile.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      savedEventIds = ((savedResult.data ?? []) as { event_id: string }[]).map(
        (r) => r.event_id
      );

      const quiz = quizResult.data as Pick<
        QuizResultRecord,
        "primary_archetype" | "secondary_archetype"
      > | null;
      if (quiz?.primary_archetype) {
        viewerArchetypes = [
          quiz.primary_archetype,
          ...(quiz.secondary_archetype ? [quiz.secondary_archetype] : []),
        ];
        archetypeLabel = ARCHETYPES[quiz.primary_archetype]?.name ?? null;
      }
    }

    const today = nowInBali().dateStr;
    const filters: ListFilters = {
      sort: params.sort,
      happening: params.happening,
      category: params.category,
      q: params.q,
      time: params.time,
      venue: params.venue,
      archetype: params.archetype,
      intents: params.intents,
    };
    let events: Event[] | null = null;
    let error: { message: string } | null = null;
    if (filters.q || filters.venue) {
      // Free text: read directly, the combinations are endless.
      const direct = await queryWithRetry(
        () => buildEventsQuery(createAdminClient(), filters, view, today),
        "events-list"
      );
      events = (direct.data ?? null) as unknown as Event[] | null;
      error = direct.error ? { message: direct.error.message } : null;
    } else {
      try {
        events = await readEventListRows(today, view, JSON.stringify(filters));
      } catch (err) {
        error = { message: err instanceof Error ? err.message : String(err) };
      }
    }
    if (error) console.error("Events query error:", error);
    // The gate's rules at read time: moderated, a way in, one card per gathering.
    allEvents = visibleListings(stripEmbeddings((events ?? []) as Event[]));

    // Behavioural taste rail — for signed-in users who've hearted events, score
    // every approved event by cosine to the centroid of their saved events.
    if (currentProfileId && savedEventIds.length > 0) {
      const { data: tasteVec } = await supabase.rpc("user_taste_vector", {
        p_profile_id: currentProfileId,
      });
      if (tasteVec) {
        const { data: sims } = await supabase.rpc("match_events_by_embedding", {
          query_embedding: tasteVec,
          match_count: 300,
          exclude_id: null,
        });
        tasteSimByEventId = new Map(
          ((sims ?? []) as { id: string; similarity: number }[]).map((s) => [s.id, s.similarity])
        );
      }
    }
  } catch {
    // Supabase unreachable — render with empty state
  }

  const isFeedView = view === "feed";
  const isMapView = view === "map";

  // Calendar and Week views walk their own date viewport and run
  // `expandRecurrence` themselves — they need the raw seed-date events. For
  // every other view, we roll recurring events forward to the next occurrence
  // inside the active `from`/`to` window (or to today, if no window is set)
  // before handing the array down.
  const useOwnViewport = VIEWS_USING_OWN_VIEWPORT.has(view);
  let viewEvents = useOwnViewport
    ? allEvents
    : filterEventsInRange(
        allEvents,
        params.from ?? null,
        params.to ?? null
      );

  // Happening-now narrows the page-level array to events the bucket layer
  // would actually put in the "Happening now" bucket. The DB pre-fetch is
  // permissive (it returns every event whose span overlaps today, including
  // recurring seeds from months back) so without this trim the hero count
  // could read "134 gatherings" while the agenda only renders ~20.
  if (params.happening === "true" && !useOwnViewport) {
    const baliNow = nowInBali();
    viewEvents = viewEvents.filter((event) => eventIsHappeningNow(event, baliNow));
  }

  // "Festivals" chip — special one-off events (festivals, launch parties,
  // gallery openings), NOT regular recurring classes. Applied client-side on
  // the rolled-forward array (same rationale as from/to) so recurring seeds
  // aren't stripped at the DB layer. All survivors are discovery/spotlight, so
  // splitByTier's empty-core fallback (primaryEvents = discovery) renders them.
  if (params.festivals === "true" && !useOwnViewport) {
    viewEvents = viewEvents.filter(
      (event) =>
        !event.is_recurring &&
        (event.event_tier === "discovery" || event.is_spotlight)
    );
  }

  // Two-tier split: the conscious-community CORE agenda renders first; the
  // broader DISCOVERY set (festivals, galleries, markets, food, performance)
  // lives in the collapsed "More happenings" section below. When a category
  // filter resolves entirely to discovery (e.g. ?category=Art%20%26%20Culture),
  // discovery becomes the primary feed so we never show an empty core agenda
  // above a hidden section. Calendar/Week views keep their full set untouched.
  const { core, discovery } = splitByTier(viewEvents);
  const primaryEvents = core.length ? core : discovery;
  const extraDiscovery = core.length ? discovery : [];
  const spotlight = useOwnViewport ? null : pickSpotlight(discovery);
  // The hero counts the list under it: the same events after the same price
  // filter and date grouping the list applies. It said "183 gatherings" over a
  // list saying "187 remaining" (the list was counting its date headers).
  const listedEvents = filterByPrice(
    primaryEvents,
    (params.price as PriceBracket | undefined) ?? null,
    params.free === "true"
  );
  const heroCount = useOwnViewport
    ? viewEvents.length
    : isFeedView || isMapView
      ? primaryEvents.length
      : view === "grid"
        ? listedEvents.length
        : countListedEvents(listedEvents);

  return (
    <div>
      <RefreshOnFocus />

      <EventsHero totalCount={heroCount} />
      {/* Sign-up on the first phone screen: it used to sit under eight picks, and nobody reached it (23 Dec 2026). */}
      <section className="mx-auto max-w-7xl px-4 pt-3 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 rounded-lg border border-brand-gold/20 bg-brand-gold/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-foreground">
            Get a short list for the next seven days by email now, then a new one every Wednesday. Free.
          </p>
          <div className="w-full sm:max-w-sm">
            <NewsletterSignup source="events_top" cta="Send my list" />
          </div>
        </div>
      </section>

      {/* Picks only on the plain agenda: a filtered or calendar view is the
          reader asking for something specific. */}
      {!useOwnViewport && !isMapView && Object.keys(params).every((k) => k === "view") && (
        <WeekPicks picks={weekPicks} />
      )}

      <p className="mx-auto mt-3 max-w-5xl px-4 text-sm text-muted-foreground sm:px-6">
        Eating out first?{" "}
        <Link href="/deals" className="font-medium text-brand-deep-green underline underline-offset-4">
          Today&apos;s food deals in Ubud
        </Link>
      </p>

      {spotlight && (
        <div className="mt-2">
          <FestivalBanner
            href={`/events/${spotlight.slug}`}
            eyebrow={bannerEyebrow(spotlight)}
            title={spotlight.title}
            line={spotlight.short_description}
          />
        </div>
      )}

      {/* Controls — a single calm toolbar:
            1. Search (the strongest affordance)
            2. Dance / Tantra / Festivals chips + one "Filters" button
            Everything else (view, sort, dates, time, price, venue) lives
            inside the Filters sheet, hidden by default. */}
      <section
        id="events"
        className="mx-auto min-w-0 max-w-7xl px-4 pt-4 pb-5 sm:px-6 sm:py-8 lg:px-8"
      >
        <div className="flex min-w-0 flex-col gap-3">
          <Suspense>
            <EventSearch />
          </Suspense>
          <Suspense>
            <EventFilters resultCount={viewEvents.length} />
          </Suspense>
        </div>

        {params.archetype && ARCHETYPE_NAMES[params.archetype] && (
          <div className="mt-4 flex items-center justify-between rounded-lg border border-brand-gold/20 bg-brand-gold/5 px-4 py-3">
            <p className="text-sm text-foreground">
              Showing events matched to your archetype:{" "}
              <span className="font-semibold text-brand-deep-green dark:text-brand-gold">
                {ARCHETYPE_NAMES[params.archetype]}
              </span>
            </p>
            <Link
              href="/events"
              className="text-sm font-medium text-brand-deep-green underline underline-offset-2 hover:text-brand-gold dark:text-brand-gold"
            >
              Show all events
            </Link>
          </div>
        )}
      </section>

      {/* Orientation — only for visitors who haven't taken the quiz and aren't
          already filtering by archetype. Once they have a spirit, the feed is
          personalised and this nudge would be noise. Kept slim so the agenda
          stays close to the fold. */}
      {!viewerArchetypes && !params.archetype && !useOwnViewport && (
        <section className="mx-auto max-w-7xl px-4 pb-5 sm:px-6 sm:pb-8 lg:px-8">
          <ArchetypeExplainer variant="strip" />
        </section>
      )}

      {/* Deals: the agenda is the most visited page, so the week's deals sit above the list */}
      {!useOwnViewport && !isMapView && (
        <section className="mx-auto max-w-7xl px-4 pb-5 sm:px-6 sm:pb-8 lg:px-8 [&>section]:mt-0">
          <WeeklyDeals pageSlug="events" />
        </section>
      )}

      {/* Content */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        {isFeedView ? (
          <>
            <Suspense>
              <AgendaFeed
                events={primaryEvents}
                currentProfileId={currentProfileId}
                savedEventIds={savedEventIds}
                viewerArchetypes={viewerArchetypes}
                archetypeLabel={archetypeLabel}
                tasteSimByEventId={tasteSimByEventId}
              />
            </Suspense>
            {extraDiscovery.length > 0 && (
              <div className="mt-14">
                <MoreHappenings
                  events={extraDiscovery}
                  currentProfileId={currentProfileId}
                  savedEventIds={savedEventIds}
                />
              </div>
            )}
          </>
        ) : isMapView ? (
          <MapView events={primaryEvents} />
        ) : (
          <>
            <Suspense>
              <PriceFilteredEvents
                events={useOwnViewport ? allEvents : primaryEvents}
                view={view}
                currentProfileId={currentProfileId}
                savedEventIds={savedEventIds}
              />
            </Suspense>
            {!useOwnViewport && extraDiscovery.length > 0 && (
              <div className="mt-14">
                <MoreHappenings
                  events={extraDiscovery}
                  currentProfileId={currentProfileId}
                  savedEventIds={savedEventIds}
                />
              </div>
            )}
          </>
        )}
      </section>

      <SuggestSource />

      {/* SEO hub cross-links — evergreen practice pages */}
      <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Go deeper
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {HUBS.map((h) => (
            <Link
              key={h.slug}
              href={`/${h.slug}`}
              className="rounded-full border border-brand-gold/30 px-4 py-1.5 text-sm text-foreground transition-colors hover:border-brand-gold hover:bg-brand-gold/10"
            >
              {h.title}
            </Link>
          ))}
        </div>
      </section>

      <CrossSectionRibbon
        pitch="Don't want to plan it day-by-day? We've curated multi-day retreats."
        cta="See the curated retreats"
      />

      {/* Newsletter capture. The agenda is the highest-intent surface on the
          site — a visitor who scrolled the week is the likeliest to want it
          delivered. Literal hex for BOTH the green band and the cream text —
          --brand-deep-green / --brand-cream are foreground tokens that invert
          in dark mode, so `bg-brand-deep-green` would render light-sage at
          night. Lock the band the same way the events/home heroes are locked. */}
      <section className="border-t border-brand-gold/15 bg-[#2C4A3E]">
        <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
          <p className="font-serif text-2xl text-[#FAF5EC] sm:text-3xl">
            Never miss the good ones.
          </p>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#FAF5EC]/70">
            Ceremonies, dance floors and circles: a short list for the next seven days
            by email now, then a new one every Wednesday. Free.
          </p>
          <NewsletterSignup
            variant="dark"
            source="events"
            cta="Send my list"
            className="mx-auto mt-6 max-w-md text-left"
          />
        </div>
      </section>
    </div>
  );
}
