import { GREEN, GOLD, CREAM, CHARCOAL, esc, fmtEmailDate, emailFooter } from "@/lib/email/brand";
import { cleanOpener } from "@/lib/email/weekly-opener";
import { cleanLabel, clip } from "@/lib/email/weekly-text";
import { ARCHETYPES } from "@/lib/quiz-data";
import { formatEventTime } from "@/lib/utils";
import {
  buildDealsBlockHtml,
  buildPreheader,
  dealBlurb,
  dealTitle,
  emailDealImage,
  fallbackOpener,
  pickDealOfTheWeek,
  redeemLines,
} from "@/lib/email/weekly-deals";
import { venuePath } from "@/lib/specials/deal-page";
import { formatDays, formatIdr } from "@/lib/specials";
import type { ArchetypeId, Event, Special } from "@/types";

/** Events listed under "Also on this week" when the desk has picks. */
const ALSO_ON_LIMIT = 3;

/** Subject lines stay readable in a phone's inbox list. */
const EVENT_SUBJECT_MAX = 55;
export const FALLBACK_SUBJECT_EVENTS = "What's on in Ubud this week";

/** "ABUELA LUNA" -> "Abuela Luna": a listing's capitals read as shouting in a subject line. */
function calmCaps(text: string): string {
  if (/[a-z]/.test(text)) return text;
  return text.toLowerCase().replace(/(^|[\s(&-])(\p{L})/gu, (_m, before: string, letter: string) => before + letter.toUpperCase());
}

/**
 * The part of an event's title that says most in little room. The whole title when it fits; else the name before a
 * colon ("New Year Maha Kirtan: A Night of ..."); else its longest part ("ABUELA LUNA - Full Moon Ecstatic Cacao
 * Ceremony" -> "Full Moon Ecstatic Cacao Ceremony"). Empty when nothing fits.
 */
export function shortEventTitle(title: string, max: number): string {
  const full = eventEmailTitle(title);
  if (full.length <= max && !/\s[|–—-]\s/.test(full)) return calmCaps(full);
  const head = nameBeforeColon(full);
  if (head && head.length <= max) return calmCaps(head);
  const parts = full.split(/\s[|–—-]\s|:\s/).map((p) => p.trim()).filter((p) => p.length >= 6 && p.length <= max);
  const longest = parts.sort((a, b) => b.length - a.length)[0];
  return longest ? calmCaps(longest) : "";
}

/** "New Year Maha Kirtan: A Night of ..." -> "New Year Maha Kirtan". Null for a head too short to mean much ("I Baluan"). */
function nameBeforeColon(title: string): string | null {
  const head = title.split(/:\s/, 1)[0].trim();
  return head.length >= 15 && head.length < title.length && !/\s[|–—-]\s/.test(head) ? head : null;
}

/** Where the note names this event, and in which words. */
function mention(note: string, event: Event): { at: number; text: string } | null {
  const title = eventEmailTitle(event.title);
  for (const name of [title, nameBeforeColon(title), shortEventTitle(title, 80)]) {
    if (!name || name.length < 10) continue;
    const at = note.toLowerCase().indexOf(name.toLowerCase());
    if (at >= 0) return { at, text: note.slice(at, at + name.length) };
  }
  return null;
}

/** The week's events the opener names, in the order it names them: they lead the subject and are always listed. */
export function eventsNamedIn(opener: string | null | undefined, events: Event[]): Event[] {
  const note = cleanOpener(opener ?? "");
  if (!note) return [];
  const seen = new Set<number>();
  return events
    .map((event) => ({ event, at: mention(note, event)?.at ?? -1 }))
    .filter((m) => m.at >= 0)
    .sort((x, y) => x.at - y.at)
    .filter((m) => !seen.has(m.at) && seen.add(m.at))
    .map((m) => m.event);
}

/** "Full Moon Ecstatic Cacao Ceremony, and 7 more picks". The count is the desk's picks: the same for every reader. */
export function buildWeeklyEventsSubject(picks: { event: Event }[], named: Event[] = []): string {
  const lead = named[0] ?? picks[0]?.event;
  if (!lead) return FALLBACK_SUBJECT_EVENTS;
  const more = picks.filter((p) => p.event.id !== lead.id).length;
  const tails = more > 0 ? [`, and ${more} more pick${more === 1 ? "" : "s"}`, `, and ${more} more`, ""] : [" in Ubud this week", ""];
  for (const tail of tails) {
    const title = shortEventTitle(lead.title, EVENT_SUBJECT_MAX - tail.length);
    if (title) return `${title}${tail}`;
  }
  return FALLBACK_SUBJECT_EVENTS;
}

/** By day, then by start time; an event with no time goes last in its day. */
function byWhen(a: Event, b: Event): number {
  const key = (e: Event) => `${e.start_date ?? ""} ${e.start_time ?? "99"}`;
  return key(a).localeCompare(key(b));
}

/** The inbox preview line: two events the subject doesn't name, then the deals. */
function eventsPreheader(events: Event[], leadId: string | undefined, dealCount: number): string {
  const names = events
    .filter((e) => e.id !== leadId)
    .map((e) => shortEventTitle(e.title, 45))
    .filter(Boolean)
    .slice(0, 2);
  if (names.length === 0) return "";
  const deals = dealCount > 0 ? ` And ${dealCount} deal${dealCount === 1 ? "" : "s"} at the end.` : "";
  return `Also on: ${names.join("; ")}.${deals}`;
}

/** A factual opener for the weeks no one has written one. */
function eventsOpener(count: number, withDeals: boolean): string {
  if (count === 1) return `One thing on in Ubud this week.${withDeals ? " The deals are at the end." : ""}`;
  return `Here are ${count} things on in Ubud this week, listed by day.${withDeals ? " The deals are at the end." : ""}`;
}

/** "Cacao Ceremony. w/ Siti" and "Dance w/ Eduardo" read as "with" in an email: the abbreviation and the stray full stop are the listing's, not the reader's. */
/**
 * A pick's "why" line without any sentence that states a time ("Saturday 7.30pm, Rp 300K."):
 * the desk's times aren't confirmed, so the email promises a day only and the event page carries the time.
 */
export function pickLineWithoutTimes(why: string): string {
  const timey = /\b\d{1,2}(?:[:.]\d{2})?\s?(?:am|pm)\b|\bfrom\s+\d{1,2}\b|\b\d{1,2}:\d{2}\b/i;
  const kept = why.split(/(?<=[.!?])\s+/).filter((sentence) => !timey.test(sentence));
  return clip(kept.join(" ").trim(), why.length);
}

export function eventEmailTitle(title: string): string {
  return cleanLabel(title).replace(/\.\s+(?=w\/)/i, " ").replace(/\bw\/\s?/gi, "with ");
}

function plain(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * One plain line on what an event is, so a title like "Contact Class with Sima" isn't a mystery.
 * Empty when the text only repeats the title (it then adds nothing).
 */
export function eventBlurb(e: Pick<Event, "title" | "short_description" | "description">): string {
  for (const source of [e.short_description, e.description]) {
    const text = (source ?? "").replace(/\s+/g, " ").trim();
    // A pasted form ("Date : Saturday ... Time : ...") says nothing about the event, and its date may be stale.
    if (!text || /^(?:date|time|when|cost|price)\s*:/i.test(text)) continue;
    const line = clip(text, 140, true);
    const t = plain(e.title);
    const l = plain(line);
    if (l && l !== t && !t.startsWith(l) && !l.startsWith(t)) return line;
  }
  return "";
}

/**
 * "This week in Ubud" — the weekly email. Personalised via the
 * reader's archetype when they have one; otherwise it leads with the week itself.
 * Events lead (Ben, 23 Dec 2026): the desk's picks by date, a few more, then the deals.
 */
export function buildWeeklyDigestEmailHtml(opts: {
  archetype: ArchetypeId | null;
  events: Event[];
  siteUrl: string;
  unsubUrl: string;
  weekLabel: string;
  deals?: Special[];
  /** The events desk's picks for the week, each with a one-line why. Empty/absent = today's layout. */
  picks?: { event: Event; why: string }[];
  /** How many events follow the picks. Default 3: the weekly issue stays short. */
  alsoOnLimit?: number;
  /** Events the opener names (eventsNamedIn over the whole week): always listed, and linked in the note. */
  named?: Event[];
  /** Komang's hand-written opener for the week (digests/opener-<date>.txt). Absent = a factual line built from the events. */
  opener?: string | null;
}): string {
  const { archetype, events: allEvents, siteUrl, unsubUrl, weekLabel, deals = [], opener = null } = opts;
  const named = opts.named ?? [];
  const lead = named[0] ?? opts.picks?.[0]?.event;
  // Listed by date, the way a reader plans a week.
  const picks = [...(opts.picks ?? [])].sort((x, y) => byWhen(x.event, y.event));
  const pickIds = new Set(picks.map((p) => p.event.id));
  // With picks, the rest of the list is a short "Also on" so the email doesn't grow.
  const extra = named.filter((e) => !pickIds.has(e.id));
  const extraIds = new Set(extra.map((e) => e.id));
  const others = [...extra, ...allEvents.filter((e) => !pickIds.has(e.id) && !extraIds.has(e.id))];
  const events = others
    .slice(0, picks.length > 0 ? Math.max(opts.alsoOnLimit ?? ALSO_ON_LIMIT, extra.length) : Math.max(allEvents.length, extra.length))
    .sort(byWhen);
  const withDeals = deals.length > 0;
  const a = archetype ? ARCHETYPES[archetype] : null;

  const written = cleanOpener(opener ?? "");
  const listed = [...picks.map((p) => p.event), ...events];
  const introText = written
    ? written
    : listed.length > 0 && !a
      ? eventsOpener(listed.length, withDeals)
      : withDeals && listed.length === 0
      ? fallbackOpener(deals, 0) || "What's on in Ubud this week."
      : a
        ? `Picked for ${a.name}: what's moving in the valley this week.`
        : `What's moving in the valley this week.`;
  const introHtml = linkNamed(introText, named, siteUrl).replace(/\n{2,}/g, "</p><p style=\"margin:10px 0 0;font-size:15px;line-height:1.6;color:" + CHARCOAL + ";font-family:Georgia,serif;\">").replace(/\n/g, "<br>");
  const signoff = written
    ? `<p style="margin:8px 0 0;font-size:14px;color:${CHARCOAL}aa;font-family:Georgia,serif;font-style:italic;">Komang</p>`
    : "";

  // Deal of the week: the opener’s deal or the strongest one, with how to claim it; the rest follow as "More deals".
  const star = withDeals ? pickDealOfTheWeek(deals, written) : null;
  const restDeals = star ? deals.filter((d) => d.id !== star.id) : deals;
  const starHtml = star ? dealOfTheWeekHtml(star, siteUrl) : "";
  const forwardHtml = listed.length > 0 ? forwardWeekHtml(siteUrl) : star ? forwardAskHtml(siteUrl, star) : "";
  const heading = (text: string) => `
  <tr><td style="padding:22px 32px 4px;">
    <p style="margin:0;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${GOLD};font-family:Georgia,serif;">${text}</p>
  </td></tr>`;
  const picksHeading =
    picks.length > 0
      ? `${heading("This week's picks")}
  <tr><td style="padding:0 32px 8px;">
    <p style="margin:0;font-size:13px;color:${CHARCOAL}aa;font-family:Georgia,serif;">Tap an event for its time and price.</p>
  </td></tr>`
      : "";
  const eventsHeading =
    events.length > 0 && (withDeals || picks.length > 0) ? heading(picks.length > 0 ? "Also on this week" : "What's on") : "";

  // Picks promise a day only: the desk's times aren't confirmed, so they stay on the event page.
  const eventRow = (e: Event, why?: string) => {
    const when = [fmtEmailDate(e.start_date), why ? null : formatEventTime(e.start_time, e.end_time)]
      .filter(Boolean)
      .join(" · ");
    const where = e.venue_name ? ` · ${esc(e.venue_name)}` : "";
    const line = (why ? pickLineWithoutTimes(why) : "") || eventBlurb(e);
    const lineHtml = line
      ? `
    <p style="margin:6px 0 0;font-size:13px;line-height:1.5;color:${CHARCOAL};font-family:Georgia,serif;">${esc(line)}</p>`
      : "";
    return `
  <tr><td style="padding:14px 32px;border-top:1px solid ${GOLD}22;">
    <a href="${siteUrl}/events/${e.slug}" style="text-decoration:none;">
      <p style="margin:0;font-size:17px;color:${GREEN};font-family:Georgia,serif;font-weight:500;">${esc(eventEmailTitle(e.title))}</p>
    </a>
    <p style="margin:4px 0 0;font-size:13px;color:${CHARCOAL}aa;font-family:Georgia,serif;">${esc(when)}${where}</p>${lineHtml}
  </td></tr>`;
  };
  const pickRows = picks.map((p) => eventRow(p.event, p.why)).join("");
  const rows = events.map((e) => eventRow(e)).join("");

  const preheader = eventsPreheader(listed, lead?.id, deals.length) || (withDeals ? buildPreheader(deals, listed.length, written) : "");
  const preheaderHtml = preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}</div>`
    : "";

  return `<!doctype html>
<html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>This week in Ubud</title>
</head><body style="margin:0;padding:0;background:${CREAM};">
${preheaderHtml}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CREAM};padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px;overflow:hidden;">
  <tr><td style="background:${GREEN};padding:28px 32px;">
    <p style="margin:0;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${GOLD};font-family:Georgia,serif;">${esc(weekLabel)}</p>
    <h1 style="margin:8px 0 0;font-size:24px;line-height:1.3;color:${CREAM};font-family:Georgia,serif;font-weight:500;">This week in Ubud</h1>
  </td></tr>
  <tr><td style="padding:20px 32px 6px;">
    <p style="margin:0;font-size:15px;line-height:1.6;color:${CHARCOAL};font-family:Georgia,serif;">${introHtml}</p>${signoff}
  </td></tr>
  ${picksHeading}
  ${pickRows}
  ${eventsHeading}
  ${rows}
  ${forwardHtml}
  ${starHtml}
  ${buildDealsBlockHtml(restDeals, siteUrl, { heading: star ? "More deals this week" : "This week's deals", showAllLink: false })}
  <tr><td style="padding:24px 32px 8px;">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      ${withDeals ? `${button(`${siteUrl}/events`, "See all events", true)}<td width="10"></td>${button(`${siteUrl}/deals`, "See all deals", false)}` : button(`${siteUrl}/events`, "See all events", true)}
    </tr></table>
  </td></tr>
  <tr><td style="padding:12px 32px 22px;">
    <p style="margin:0;font-size:14px;line-height:1.6;color:${CHARCOAL};font-family:Georgia,serif;">
      Reply and tell me what you went to. I read every answer.
    </p>
    <p style="margin:12px 0 0;font-size:14px;line-height:1.6;color:${CHARCOAL};font-family:Georgia,serif;">Komang, The Ubudian</p>
    <p style="margin:12px 0 0;font-size:12px;line-height:1.6;color:${CHARCOAL}99;font-family:Georgia,serif;">
      A friend can <a href="${siteUrl}/newsletter?src=email" style="color:${GREEN};">sign up here.</a>
    </p>
    <p style="margin:12px 0 0;font-size:13px;line-height:1.6;color:${CHARCOAL};font-family:Georgia,serif;">
      Run a venue in Ubud? <a href="https://theubudian.life/tonight/add?from=weekly-email" style="color:${GREEN};">List your deal, free.</a>
    </p>
  </td></tr>
  ${emailFooter(unsubUrl)}
</table>
</td></tr>
</table>
</body></html>`;
}


function button(href: string, label: string, primary: boolean): string {
  return primary
    ? `<td style="background:${GREEN};border-radius:6px;"><a href="${href}" style="display:inline-block;padding:12px 26px;font-size:14px;color:${CREAM};text-decoration:none;font-family:Georgia,serif;">${label}</a></td>`
    : `<td style="border:1px solid ${GREEN};border-radius:6px;"><a href="${href}" style="display:inline-block;padding:11px 22px;font-size:14px;color:${GREEN};text-decoration:none;font-family:Georgia,serif;">${label}</a></td>`;
}

/** The note as HTML, with the first mention of each named event linked to its page. */
function linkNamed(note: string, named: Event[], siteUrl: string): string {
  const spots = named
    .map((event) => ({ event, m: mention(note, event) }))
    .filter((x): x is { event: Event; m: { at: number; text: string } } => x.m !== null)
    .sort((x, y) => x.m.at - y.m.at);
  let html = "";
  let from = 0;
  for (const { event, m } of spots) {
    if (m.at < from) continue;
    html += `${esc(note.slice(from, m.at))}<a href="${siteUrl}/events/${event.slug}" style="color:${GREEN};">${esc(m.text)}</a>`;
    from = m.at + m.text.length;
  }
  return html + esc(note.slice(from));
}

/** The forward ask under the events: the week's list, which has its own sign-up. */
export function forwardWeekHtml(siteUrl: string): string {
  const wa = `https://wa.me/?text=${encodeURIComponent(`What's on in Ubud this week: ${siteUrl}/ubud-events-this-week?src=email`)}`;
  return `
  <tr><td style="padding:16px 32px 8px;border-top:1px solid ${GOLD}22;">
    <p style="margin:0;font-size:14px;line-height:1.6;color:${CHARCOAL};font-family:Georgia,serif;">
      Know someone in Ubud this week? Send them the list on <a href="${wa}" style="color:${GREEN};font-weight:bold;">WhatsApp.</a>
    </p>
  </td></tr>`;
}

