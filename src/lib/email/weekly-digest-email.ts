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

const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * One plain line on what an event is, so a title like "Contact Class with Sima" isn't a mystery.
 * Empty when the text only repeats the title (it then adds nothing).
 */
export function eventBlurb(e: Pick<Event, "title" | "short_description" | "description">): string {
  for (const source of [e.short_description, e.description]) {
    const text = (source ?? "").replace(/\s+/g, " ").trim();
    if (!text) continue;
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
 * With `deals`, the issue opens on this week's deals and the events follow
 * under "What's on".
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
  /** Komang's hand-written opener for the week (digests/opener-<date>.txt). Absent = a factual line built from the deals. */
  opener?: string | null;
}): string {
  const { archetype, events: allEvents, siteUrl, unsubUrl, weekLabel, deals = [], picks = [], opener = null } = opts;
  const pickIds = new Set(picks.map((p) => p.event.id));
  // With picks, the rest of the list is a short "Also on" so the email doesn't grow.
  const events = picks.length > 0 ? allEvents.filter((e) => !pickIds.has(e.id)).slice(0, ALSO_ON_LIMIT) : allEvents;
  const withDeals = deals.length > 0;
  const a = archetype ? ARCHETYPES[archetype] : null;

  const written = cleanOpener(opener ?? "");
  const eventTotal = picks.length + events.length;
  const introText = written
    ? written
    : withDeals
      ? fallbackOpener(deals, eventTotal) || "What's on in Ubud this week."
      : a
        ? `Picked for ${a.name}: what's moving in the valley this week.`
        : `What's moving in the valley this week.`;
  const introHtml = esc(introText).replace(/\n{2,}/g, "</p><p style=\"margin:10px 0 0;font-size:15px;line-height:1.6;color:" + CHARCOAL + ";font-family:Georgia,serif;\">").replace(/\n/g, "<br>");
  const signoff = written
    ? `<p style="margin:8px 0 0;font-size:14px;color:${CHARCOAL}aa;font-family:Georgia,serif;font-style:italic;">Komang</p>`
    : "";

  // Deal of the week: the opener’s deal or the strongest one, with how to claim it; the rest follow as "More deals".
  const star = withDeals ? pickDealOfTheWeek(deals, written) : null;
  const restDeals = star ? deals.filter((d) => d.id !== star.id) : deals;
  const starHtml = star ? dealOfTheWeekHtml(star, siteUrl) : "";
  const forwardHtml = star ? forwardAskHtml(siteUrl, star) : "";
  const heading = (text: string) => `
  <tr><td style="padding:22px 32px 4px;">
    <p style="margin:0;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${GOLD};font-family:Georgia,serif;">${text}</p>
  </td></tr>`;
  const picksHeading = picks.length > 0 ? heading("This week's picks") : "";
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

  const preheader = withDeals ? buildPreheader(deals, eventTotal, written) : "";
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
  ${starHtml}
  ${forwardHtml}
  ${buildDealsBlockHtml(restDeals, siteUrl, { heading: star ? "More deals this week" : "This week's deals", showAllLink: false })}
  ${picksHeading}
  ${pickRows}
  ${eventsHeading}
  ${rows}
  <tr><td style="padding:24px 32px 8px;">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      ${withDeals ? `${button(`${siteUrl}/deals`, "See all deals", true)}<td width="10"></td>${button(`${siteUrl}/events`, "See all events", false)}` : button(`${siteUrl}/events`, "See all events", true)}
    </tr></table>
  </td></tr>
  <tr><td style="padding:12px 32px 22px;">
    <p style="margin:0;font-size:14px;line-height:1.6;color:${CHARCOAL};font-family:Georgia,serif;">
      ${withDeals ? "Reply and tell me which deal you used. I read every answer." : "Reply and tell me what you went to. I read every answer."}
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

/** The forward ask, directly under the Deal of the week: share the offer and its venue page. */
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
