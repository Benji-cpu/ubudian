import { GREEN, GOLD, CHARCOAL, esc } from "@/lib/email/brand";
import { daysUnknown, formatDays, formatIdr, formatWeekdays } from "@/lib/specials";
import { dealImageUrl, fromTheVenue, redemptionLine, venuePath } from "@/lib/specials/deal-page";
import { cleanLabel, clip } from "@/lib/email/weekly-text";
import type { Special } from "@/types";

/** Where the deals live on the site. One constant, so a rename is one line. */
export const DEALS_PATH = "/deals";

/** How many deals one issue carries. */
export const WEEKLY_DEAL_LIMIT = 6;

/**
 * The deal's public source: the page the deal was found on (`source_url`),
 * then the venue's own site, its Instagram, its Maps listing. A deal with none
 * of them is never mailed (every deal we show needs a public source and a date).
 */
export function dealSourceUrl(
  special: Pick<Special, "source_url" | "website_url" | "instagram_handle" | "google_maps_url">
): string | null {
  if (special.source_url) return special.source_url;
  if (special.website_url) return special.website_url;
  const handle = special.instagram_handle?.replace(/^@/, "").trim();
  if (handle) return `https://www.instagram.com/${handle}/`;
  return special.google_maps_url || null;
}

/** Days from `fromDay` (0 = Sunday) until the deal next runs; 0 = today. */
function daysUntilNext(weekdays: number[], fromDay: number): number {
  if (weekdays.length === 0) return 0;
  return Math.min(...weekdays.map((d) => (d - fromDay + 7) % 7));
}

/** A generic happy hour, as opposed to something only this venue does. */
export function isPlainHappyHour(special: Pick<Special, "title">): boolean {
  return /happy\s*hour/i.test(special.title);
}

/** Runs on particular days (not every day) — the distinctive ones. */
function hasSetDays(special: Pick<Special, "weekdays">): boolean {
  const n = new Set(special.weekdays).size;
  return n > 0 && n < 7;
}

/** At most this many generic happy hours in one issue. */
export const MAX_HAPPY_HOURS = 2;

/**
 * The issue's deals, chosen to be worth opening:
 *  - sourced deals only, and never one whose days we don't know (we won't
 *    mail "Every day" for "days not stated");
 *  - one deal per venue, the venue's most distinctive;
 *  - deals on particular days first, spread across the week from the send
 *    day (one per day before a second on any day), then every-day deals, and
 *    at most MAX_HAPPY_HOURS plain happy hours, last;
 *  - rotated by `issueNumber`, so next week's issue leads with different ones.
 */
/** The "N% off" a deal's title states (0 if none): the tie-break between two deals of one venue. */
function percentOff(special: Pick<Special, "title">): number {
  const m = special.title.match(/(\d{1,3})\s*%\s*off/i);
  return m ? Number(m[1]) : 0;
}

/** Negative when `a` is the better pick for its venue: distinctive first, then the bigger stated saving, then by title so the choice never depends on row order. */
function betterForVenue(a: Special, b: Special, rank: (s: Special) => number): number {
  return rank(a) - rank(b) || percentOff(b) - percentOff(a) || a.title.localeCompare(b.title);
}

export function pickWeeklyDeals(
  specials: Special[],
  dayOfWeek: number,
  limit = WEEKLY_DEAL_LIMIT,
  issueNumber = 0,
  opener?: string | null
): Special[] {
  const rank = (s: Special) => (isPlainHappyHour(s) ? 2 : 0) + (hasSetDays(s) ? 0 : 1);
  // Look before the one-per-venue choice and rotation can lose the offer Komang wrote about.
  const eligible = specials.filter((s) => dealSourceUrl(s) !== null && !daysUnknown(s));
  const lead = openerDeal(eligible, opener);
  const leadKey = lead?.venue_name.trim().toLowerCase();
  const bestPerVenue = new Map<string, Special>();
  for (const s of eligible) {
    const key = s.venue_name.trim().toLowerCase();
    if (key === leadKey) continue;
    const held = bestPerVenue.get(key);
    if (!held || betterForVenue(s, held, rank) < 0) bestPerVenue.set(key, s);
  }
  const pool = [...bestPerVenue.values()].sort((a, b) => a.venue_name.localeCompare(b.venue_name));

  const happyHours = pool.filter(isPlainHappyHour);
  const others = pool.filter((s) => !isPlainHappyHour(s));
  const everyDay = others.filter((s) => !hasSetDays(s));

  // Particular-day deals, round-robin over how soon they next run.
  const byDay = new Map<number, Special[]>();
  for (const s of others.filter(hasSetDays)) {
    const d = daysUntilNext(s.weekdays, dayOfWeek);
    byDay.set(d, [...(byDay.get(d) ?? []), s]);
  }
  const spread: Special[] = [];
  const days = [...byDay.keys()].sort((a, b) => a - b);
  while (days.some((d) => (byDay.get(d) ?? []).length > 0)) {
    for (const d of days) {
      const next = byDay.get(d)!.shift();
      if (next) spread.push(next);
    }
  }

  const hh = happyHours
    .sort((a, b) => Number(hasSetDays(b)) - Number(hasSetDays(a)) || a.venue_name.localeCompare(b.venue_name))
    .slice(0, lead && isPlainHappyHour(lead) ? MAX_HAPPY_HOURS - 1 : MAX_HAPPY_HOURS);
  // Each issue starts `limit` further down the list, so consecutive issues
  // don't repeat the same deals (issue 0 = 7 Oct 2026).
  const rotated = rotate([...spread, ...everyDay, ...hh], issueNumber * limit);
  return (lead ? [lead, ...rotated] : rotated).slice(0, limit);
}

