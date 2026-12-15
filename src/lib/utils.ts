import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import {
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  isSameYear,
} from "date-fns"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export function calculateReadTime(content: string): number {
  const words = content.trim().split(/\s+/).length
  const minutes = Math.ceil(words / 200)
  return Math.max(1, minutes)
}

export function isRecentlyAddedEvent(createdAt: string, startDate: string): boolean {
  const fortyEightHoursAgo = Date.now() - 48 * 60 * 60 * 1000
  const created = new Date(createdAt).getTime()
  if (created < fortyEightHoursAgo) return false
  return new Date(startDate).getTime() >= Date.now()
}

export function formatEventDate(startDate: string, endDate?: string | null): string {
  // A Bali calendar date must keep its day even west of UTC.
  const start = parseISO(startDate)
  const end = endDate ? parseISO(endDate) : null
  if (!end || isSameDay(start, end)) {
    return format(start, "EEEE, MMMM d, yyyy")
  }
  if (isSameMonth(start, end)) {
    return `${format(start, "MMMM d")} – ${format(end, "d, yyyy")}`
  }
  if (isSameYear(start, end)) {
    return `${format(start, "MMMM d")} – ${format(end, "MMMM d, yyyy")}`
  }
  return `${format(start, "MMMM d, yyyy")} – ${format(end, "MMMM d, yyyy")}`
}

export function formatEventTime(startTime?: string | null, endTime?: string | null): string {
  if (!startTime) return ""
  const formatTime = (t: string) => {
    const [h, m] = t.split(":")
    const hour = parseInt(h, 10)
    const ampm = hour >= 12 ? "PM" : "AM"
    const h12 = hour % 12 || 12
    return m === "00" ? `${h12} ${ampm}` : `${h12}:${m} ${ampm}`
  }
  if (!endTime) return formatTime(startTime)
  return `${formatTime(startTime)} – ${formatTime(endTime)}`
}


/**
 * Escape a string for interpolation into HTML.
 *
 * There were six copies of this across the codebase with three different
 * escape sets. The two on the outbound email path (`lib/email/brand.ts` and
 * `lib/email/spread-email.ts`) escaped neither `"` nor `'`, which is exactly
 * where it matters: those builders interpolate user-derived event titles into
 * `href="..."` and inline `style="..."` attributes. One definition, the full
 * set, everywhere.
 *
 * XML needs `&apos;` rather than `&#39;`, so `feed.xml` keeps its own.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
