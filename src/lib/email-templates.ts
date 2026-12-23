import { escapeHtml } from "@/lib/utils";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://theubudian.life";

const COLORS = {
  deepGreen: "#2C4A3E",
  gold: "#C9A84C",
  cream: "#FAF5EC",
  charcoal: "#2D2D2D",
};

function layout(body: string, unsubUrl?: string): string {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background-color:${COLORS.cream};font-family:'Source Sans 3',Arial,sans-serif;color:${COLORS.charcoal};">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:${COLORS.cream};">
    <tr>
      <td align="center" style="padding:24px 16px;">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
          <!-- Header -->
          <tr>
            <td style="background-color:${COLORS.deepGreen};padding:20px 24px;text-align:center;">
              <img src="${SITE_URL}/brand/logo-192.png" width="48" height="48" alt="" style="display:inline-block;vertical-align:middle;margin-right:10px;border:0;" />
              <span style="font-family:'Lora',Georgia,serif;font-size:22px;font-weight:700;color:${COLORS.gold};vertical-align:middle;">The Ubudian</span>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="background-color:#ffffff;padding:32px 24px;font-size:16px;line-height:1.6;">
              ${body}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:16px 24px;text-align:center;font-size:13px;color:#888;">
              <a href="${SITE_URL}" style="color:${COLORS.deepGreen};text-decoration:none;">theubudian.life</a>${
                unsubUrl
                  ? ` · <a href="${unsubUrl}" style="color:${COLORS.deepGreen};">Unsubscribe</a>`
                  : ""
              }
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

export function eventSubmissionConfirmation(eventName: string, autoApproved: boolean): string {
  const statusMessage = autoApproved
    ? `<p>It passed our automated check and is <strong>now live</strong> on our events page.</p>`
    : `<p>Our automated check couldn&rsquo;t run just now, so it will be checked and published overnight (Bali time) if it passes.</p>`;

  return layout(`
    <h2 style="margin:0 0 16px;font-family:'Lora',Georgia,serif;color:${COLORS.deepGreen};">Thanks for submitting!</h2>
    <p>We&rsquo;ve received your event: <strong>${escapeHtml(eventName)}</strong></p>
    ${statusMessage}
    <p style="margin-top:24px;font-size:14px;color:#666;">Have questions? Just reply to this email.</p>
  `);
}

export function eventApprovedNotification(eventName: string, slug: string): string {
  const eventUrl = `${SITE_URL}/events/${slug}`;

  return layout(`
    <h2 style="margin:0 0 16px;font-family:'Lora',Georgia,serif;color:${COLORS.deepGreen};">Your event is live!</h2>
    <p><strong>${escapeHtml(eventName)}</strong> has been approved and is now visible on The Ubudian.</p>
    <p style="margin-top:20px;">
      <a href="${eventUrl}" style="display:inline-block;padding:10px 24px;background-color:${COLORS.deepGreen};color:#ffffff;text-decoration:none;border-radius:4px;font-weight:600;">View Your Event</a>
    </p>
  `);
}

export function eventRejectedNotification(eventName: string, reason?: string): string {
  const reasonBlock = reason
    ? `<p style="margin-top:12px;padding:12px 16px;background-color:${COLORS.cream};border-radius:4px;font-size:14px;"><strong>Reason:</strong> ${escapeHtml(reason)}</p>`
    : "";

  return layout(`
    <h2 style="margin:0 0 16px;font-family:'Lora',Georgia,serif;color:${COLORS.deepGreen};">Event not approved</h2>
    <p>Unfortunately, <strong>${escapeHtml(eventName)}</strong> was not approved for listing on The Ubudian.</p>
    ${reasonBlock}
    <p style="margin-top:16px;">If you have questions or would like to resubmit, feel free to reply to this email.</p>
  `);
}

export function newsletterWelcome(unsubUrl: string): string {
  return layout(`
    <h2 style="margin:0 0 16px;font-family:'Lora',Georgia,serif;color:${COLORS.deepGreen};">Welcome to The Ubudian!</h2>
    <p>Every Wednesday morning we&rsquo;ll send you the week ahead in Ubud: the ceremonies, dance, music and gatherings worth clearing an evening for, and the best deals.</p>
    <p>In the meantime, here is what&rsquo;s on this week:</p>
    <p style="margin-top:20px;">
      <a href="${SITE_URL}/ubud-events-this-week" style="display:inline-block;padding:10px 24px;background-color:${COLORS.deepGreen};color:#ffffff;text-decoration:none;border-radius:4px;font-weight:600;">See this week&rsquo;s events</a>
    </p>
    <p style="margin-top:12px;font-size:14px;">Eating out? <a href="${SITE_URL}/deals" style="color:#B85C3F;text-decoration:underline;">This week&rsquo;s deals</a></p>
    <p style="margin-top:24px;padding-top:20px;border-top:1px solid #eee;font-size:14px;color:#666;">
      Want personalized event recommendations? Take the 90-second Ubud Spirit Quiz:
      <a href="${SITE_URL}/quiz" style="color:#B85C3F;text-decoration:underline;font-weight:600;">Take the Quiz</a>
    </p>
  `, unsubUrl);
}

// ============================================
// BOOKING EMAIL TEMPLATES
// ============================================

export function bookingConfirmation(opts: {
  guestName: string;
  tourTitle: string;
  bookingReference: string;
  preferredDate: string;
  numGuests: number;
  totalAmount: string;
}): string {
  return layout(`
    <h2 style="margin:0 0 16px;font-family:'Lora',Georgia,serif;color:${COLORS.deepGreen};">Booking Confirmed!</h2>
    <p>Hi ${escapeHtml(opts.guestName)}, your tour booking has been confirmed.</p>
    <table style="margin:16px 0;width:100%;border-collapse:collapse;font-size:14px;">
      <tr><td style="padding:8px 0;color:#888;">Tour</td><td style="padding:8px 0;font-weight:600;">${escapeHtml(opts.tourTitle)}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Reference</td><td style="padding:8px 0;font-weight:600;">${escapeHtml(opts.bookingReference)}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Date</td><td style="padding:8px 0;">${escapeHtml(opts.preferredDate)}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Guests</td><td style="padding:8px 0;">${opts.numGuests}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Total Paid</td><td style="padding:8px 0;font-weight:600;color:#B85C3F;">${escapeHtml(opts.totalAmount)}</td></tr>
    </table>
    <p style="margin-top:16px;">We&rsquo;ll be in touch with any details about your tour. If you have questions, just reply to this email.</p>
    <p style="margin-top:20px;">
      <a href="${SITE_URL}/tours" style="display:inline-block;padding:10px 24px;background-color:${COLORS.deepGreen};color:#ffffff;text-decoration:none;border-radius:4px;font-weight:600;">Browse More Tours</a>
    </p>
  `);
}

export function bookingNotificationAdmin(opts: {
  guestName: string;
  guestEmail: string;
  tourTitle: string;
  bookingReference: string;
  preferredDate: string;
  numGuests: number;
  totalAmount: string;
}): string {
  return layout(`
    <h2 style="margin:0 0 16px;font-family:'Lora',Georgia,serif;color:${COLORS.deepGreen};">New Tour Booking</h2>
    <p>A new booking has been confirmed:</p>
    <table style="margin:16px 0;width:100%;border-collapse:collapse;font-size:14px;">
      <tr><td style="padding:8px 0;color:#888;">Reference</td><td style="padding:8px 0;font-weight:600;">${escapeHtml(opts.bookingReference)}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Tour</td><td style="padding:8px 0;">${escapeHtml(opts.tourTitle)}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Guest</td><td style="padding:8px 0;">${escapeHtml(opts.guestName)} (${escapeHtml(opts.guestEmail)})</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Date</td><td style="padding:8px 0;">${escapeHtml(opts.preferredDate)}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Guests</td><td style="padding:8px 0;">${opts.numGuests}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Total</td><td style="padding:8px 0;font-weight:600;">${escapeHtml(opts.totalAmount)}</td></tr>
    </table>
    <p style="margin-top:20px;">
      <a href="${SITE_URL}/admin/bookings" style="display:inline-block;padding:10px 24px;background-color:${COLORS.deepGreen};color:#ffffff;text-decoration:none;border-radius:4px;font-weight:600;">View in Admin</a>
    </p>
  `);
}

export function bookingCancellation(opts: {
  guestName: string;
  tourTitle: string;
  bookingReference: string;
  refunded: boolean;
}): string {
  const refundMsg = opts.refunded
    ? `<p>A full refund has been issued. It may take 5&ndash;10 business days to appear on your statement.</p>`
    : `<p>No charges were made for this booking.</p>`;

  return layout(`
    <h2 style="margin:0 0 16px;font-family:'Lora',Georgia,serif;color:${COLORS.deepGreen};">Booking Cancelled</h2>
    <p>Hi ${escapeHtml(opts.guestName)}, your booking for <strong>${escapeHtml(opts.tourTitle)}</strong> (${escapeHtml(opts.bookingReference)}) has been cancelled.</p>
    ${refundMsg}
    <p style="margin-top:16px;">If you have questions, just reply to this email.</p>
  `);
}

export function feedbackNotification(opts: {
  type: string;
  message: string;
  pageUrl: string | null;
  pageTitle?: string | null;
  imageUrl?: string | null;
  email: string | null;
}): string {
  const typeLabel = opts.type.charAt(0).toUpperCase() + opts.type.slice(1);
  const preview = opts.message.length > 400 ? opts.message.slice(0, 400) + "..." : opts.message;
  const pageRow = opts.pageUrl
    ? `<tr><td style="padding:8px 0;color:#888;">Page</td><td style="padding:8px 0;"><a href="${escapeHtml(opts.pageUrl)}" style="color:${COLORS.deepGreen};text-decoration:underline;">${escapeHtml(opts.pageTitle || opts.pageUrl)}</a></td></tr>`
    : "";
  const emailRow = opts.email
    ? `<tr><td style="padding:8px 0;color:#888;">From</td><td style="padding:8px 0;">${escapeHtml(opts.email)}</td></tr>`
    : "";
  const imageBlock = opts.imageUrl
    ? `<div style="margin:16px 0;"><a href="${escapeHtml(opts.imageUrl)}"><img src="${escapeHtml(opts.imageUrl)}" alt="Feedback screenshot" style="max-width:100%;border-radius:4px;border:1px solid #eee;" /></a></div>`
    : "";

  return layout(`
    <h2 style="margin:0 0 16px;font-family:'Lora',Georgia,serif;color:${COLORS.deepGreen};">New Feedback: ${typeLabel}</h2>
    <table style="margin:16px 0;width:100%;border-collapse:collapse;font-size:14px;">
      <tr><td style="padding:8px 0;color:#888;">Type</td><td style="padding:8px 0;font-weight:600;">${typeLabel}</td></tr>
      ${emailRow}
      ${pageRow}
    </table>
    <div style="margin:16px 0;padding:12px 16px;background-color:${COLORS.cream};border-radius:4px;font-size:14px;white-space:pre-wrap;">${escapeHtml(preview)}</div>
    ${imageBlock}
    <p style="margin-top:20px;">
      <a href="${SITE_URL}/admin/community" style="display:inline-block;padding:10px 24px;background-color:${COLORS.deepGreen};color:#ffffff;text-decoration:none;border-radius:4px;font-weight:600;">View in Admin</a>
    </p>
  `);
}

export function weeklyIngestionDigest(opts: {
  eventCount: number;
  errorCount: number;
  runCount: number;
  quietGroupAlerts: number;
  eventsBySource: Record<string, number>;
  errorsBySource: Record<string, number>;
  totalMessages: number;
  successRate: number;
}): string {
  const sourceRows = Object.entries(opts.eventsBySource)
    .sort(([, a], [, b]) => b - a)
    .map(([name, count]) => `<tr><td style="padding:4px 8px;">${escapeHtml(name)}</td><td style="padding:4px 8px;text-align:right;font-weight:600;">${count}</td></tr>`)
    .join("");

  const errorRows = Object.entries(opts.errorsBySource)
    .sort(([, a], [, b]) => b - a)
    .map(([name, count]) => `<tr><td style="padding:4px 8px;">${escapeHtml(name)}</td><td style="padding:4px 8px;text-align:right;color:#B85C3F;font-weight:600;">${count}</td></tr>`)
    .join("");

  return layout(`
    <h2 style="margin:0 0 16px;font-family:'Lora',Georgia,serif;color:${COLORS.deepGreen};">Weekly Ingestion Summary</h2>

    <table style="margin:16px 0;width:100%;border-collapse:collapse;font-size:14px;">
      <tr><td style="padding:8px 0;color:#888;">Events Created</td><td style="padding:8px 0;font-weight:600;font-size:18px;">${opts.eventCount}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Messages Processed</td><td style="padding:8px 0;">${opts.totalMessages}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Ingestion Runs</td><td style="padding:8px 0;">${opts.runCount}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Success Rate</td><td style="padding:8px 0;">${opts.successRate}%</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Source Errors</td><td style="padding:8px 0;${opts.errorCount > 0 ? 'color:#B85C3F;font-weight:600;' : ''}">${opts.errorCount}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Quiet Group Alerts</td><td style="padding:8px 0;${opts.quietGroupAlerts > 0 ? 'color:#C9A84C;font-weight:600;' : ''}">${opts.quietGroupAlerts}</td></tr>
    </table>

    ${sourceRows ? `
    <h3 style="margin:24px 0 8px;font-family:'Lora',Georgia,serif;color:${COLORS.deepGreen};font-size:16px;">Events by Source</h3>
    <table style="width:100%;border-collapse:collapse;font-size:14px;">
      ${sourceRows}
    </table>` : ""}

    ${errorRows ? `
    <h3 style="margin:24px 0 8px;font-family:'Lora',Georgia,serif;color:${COLORS.deepGreen};font-size:16px;">Errors by Source</h3>
    <table style="width:100%;border-collapse:collapse;font-size:14px;">
      ${errorRows}
    </table>` : ""}

    <p style="margin-top:24px;">
      <a href="${SITE_URL}/admin/ingestion" style="display:inline-block;padding:10px 24px;background-color:${COLORS.deepGreen};color:#ffffff;text-decoration:none;border-radius:4px;font-weight:600;">View Dashboard</a>
    </p>
  `);
}

interface DailyMaintenancePayload {
  startedAt: string;
  finishedAt: string;
  autonomous: {
    archivedPendingEvents: number;
    archivedApprovedEvents?: number;
    purgedFailedMessages: number;
    cancelledStaleBookings: number;
    archivedDuplicateEvents: number;
    collectedArchivedImages: number;
  };
  linkHealth?: {
    checked: number;
    broken: { entity: "event" | "venue"; id: string; url: string; status: number | string }[];
  };
  review: {
    feedback: { id: string; type: string; status: string; message: string; page_url: string | null; created_at: string }[];
    dedupBacklog: number;
    unresolvedVenuesLowConfidence: number;
    eventDateInconsistencies: { id: string; title: string; reason: string }[];
    brokenLinks?: { entity: "event" | "venue"; id: string; url: string; status: number | string }[];
  } | null;
  errors: string[];
}

export function dailyMaintenanceDigest(p: DailyMaintenancePayload): string {
  const a = p.autonomous;
  const r = p.review;
  const fbCount = r?.feedback.length ?? 0;
  const fbRows = (r?.feedback ?? [])
    .slice(0, 15)
    .map((f) => {
      const preview = f.message.length > 140 ? f.message.slice(0, 140) + "\u2026" : f.message;
      const pageBit = f.page_url
        ? ` <a href="${escapeHtml(f.page_url)}" style="color:${COLORS.deepGreen};">page</a>`
        : "";
      return `<li style="margin-bottom:10px;"><strong>[${escapeHtml(f.type)}]</strong> ${escapeHtml(preview)}${pageBit}</li>`;
    })
    .join("");

  const inconsistencyRows = (r?.eventDateInconsistencies ?? [])
    .slice(0, 10)
    .map((e) => `<li>${escapeHtml(e.title)} — <em>${escapeHtml(e.reason)}</em></li>`)
    .join("");

  const broken = p.linkHealth?.broken ?? r?.brokenLinks ?? [];
  const brokenRows = broken
    .slice(0, 25)
    .map(
      (b) =>
        `<li style="margin-bottom:6px;"><strong>[${escapeHtml(b.entity)}]</strong> ${escapeHtml(String(b.id))} — <a href="${escapeHtml(b.url)}" style="color:${COLORS.deepGreen};">${escapeHtml(b.url)}</a> <span style="color:#B85C3F;font-weight:600;">(${escapeHtml(String(b.status))})</span></li>`,
    )
    .join("");
  const linkHealthBlock = broken.length
    ? `<h4 style="margin:16px 0 4px;font-size:14px;color:${COLORS.charcoal};">Broken links (${broken.length})</h4><p style="margin:0 0 4px;font-size:13px;color:#666;">Checked ${p.linkHealth?.checked ?? "?"} URLs.</p><ul style="margin:0 0 16px;padding-left:20px;font-size:14px;">${brokenRows}</ul>`
    : "";

  const errorBlock = p.errors.length
    ? `<div style="margin:16px 0;padding:12px 16px;background-color:#FCE8E0;border-radius:4px;font-size:14px;"><strong>Errors:</strong><ul style="margin:8px 0;padding-left:20px;">${p.errors.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul></div>`
    : "";

  return layout(`
    <h2 style="margin:0 0 16px;font-family:'Lora',Georgia,serif;color:${COLORS.deepGreen};">Daily Maintenance — ${escapeHtml(p.startedAt.split("T")[0])}</h2>

    <h3 style="margin:24px 0 8px;font-family:'Lora',Georgia,serif;color:${COLORS.deepGreen};font-size:16px;">Auto-fixed</h3>
    <table style="margin:8px 0;width:100%;border-collapse:collapse;font-size:14px;">
      <tr><td style="padding:6px 0;color:#888;">Past-pending events archived</td><td style="padding:6px 0;text-align:right;font-weight:600;">${a.archivedPendingEvents}</td></tr>
      <tr><td style="padding:6px 0;color:#888;">Past-approved events archived</td><td style="padding:6px 0;text-align:right;font-weight:600;">${a.archivedApprovedEvents ?? 0}</td></tr>
      <tr><td style="padding:6px 0;color:#888;">Failed messages purged</td><td style="padding:6px 0;text-align:right;font-weight:600;">${a.purgedFailedMessages}</td></tr>
      <tr><td style="padding:6px 0;color:#888;">Stale bookings cancelled</td><td style="padding:6px 0;text-align:right;font-weight:600;">${a.cancelledStaleBookings}</td></tr>
      <tr><td style="padding:6px 0;color:#888;">Duplicate events archived</td><td style="padding:6px 0;text-align:right;font-weight:600;">${a.archivedDuplicateEvents}</td></tr>
      <tr><td style="padding:6px 0;color:#888;">Archived event images GC'd</td><td style="padding:6px 0;text-align:right;font-weight:600;">${a.collectedArchivedImages}</td></tr>
    </table>

    ${errorBlock}

    <h3 style="margin:24px 0 8px;font-family:'Lora',Georgia,serif;color:${COLORS.deepGreen};font-size:16px;">Needs your attention</h3>
    <p style="margin:0 0 8px;font-size:14px;color:#666;">${fbCount} open feedback · ${r?.dedupBacklog ?? 0} stale dedup · ${r?.unresolvedVenuesLowConfidence ?? 0} low-confidence venues · ${r?.eventDateInconsistencies.length ?? 0} event date issues · ${broken.length} broken links</p>

    ${fbRows ? `<h4 style="margin:16px 0 4px;font-size:14px;color:${COLORS.charcoal};">Recent feedback</h4><ul style="margin:0 0 16px;padding-left:20px;font-size:14px;">${fbRows}</ul>` : ""}

    ${inconsistencyRows ? `<h4 style="margin:16px 0 4px;font-size:14px;color:${COLORS.charcoal};">Event date issues</h4><ul style="margin:0 0 16px;padding-left:20px;font-size:14px;">${inconsistencyRows}</ul>` : ""}

    ${linkHealthBlock}

    <p style="margin-top:20px;">
      <a href="${SITE_URL}/admin/community" style="display:inline-block;padding:10px 24px;background-color:${COLORS.deepGreen};color:#ffffff;text-decoration:none;border-radius:4px;font-weight:600;">Open Admin</a>
    </p>
  `);
}