function rotate<T>(items: T[], by: number): T[] {
  if (items.length === 0) return items;
  const k = ((by % items.length) + items.length) % items.length;
  return [...items.slice(k), ...items.slice(0, k)];
}

/** Weekly issues since the first deals issue (Wed 7 Oct 2026 = 0). */
export function issueNumberFor(dateStr: string): number {
  const days = (Date.parse(`${dateStr}T00:00:00Z`) - Date.parse("2026-10-07T00:00:00Z")) / 86_400_000;
  return Math.max(0, Math.floor((days + 3) / 7));
}

/**
 * The description, unless it only restates the title or where we found it
 * ("Happy hour (Finn's guide, 24 Aug 2026).") — the Source link covers that.
 */
export function dealBlurb(special: Pick<Special, "title" | "description">): string | null {
  const desc = special.description?.trim();
  if (!desc) return null;
  const core = desc.replace(/\([^)]*\)/g, "").replace(/[.\s]+$/, "").trim();
  if (core.length < 25 || core.toLowerCase() === special.title.trim().toLowerCase()) return null;
  // A trailing "(Honeycombers, 5 Jan 2026)" is our note on where we found it, not the reader's.
  return plainDealText(desc.replace(/\s*\([^)]*\)\s*(?=[.\s]*$)/, "").trim());
}

/** 17:00 → "5 PM", 17:30 → "5:30 PM": the same 12-hour style the events use. */
function time12(t: string): string {
  const [h, m] = t.slice(0, 5).split(":");
  const hour = parseInt(h, 10);
  const h12 = hour % 12 || 12;
  return `${m === "00" ? h12 : `${h12}:${m}`} ${hour >= 12 ? "PM" : "AM"}`;
}

/**
 * Venue-written deal text in the email's own plain style: "35k++" and "Rp110K++" lose the "++"
 * (the note under the deals says Bali prices often add tax and service), "Rp110K" reads "IDR 110k"
 * like the price line, and "10:00–14:00" reads "10 AM – 2 PM" like the hours line.
 */
export function plainDealText(text: string): string {
  return text
    .replace(/(\d[\d.,]*\s?[kK]?)\+\+/g, "$1")
    .replace(/\bRp\.?\s?(\d[\d.,]*)\s?[kK]\b/g, "IDR $1k")
    .replace(/\b(\d{1,2}):(\d{2})\s?[–-]\s?(\d{1,2}):(\d{2})\b/g, (_m, h1, m1, h2, m2) => `${time12(`${h1.padStart(2, "0")}:${m1}`)} – ${time12(`${h2.padStart(2, "0")}:${m2}`)}`);
}

/** "5–7 PM"-style hours for the email; the site's 24-hour `formatHours` stays on /deals. */
function emailHours(start: string | null, end: string | null): string | null {
  if (start && end) return `${time12(start)} – ${time12(end)}`;
  if (start) return `from ${time12(start)}`;
  if (end) return `until ${time12(end)}`;
  return null;
}

/** The inbox preview line: the first two deals, then the event count. */
export function buildPreheader(deals: Special[], eventCount: number, opener?: string | null): string {
  const lead = openerDeal(deals, opener);
  const ordered = lead ? [lead, ...deals.filter((d) => d !== lead)] : deals;
  const full = preheaderFor(ordered.slice(0, 2), eventCount);
  // Inboxes show ~100–140 characters; drop the second deal rather than cut mid-word.
  return full.length <= 140 ? full : preheaderFor(ordered.slice(0, 1), eventCount);
}

