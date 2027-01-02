import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SITE_URL } from "@/lib/constants";
import { MarkdownContent } from "@/components/content/markdown-content";
import { ShareButtons } from "@/components/content/share-buttons";
import { EventJsonLd } from "@/components/events/event-json-ld";
import { AddToCalendarButton } from "@/components/events/add-to-calendar-button";
import { AlsoOnThatDay } from "@/components/events/also-on-that-day";
import { EventCard } from "@/components/events/event-card";
import { EventHero } from "@/components/events/event-hero";
import { rolledForward } from "@/lib/events/buckets";
import { eventStartsWhen, nowInBali } from "@/lib/events/bali-time";
import { EventMap } from "@/components/events/event-map";
import Link from "next/link";
import { hubsForVenue, hubsForVibeTags } from "@/lib/hubs";
import { longDate } from "@/lib/events/timetable";
import { getPublicListings } from "@/lib/events/timetable-queries";
import { HowToGetIn } from "@/components/events/how-to-get-in";
import { NewsletterSignup } from "@/components/layout/newsletter-signup";
import { FacilitatorCard } from "@/components/events/facilitator-card";
import { ViewerSaveEventButton } from "@/components/dashboard/viewer-save-event-button";
import { InterestButton } from "@/components/events/interest-button";
import { AfterTapOffer } from "@/components/events/after-tap-offer";
import { OutboundClickBeacon } from "@/components/events/outbound-click-beacon";
import { createAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";
import { MapPin, ExternalLink, User } from "lucide-react";
import { isSafeUrl } from "@/lib/url-validation";
import { MentionedInGuides } from "@/components/cross-links/mentioned-in-guides";
import { isPublicListing, visibleListings } from "@/lib/events/listing-checks";
import { withPlainTitle } from "@/lib/events/plain-title";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import type { Event } from "@/types";
import { PRIVATE_EVENT_COLUMNS, VISITOR_EVENT_COLUMNS } from "@/lib/events/columns";
import { cachedRead, CACHE_TAGS } from "@/lib/cached-read";
import { WeeklyDeals } from "@/components/specials/weekly-deals";

// Cached for everyone and rebuilt at most every 5 minutes (19 Nov 2026: per-
// request renders for crawlers got the Vercel team paused). The event data
// itself is already cached for 15 minutes (readEventPage).
export const revalidate = 300;

// No pages are built ahead; each is built on its first visit and then cached
// (an empty list is what turns on that caching for a [slug] route).
export async function generateStaticParams() {
  return [];
}

interface EventPageProps {
  params: Promise<{ slug: string }>;
}

/** The deals link under the buttons, by when the event starts: "tonight" only for an evening event today. */
const DEALS_LINK = {
  tonight: "Tonight's food deals in Ubud",
  today: "Food deals in Ubud today",
  "another-day": "Food deals in Ubud",
} as const;

export async function generateMetadata({ params }: EventPageProps): Promise<Metadata> {
  try {
    const { slug } = await params;
    const { event } = await readEventPage(slug, nowInBali().dateStr);

    if (!event) {
      return { title: "Event Not Found" };
    }

    const e = withPlainTitle(event);

    return {
      title: `${e.title} | Events in Ubud`,
      description: e.short_description || e.description?.slice(0, 160),
      // One address per event, so a link with tracking parameters is not indexed as a second page.
      alternates: { canonical: `${SITE_URL}/events/${e.slug}` },
      openGraph: {
        title: e.title,
        description: e.short_description || e.description?.slice(0, 160),
        images: e.cover_image_url ? [e.cover_image_url] : undefined,
        type: "article",
      },
    };
  } catch {
    return { title: "Event Not Found" };
  }
}

/**
 * Everything the page needs from the events table: the event itself (without
 * its embedding) and up to four related events. Cached for 15 minutes per slug
 * and Bali date, so a crawler re-reading an event page costs nothing. Approved
 * events are public, so the admin client reads what a visitor would. Throws on
 * a database error (never cached); a slug that does not exist is `event: null`.
 */
const readEventPage = cachedRead(
  async (slug: string, today: string): Promise<{ event: Event | null; related: Event[] }> => {
    const supabase = createAdminClient();
    const { data: row, error } = await supabase
      .from("events")
      .select("*")
      .eq("slug", slug)
      .eq("status", "approved")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return { event: null, related: [] };

    // The embedding rides on select("*"): keep it for the similarity search,
    // then drop it so the 768-float vector is neither cached nor sent to a
    // client component.
    const queryEmbedding = (row as Record<string, unknown>).embedding ?? null;
    const event = { ...(row as Record<string, unknown>) };
    delete event.embedding;
    for (const column of PRIVATE_EVENT_COLUMNS) delete event[column];
    const e = event as unknown as Event;

    // rolledForward moves recurring rows to their next date but passes one-offs
    // through as they are, so a one-off that ended yesterday still needs dropping
    // (the nightly archive sweep catches it, but only overnight).
    const upcoming = (events: Event[]) =>
      rolledForward(visibleListings(events)).filter(
        (r) => (r.end_date && r.end_date > r.start_date ? r.end_date : r.start_date) >= today
      );

    let related: Event[] = [];

    // "More like this": nearest neighbours by embedding cosine.
    if (queryEmbedding) {
      const { data: matches } = await supabase.rpc("match_events_by_embedding", {
        query_embedding: queryEmbedding,
        match_count: 10,
        exclude_id: e.id,
      });
      const ids = ((matches ?? []) as { id: string }[]).map((m) => m.id);
      if (ids.length > 0) {
        const { data: rel } = await supabase
          .from("events")
          .select(VISITOR_EVENT_COLUMNS)
          .in("id", ids)
          .eq("status", "approved");
        const order = new Map(ids.map((id, i) => [id, i] as const));
        // Roll recurring rows to their next date, then drop past one-offs; the
        // embedding match knows nothing about time ("Sep 4" showed in October).
        related = upcoming((rel ?? []) as unknown as Event[])
          .sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99))
          .slice(0, 4);
      }
    }

    // Fallback to same-category upcoming when the event isn't embedded yet
    // (just ingested, sweep pending) or similarity returned nothing.
    if (related.length === 0) {
      const { data: relatedEvents, error: relatedError } = await supabase
        .from("events")
        .select(VISITOR_EVENT_COLUMNS)
        .eq("status", "approved")
        .eq("category", e.category)
        .neq("id", e.id)
        .gte("start_date", new Date().toISOString().split("T")[0])
        .order("start_date", { ascending: true })
        .limit(8);
      if (relatedError) console.error("Related events query error:", relatedError);
      related = upcoming((relatedEvents ?? []) as unknown as Event[]).slice(0, 4);
    }

    return { event: e, related };
  },
  "event-page-v2",
  { seconds: 900, tag: CACHE_TAGS.events }
);

