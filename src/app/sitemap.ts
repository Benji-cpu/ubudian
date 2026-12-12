import { MetadataRoute } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { SITE_URL } from "@/lib/constants";
import { HUBS } from "@/lib/hubs";
import { getSiteSettings } from "@/lib/site-settings";
import { isPublicListing } from "@/lib/events/listing-checks";
import { getLiveSpecials } from "@/lib/specials/queries";
import { newestTime, venuePages } from "@/lib/specials/deal-page";

/**
 * The sitemap must agree with `site_settings`. A flagged-off section renders
 * `notFound()`, so listing its URLs here submits soft 404s to Google — which is
 * exactly what was happening: with stories/tours/blog/newsletter switched off
 * in production, this file was still advertising ~17 URLs that served an empty
 * shell under a rich <title> and <meta description>. That matters more here
 * than in most apps, because the events directory *is* the distribution
 * strategy; poisoning the sitemap undercuts the one thing that works.
 */
// Rebuilt at most once an hour. Without this the sitemap would be built once
// at deploy time (it reads no cookies), and before 13 Nov 2026 it was built on
// every crawler request.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = createAdminClient();
  const settings = await getSiteSettings();

  const [
    eventsRes,
    guidesRes,
    practitionersRes,
    placesRes,
    partnersRes,
    liveDeals,
  ] = await Promise.all([
    supabase
      .from("events")
      .select("slug, updated_at, venue_name, external_ticket_url, organizer_contact, organizer_instagram, moderation_reason")
      .eq("status", "approved"),
    supabase
      .from("guides")
      .select("slug, updated_at")
      .eq("status", "published"),
    supabase
      .from("practitioners")
      .select("slug, updated_at")
      .eq("is_active", true),
    supabase
      .from("places")
      .select("slug, updated_at")
      .eq("is_published", true),
    supabase
      .from("partners")
      .select("slug, updated_at")
      .eq("is_active", true),
    getLiveSpecials(),
  ]);

  const publicEvents = (eventsRes.data ?? []).filter(isPublicListing);
  const dealVenues = venuePages(liveDeals);

  // Real dates, not "now": the listing pages changed when their newest listing
  // did; the deal pages when a live deal was last edited or checked. Left out
  // (rather than guessed) when the read came back empty.
  const listingsChanged = newestTime(publicEvents.map((e) => e.updated_at));
  const dealsChanged = newestTime(dealVenues.map((v) => v.lastModified));

  const staticPages: MetadataRoute.Sitemap = [
    { url: SITE_URL, changeFrequency: "daily", priority: 1.0 },
    { url: `${SITE_URL}/events`, lastModified: listingsChanged, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/ubud-tonight`, lastModified: listingsChanged, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/ubud-events-this-week`, lastModified: listingsChanged, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/ubud-this-weekend`, lastModified: listingsChanged, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/deals`, lastModified: dealsChanged, changeFrequency: "daily", priority: 0.9 },
    // Its live numbers include the deals count, so it changes when a deal does.
    { url: `${SITE_URL}/for-venues`, lastModified: dealsChanged, changeFrequency: "weekly", priority: 0.6 },
    ...HUBS.map((h) => ({
      url: `${SITE_URL}/${h.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    // The retreat product and the quiz were both missing entirely. /retreats
    // is the highest-value conversion surface on the site; the five archetype
    // result pages are static and built to be shared.
    { url: `${SITE_URL}/retreats`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/quiz`, changeFrequency: "monthly", priority: 0.7 },
    ...(settings.guides_enabled
      ? [{ url: `${SITE_URL}/guides`, changeFrequency: "weekly" as const, priority: 0.8 }]
      : []),
    { url: `${SITE_URL}/practitioners`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/places`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/events/submit`, changeFrequency: "monthly", priority: 0.4 },
  ];

  const eventPages: MetadataRoute.Sitemap = publicEvents.map((e) => ({
    url: `${SITE_URL}/events/${e.slug}`,
    lastModified: e.updated_at,
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  // One page per venue with a live deal; a lapsed deal's page 404s, so it drops out here too.
  const dealPages: MetadataRoute.Sitemap = dealVenues.map((v) => ({
    url: `${SITE_URL}/deals/${v.slug}`,
    lastModified: v.lastModified,
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  const guidePages: MetadataRoute.Sitemap = (guidesRes.data ?? []).map((g) => ({
    url: `${SITE_URL}/guides/${g.slug}`,
    lastModified: g.updated_at,
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  const practitionerPages: MetadataRoute.Sitemap = (practitionersRes.data ?? []).map((p) => ({
    url: `${SITE_URL}/practitioners/${p.slug}`,
    lastModified: p.updated_at,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const placePages: MetadataRoute.Sitemap = (placesRes.data ?? []).map((p) => ({
    url: `${SITE_URL}/places/${p.slug}`,
    lastModified: p.updated_at,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const partnerPages: MetadataRoute.Sitemap = (partnersRes.data ?? []).map((p) => ({
    url: `${SITE_URL}/partners/${p.slug}`,
    lastModified: p.updated_at,
    changeFrequency: "monthly",
    priority: 0.5,
  }));

  return [
    ...staticPages,
    ...eventPages,
    ...dealPages,
    ...(settings.guides_enabled ? guidePages : []),
    ...practitionerPages,
    ...placePages,
    ...partnerPages,
  ];
}