/** "MONDAY | Curry Cure" -> "Curry Cure": the days are shown on their own, so a venue's day label only reads as shouting in an email. */
export function dealTitle(special: Pick<Special, "title">): string {
  const t = special.title.replace(/^\s*(?:mon|tues|wednes|thurs|fri|satur|sun)day\s*\|\s*/i, "").trim();
  return cleanLabel(plainDealText(t || special.title));
}

const DAY_IN_TITLE = /\b(mon|tues|wednes|thurs|fri|satur|sun)day\b/i;

function preheaderFor(deals: Special[], eventCount: number): string {
  const parts = deals.map((d) => {
    const label = formatWeekdays(d.weekdays);
    const soft = /^(Weekdays|Weekends)$/.test(label) ? label.toLowerCase() : label;
    // "Sunday cookout … on Sun" says it twice; "Sun, Tue" reads as "Sun and Tue".
    const days = hasSetDays(d) && !DAY_IN_TITLE.test(dealTitle(d)) ? ` on ${soft.replace(/, ([^,]+)$/, " and $1")}` : "";
    return `${dealTitle(d)} at ${venueLabel(d.venue_name, d.venue_area)}${days}`;
  });
  const events = eventCount > 0 ? `Plus ${eventCount} thing${eventCount === 1 ? "" : "s"} on in Ubud this week.` : "";
  if (parts.length === 0) return events;
  const deal = parts.join("; ").replace(/^./, (c) => c.toUpperCase());
  return [`${deal}.`, events].filter(Boolean).join(" ");
}

/** "Chai of the Tiger (Tebesaya)" in area "Tebesaya" would print the area twice. */
function venueLabel(name: string, area: string | null): string {
  return name.replace(/\s*\(([^)]*)\)\s*$/, (m, inner: string) => (area && inner.trim().toLowerCase() === area.trim().toLowerCase() ? "" : m));
}

export { clip };

/** The "This week's deals" rows for the weekly email. Empty string when none. */
export function buildDealsBlockHtml(
  deals: Special[],
  siteUrl: string,
  opts: { heading?: string; showAllLink?: boolean } = {}
): string {
  if (deals.length === 0) return "";
  const { heading = "This week's deals", showAllLink = true } = opts;

  const rows = deals
    .map((s) => {
      const where = [venueLabel(s.venue_name, s.venue_area), s.venue_area].filter(Boolean).map((v) => esc(v as string)).join(" · ");
      // A "50% off" deal with one price chip ("IDR 21k") reads as the price of everything in it: leave it to the description.
      const showPrice = !/\d\s?%\s?off/i.test(s.title);
      const when = [formatDays(s), emailHours(s.start_time, s.end_time), showPrice ? formatIdr(s.price_idr) : null]
        .filter(Boolean)
        .join(" · ");
      const blurb = clip(dealBlurb(s) ?? "", 160);
      const desc = blurb
        ? `<p style="margin:6px 0 0;font-size:13px;line-height:1.5;color:${CHARCOAL};font-family:Georgia,serif;">${esc(blurb)}</p>`
        : "";
      // The title opens the venue's own page (how to claim, the map, its other deals), which is also where views are counted.
      const path = venuePath(s.venue_name);
      const title = path
        ? `<a href="${siteUrl}${path}" style="color:${GREEN};text-decoration:none;">${esc(dealTitle(s))}</a>`
        : esc(dealTitle(s));
      // A small thumbnail (64px, one small file) when the deal has a photo; nothing is reserved when it has none.
      const img = emailDealImage(s);
      const thumb = img
        ? `<td width="64" valign="top" style="padding-right:14px;"><img src="${esc(img)}" width="64" height="64" alt="" style="display:block;width:64px;height:64px;border-radius:6px;object-fit:cover;"></td>`
        : "";
      return `
  <tr><td style="padding:14px 32px;border-top:1px solid ${GOLD}22;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>${thumb}<td valign="top">
    <p style="margin:0;font-size:17px;color:${GREEN};font-family:Georgia,serif;font-weight:500;">${title}</p>
    <p style="margin:4px 0 0;font-size:13px;color:${CHARCOAL}aa;font-family:Georgia,serif;">${where}${when ? ` · ${esc(when)}` : ""}</p>
    ${desc}
    </td></tr></table>
  </td></tr>`;
    })
    .join("");

  // Said once for every deal, and only when a price is on the page: Bali menu prices often add tax and service.
  const showsPrice = deals.some((s) => s.price_idr != null || /\bIDR\b|\d\s?k\b/i.test(`${s.title} ${s.description ?? ""}`));
  const priceNote = showsPrice
    ? `
  <tr><td style="padding:6px 32px 0;">
    <p style="margin:0;font-size:12px;color:${CHARCOAL}88;font-family:Georgia,serif;">Restaurant prices in Bali often add tax and service on top.</p>
  </td></tr>`
    : "";

  return `
  <tr><td style="padding:22px 32px 4px;">
    <p style="margin:0;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${GOLD};font-family:Georgia,serif;">${heading}</p>
  </td></tr>
  ${rows}${priceNote}${
    showAllLink
      ? `
  <tr><td style="padding:10px 32px 4px;">
    <a href="${siteUrl}${DEALS_PATH}" style="font-size:14px;color:${GREEN};font-family:Georgia,serif;">See all deals →</a>
  </td></tr>`
      : ""
  }`;
}


