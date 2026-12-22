export function isNewsletterSource(value: unknown): value is string {
  return typeof value === "string" && /^[a-z_]{2,30}$/.test(value);
}

const KEY = "ubudian_link_source";

/** The link that brought this visit: `?src=reel`, or `instagram` for a tap on the Instagram bio link. */
export function sourceFromVisit(search: string, referrer: string): string | null {
  const params = new URLSearchParams(search);
  const src = params.get("src");
  if (isNewsletterSource(src)) return src;
  if (params.get("utm_source") === "ig") return "instagram";
  try {
    return /(^|\.)instagram\.com$/.test(new URL(referrer).hostname) ? "instagram" : null;
  } catch {
    return null;
  }
}

/** Kept for this tab only, so someone who looks around before signing up is still counted. */
export function rememberSource(): void {
  const source = sourceFromVisit(window.location.search, document.referrer);
  if (!source) return;
  try {
    sessionStorage.setItem(KEY, source);
  } catch {
    // Storage blocked: the sign-up keeps its on-page source.
  }
}

export function rememberedSource(): string | null {
  try {
    const source = sessionStorage.getItem(KEY);
    return isNewsletterSource(source) ? source : null;
  } catch {
    return null;
  }
}