export default async function EventPage({ params }: EventPageProps) {
  const { slug } = await params;

  // One cached read per event and Bali date (see readEventPage below), not
  // four database reads per view. A failed read must throw (a 500, which
  // Google retries), not 404: a blip would otherwise show Search Console
  // "Not found (404)" for a page that exists.
  const page = await readEventPage(slug, nowInBali().dateStr);

  // Rows the gate would not publish today (never moderated, or no way in)
  // stay up in the data until Ben applies the walk cleanup; they 404 here.
  if (!page.event || !isPublicListing(page.event)) {
    notFound();
  }

  const e: Event = withPlainTitle(page.event);
  const related: Event[] = page.related;

  const eventUrl = `${SITE_URL}/events/${e.slug}`;

  // Reader interest is anonymous and not public at the row level; count it here.
  let interestCount = 0;
  try {
    const { count } = await createAdminClient()
      .from("event_signals")
      .select("id", { count: "exact", head: true })
      .eq("event_id", e.id)
      .eq("kind", "interest");
    interestCount = count ?? 0;
  } catch {}
  const trackedHrefs = [
    e.external_ticket_url,
    e.source_url,
    e.organizer_instagram ? `https://instagram.com/${e.organizer_instagram.replace(/^@/, "")}` : null,
  ].filter((h): h is string => !!h);

  // Roll recurring events forward to their next occurrence so the hero
  // matches what the agenda card showed when the user clicked through.
  // Without this the detail page renders the seed date (e.g. April 26)
  // while the card already displays the next-instance date (May 24).
  const eRolled = rolledForward([e])[0] ?? e;
  const startsWhen = eventStartsWhen(eRolled, nowInBali());

  // A one-off whose last day is behind us. Search still sends readers here
  // (22 Nov 2026: most Google clicks land on event pages, many already over),
  // so the page says so and points at what is on now instead of selling tickets.
  const lastDay = e.end_date ?? e.start_date;
  const isPast = !e.is_recurring && Boolean(lastDay) && lastDay < nowInBali().dateStr;
  // The same cached list /ubud-tonight reads (one read per 15 minutes, however many event pages).
  const listings = isPast ? [] : await getPublicListings();
  const nowLinks = isPast
    ? [
        // vibe_tags is selected (VISITOR_EVENT_COLUMNS) but not on the Event type.
        ...hubsForVibeTags((e as Event & { vibe_tags?: string[] | null }).vibe_tags),
        ...hubsForVenue(e.venue_name),
      ].slice(0, 3)
    : [];
  const nowPill =
    "rounded-full border border-brand-gold/40 bg-background px-4 py-1.5 text-sm font-medium text-foreground transition-colors hover:border-brand-gold hover:bg-brand-gold/10";

  // Signed-in readers' saved state is read in the browser, so this page can
  // be cached for everyone (19 Nov 2026).
  const saveButton = <ViewerSaveEventButton eventId={eRolled.id} />;

  return (
    <>
      <EventJsonLd event={eRolled} />

      <article className="pb-24 md:pb-0">
        {/* Editorial hero */}
        <EventHero event={eRolled} saveButton={saveButton} />

        {/* Breadcrumbs */}
        <nav className="mx-auto max-w-3xl px-4 pt-6 sm:px-6">
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink href="/">Home</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink href="/events">Events</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{e.title}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </nav>

        {/* How to get in — tickets, the organiser, or the door */}
        {isPast ? (
          <div className="mx-auto mt-6 max-w-3xl px-4 sm:px-6">
            <div className="rounded-lg border border-brand-gold/30 bg-brand-gold/10 px-4 py-4">
              <p className="font-medium text-foreground">This event was on {longDate(lastDay)}.</p>
              <p className="mt-1 text-sm text-muted-foreground">Here is what is on in Ubud now.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/ubud-events-this-week" className={nowPill}>
                  This week in Ubud
                </Link>
                <Link href="/ubud-tonight" className={nowPill}>
                  Tonight
                </Link>
                {nowLinks.map((h) => (
                  <Link key={h.slug} href={`/${h.slug}`} className={nowPill}>
                    {h.title}
                  </Link>
                ))}
              </div>
              <p className="mt-5 text-sm text-foreground">
                Get a short list for the next seven days by email now, then a new one every Wednesday. Free.
              </p>
              <NewsletterSignup source="event_past" cta="Send my list" className="mt-2 sm:max-w-sm" />
            </div>
          </div>
        ) : (
          <>
            <HowToGetIn event={e} />
            <InterestButton eventId={e.id} initialCount={interestCount} />
            <AfterTapOffer />
          </>
        )}
        <OutboundClickBeacon eventId={e.id} hrefs={trackedHrefs} />
        <p className="mx-auto mt-3 max-w-3xl px-4 text-sm text-muted-foreground sm:px-6">
          {startsWhen === "tonight" ? "Making a night of it? " : null}
          <Link href="/deals" className="font-medium text-brand-deep-green underline underline-offset-4">
            {DEALS_LINK[startsWhen]}
          </Link>
        </p>

        {/* Inline ticket CTA (desktop) */}
        {!isPast && e.external_ticket_url && isSafeUrl(e.external_ticket_url) && (
          <div className="mx-auto mt-4 hidden max-w-3xl px-4 sm:px-6 md:block">
            <Button asChild size="lg">
              <a href={e.external_ticket_url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-2 h-4 w-4" />
                Get Tickets
              </a>
            </Button>
          </div>
        )}

        {/* Description */}
        <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
          <MarkdownContent content={e.description} />
        </div>

        {/* Weekly email, one compact line just below the description: asked once the reader knows what
            the event is, not before. An event that is over asks in its panel at the top instead. */}
        {isPast ? (
          <div className="mb-10" />
        ) : (
          <div className="mx-auto mb-10 mt-8 max-w-3xl space-y-6 px-4 sm:px-6">
            <AlsoOnThatDay event={eRolled} listings={listings} />
            <div className="flex flex-col gap-3 rounded-lg border border-brand-gold/20 bg-brand-gold/5 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium text-foreground">Planning your week in Ubud?</p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Get a short list for the next seven days by email now, then a new one every Wednesday. Free.
                </p>
              </div>
              <div className="w-full sm:max-w-sm">
                <NewsletterSignup source="event" cta="Send my list" />
              </div>
            </div>
          </div>
        )}

        {/* Facilitator card (renders nothing if no linked story) */}
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <FacilitatorCard organizerName={e.organizer_name} />
        </div>

        {/* Location section (map + venue details) */}
        <section className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
          <h2 className="font-serif text-2xl font-semibold text-brand-deep-green">
            Location
          </h2>

          {e.venue_name && (
            <div className="mt-3 text-foreground">
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-brand-gold" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium break-words">{e.venue_name}</p>
                  {hubsForVenue(e.venue_name).slice(0, 1).map((h) => (
                    <Link key={h.slug} href={`/${h.slug}`} className="mt-1 inline-block text-sm text-primary hover:underline">
                      More at {e.venue_name}
                    </Link>
                  ))}
                  {e.venue_address && (
                    <p className="text-sm text-muted-foreground break-words">{e.venue_address}</p>
                  )}
                  {e.venue_map_url && isSafeUrl(e.venue_map_url) && (
                    <a
                      href={e.venue_map_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-block text-sm text-primary hover:underline"
                    >
                      View on Google Maps
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="mt-5">
            <EventMap event={e} />
          </div>
        </section>

        {/* Organizer info */}
        {e.organizer_name && (
          <div className="mx-auto max-w-3xl border-t px-4 py-6 sm:px-6">
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <User className="h-4 w-4" />
              <span>
                Organized by{" "}
                <strong className="text-foreground">{e.organizer_name}</strong>
              </span>
              {e.organizer_instagram && (
                <a
                  href={`https://instagram.com/${e.organizer_instagram.replace("@", "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  {e.organizer_instagram}
                </a>
              )}
            </div>
          </div>
        )}

        {/* Share + add to calendar */}
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-4 border-t px-4 py-8 sm:px-6">
          <ShareButtons title={e.title} url={eventUrl} />
          <AddToCalendarButton event={e} />
        </div>

        {/* Deals: this venue's own first, then others (most Google visitors land on an event page) */}
        <div className="mx-auto max-w-3xl px-4 pb-8 sm:px-6">
          <WeeklyDeals pageSlug={e.slug} venueNames={e.venue_name ? [e.venue_name] : []} />
        </div>

        {/* Sticky mobile ticket CTA */}
        {!isPast && e.external_ticket_url && isSafeUrl(e.external_ticket_url) && (
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-brand-gold/20 bg-background/95 px-4 py-3 backdrop-blur-sm md:hidden">
            <Button asChild className="w-full" size="lg">
              <a href={e.external_ticket_url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-2 h-4 w-4" />
                Get Tickets
              </a>
            </Button>
          </div>
        )}

        {/* Related Events */}
        {related.length > 0 && (
          <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
            <h2 className="font-serif text-2xl font-bold text-brand-deep-green">
              More like this
            </h2>
            <div className="mt-8 grid grid-cols-1 gap-3 md:grid-cols-2">
              {related.map((relatedEvent) => (
                <EventCard key={relatedEvent.id} event={relatedEvent} />
              ))}
            </div>
          </section>
        )}
      </article>
      <MentionedInGuides refKind="event" refSlug={e.slug} />
    </>
  );
}