// ---------------------------------------------------------------------------
// Subject, deal of the week and the fallback opener: all built from the issue's own data.
// ---------------------------------------------------------------------------

const FILLER = /^(with|when|for|on|at|after|if|and|to|of|from|every|each|per|any|your|a|an|the|\d.*)$/i;

/** The free thing a deal gives ("free dessert"), from its title then its description; null when it gives nothing free. */
export function freeItem(special: Pick<Special, "title" | "description">): string | null {
  for (const text of [dealTitle(special), plainDealText(special.description ?? "")]) {
    const m = text.match(/\bfree\s+([a-z'][a-z' -]*)/i);
    if (!m) continue;
    const kept: string[] = [];
    for (const w of m[1].trim().split(/\s+/).slice(0, 3)) {
      if (FILLER.test(w)) break;
      kept.push(w.toLowerCase());
    }
    const noun = kept.join(" ");
    if (noun && !/^(wi-?fi)$/.test(noun)) return `free ${noun}`;
  }
  return null;
}

/** How strong a deal's headline is: a free item beats any percentage; then the bigger percentage or stated saving. */
function dealStrength(s: Special): number {
  const free = freeItem(s) ? 1000 : 0;
  const stated = s.price_idr != null && s.normal_price_idr ? Math.round((1 - s.price_idr / s.normal_price_idr) * 100) : 0;
  return free + Math.max(percentOff(s), stated > 0 && stated < 100 ? stated : 0);
}

/** Match whole words, including possessives. Allow "Moksa" for "Moksa Ubud" and "Bam Bam" for a longer name. */
function openerDeal(deals: Special[], opener?: string | null): Special | null {
  if (!opener) return null;
  const words = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const note = ` ${words(opener)} `;
  let best: Special | null = null;
  let first = Infinity;
  let longest = 0;
  for (const deal of deals) {
    const name = words(deal.venue_name);
    const short = name.replace(/(?: (?:ubud|bali|restaurant|cafe|spa))+$/, "").split(" ").slice(0, 2).join(" ");
    for (const form of [name, short]) {
      if (!form || /^(the|a|ubud|bali)$/.test(form)) continue;
      const at = note.indexOf(` ${form} `);
      if (at < 0 || at > first || (at === first && form.length < longest)) continue;
      if (best && at === first && form.length === longest && dealStrength(deal) <= dealStrength(best)) continue;
      best = deal;
      first = at;
      longest = form.length;
    }
  }
  return best;
}

/**
 * Follow the written opener, else the strongest live deal of the issue (a free item, else the highest percentage or stated saving).
 * Deals the venue itself confirmed (source form / admin / whatsapp) come first: only the venue-confirmed
 * ones back "Show this email at ...". Null when none has a headline at all.
 */
export function pickDealOfTheWeek(deals: Special[], opener?: string | null): Special | null {
  const named = openerDeal(deals, opener);
  if (named) return named;
  const strongest = (pool: Special[]) => {
    let best: Special | null = null;
    for (const s of pool) {
      if (dealStrength(s) > 0 && (!best || dealStrength(s) > dealStrength(best))) best = s;
    }
    return best;
  };
  return strongest(deals.filter(fromTheVenue)) ?? strongest(deals);
}