/** The forward ask for a deals-only issue, directly under the Deal of the week: share the offer and its venue page. */
export function forwardAskHtml(siteUrl: string, deal: Special): string {
  const link = `${siteUrl}${venuePath(deal.venue_name) ?? "/deals"}`;
  const wa = `https://wa.me/?text=${encodeURIComponent(`${dealTitle(deal)} at ${deal.venue_name} ${link}`)}`;
  return `
  <tr><td style="padding:0 32px 8px;">
    <p style="margin:0;font-size:14px;line-height:1.6;color:${CHARCOAL};font-family:Georgia,serif;">
      Going together? Send this deal on <a href="${wa}" style="color:${GREEN};font-weight:bold;">WhatsApp.</a>
    </p>
  </td></tr>`;
}

/** The big block at the top: the issue's strongest deal, where to show the email and how to claim it. */
export function dealOfTheWeekHtml(s: Special, siteUrl: string): string {
  const img = emailDealImage(s);
  const photo = img
    ? `<img src="${esc(img)}" width="536" alt="" style="display:block;width:100%;max-width:536px;height:auto;max-height:240px;object-fit:cover;border-radius:6px;margin:0 0 14px;">`
    : "";
  const where = [s.venue_name, s.venue_area].filter(Boolean).map((v) => esc(v as string)).join(" · ");
  const when = [formatDays(s), formatIdr(s.price_idr)].filter(Boolean).join(" · ");
  const lines = redeemLines(s);
  const how = lines
    .map((line, i) => `<p style="margin:${i === 0 ? 0 : 4}px 0 0;font-size:15px;line-height:1.5;color:${GREEN};font-family:Georgia,serif;font-weight:bold;">${esc(line)}</p>`)
    .join("");
  // The blurb unless it only repeats the claim line shown below it.
  const rawBlurb = dealBlurb(s);
  const claim = lines.filter((l) => !l.startsWith("Show this email")).join(" ");
  const blurb = rawBlurb && !(claim && (claim.includes(rawBlurb) || rawBlurb.includes(claim))) ? clip(rawBlurb, 180) : null;
  const link = `${siteUrl}${venuePath(s.venue_name) ?? "/deals"}`;
  return `
  <tr><td style="padding:12px 32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CREAM};border:1px solid ${GOLD}66;border-radius:8px;"><tr><td style="padding:22px 22px 20px;">
      <p style="margin:0 0 10px;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${GOLD};font-family:Georgia,serif;">Deal of the week</p>
      ${photo}
      <a href="${link}" style="text-decoration:none;"><p style="margin:0;font-size:26px;line-height:1.25;color:${GREEN};font-family:Georgia,serif;font-weight:500;">${esc(dealTitle(s))}</p></a>
      <p style="margin:6px 0 0;font-size:15px;color:${CHARCOAL};font-family:Georgia,serif;">${where}${when ? ` · ${esc(when)}` : ""}</p>
      ${blurb ? `<p style="margin:8px 0 0;font-size:13px;line-height:1.5;color:${CHARCOAL};font-family:Georgia,serif;">${esc(blurb)}</p>` : ""}
      ${how ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid ${GOLD}44;">${how}</div>` : ""}
    </td></tr></table>
  </td></tr>`;
}