/** "free dessert", "30% off spa": the short offer line for a deal, or null when its title has no clear one. */
export function offerPhrase(s: Pick<Special, "title" | "description">): string | null {
  const free = freeItem(s);
  if (free) return free;
  const m = dealTitle(s).match(/(\d{1,3})\s*%\s*off(?:\s+(?:all\s+|any\s+|your\s+|a\s+|an\s+|the\s+)?([a-z]+(?:\s[a-z]+)?))?/i);
  if (!m) return null;
  const noun: string[] = [];
  for (const w of (m[2] ?? "").split(/\s+/).filter(Boolean)) {
    if (FILLER.test(w) || /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i.test(w)) break;
    noun.push(w.toLowerCase());
  }
  return `${m[1]}% off${noun.length > 0 ? ` ${noun.join(" ")}` : ""}`;
}

export const SUBJECT_MAX = 50;
export const FALLBACK_SUBJECT_DEALS = "This week in Ubud: deals and what's on";
export const FALLBACK_SUBJECT_PLAIN = "This week in Ubud";

/**
 * The issue's subject: "Free dessert at Moksa, and 5 more deals", led by the deal of the week so subject,
 * preheader and deal box tell one story; else the count plus the best offers that fit in 50 characters. Only what the deals themselves say; no exclamation marks.
 * The old fixed subject when there are no deals, or none states a clear offer.
 */
export function buildWeeklySubject(deals: Special[], opener?: string | null): string {
  if (deals.length === 0) return FALLBACK_SUBJECT_PLAIN;
  const count = deals.length === 1 ? "1 Ubud deal" : `${deals.length} Ubud deals`;
  // One lead across subject, preheader and deal box (critic, W49 and W50): the deal of the week first.
  const named = openerDeal(deals, opener);
  const lead = named ?? pickDealOfTheWeek(deals);
  const leadOffer = lead ? offerPhrase(lead) ?? (named ? dealTitle(named) : null) : null;
  if (lead && leadOffer) {
    const offer = leadOffer.replace(/^./, (c) => c.toUpperCase());
    const venue = venueLabel(lead.venue_name, lead.venue_area);
    const at = `${offer} at ${venue}`;
    const more = deals.length - 1;
    const lines = [more > 0 ? `${at}, and ${more} more deal${more === 1 ? "" : "s"}` : at, at];
    if (named) lines.push(`This week at ${venue}`, venue);
    lines.push(`${count}: ${leadOffer}`);
    for (const line of lines) {
      if (line.length <= SUBJECT_MAX) return line;
    }
    if (named) return FALLBACK_SUBJECT_DEALS;
  }
  const offers: string[] = [];
  for (const d of [...deals].sort((a, b) => dealStrength(b) - dealStrength(a))) {
    const o = offerPhrase(d);
    if (o && !offers.includes(o)) offers.push(o);
  }
  for (let n = Math.min(2, offers.length); n >= 1; n--) {
    const line = `${count}: ${offers.slice(0, n).join(", ")}`;
    if (line.length <= SUBJECT_MAX) return line;
  }
  return FALLBACK_SUBJECT_DEALS;
}

/** A factual opener built from the data, for the weeks no one has written one: "Moksa: Free dessert with every main, and 5 more deals are below." */
export function fallbackOpener(deals: Special[], eventCount: number): string {
  const lead = pickDealOfTheWeek(deals) ?? deals[0];
  if (!lead) return eventCount > 0 ? `${eventCount} thing${eventCount === 1 ? " is" : "s are"} on in Ubud this week.` : "";
  const more = deals.length - 1;
  const title = dealTitle(lead).replace(/[.!\s]+$/, "");
  const tail = more > 0 ? `, and ${more} more deal${more === 1 ? " is" : "s are"} below` : "";
  return `${venueLabel(lead.venue_name, lead.venue_area)}: ${title}${tail}.`;
}

/**
 * How to claim the Deal of the week. "Show this email at <venue>" only for a deal the venue itself confirmed;
 * the deal's own code or mention line (its description says so) for any deal. Nothing when neither applies:
 * we never promise a venue honours a deal it has not heard of.
 */
export function redeemLines(s: Special): string[] {
  const own = redemptionLine(s.description);
  return [
    ...(fromTheVenue(s) ? [`Show this email at ${venueLabel(s.venue_name, s.venue_area)}.`] : []),
    ...(own && !/…|\.{3,}/.test(own) ? [plainDealText(own)] : []),
  ];
}

/** The deal's photo for an email, or null: only https, never an unsafe URL. */
export function emailDealImage(s: Pick<Special, "image_url">): string | null {
  return dealImageUrl(s);
}
