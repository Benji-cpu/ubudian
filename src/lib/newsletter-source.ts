export function isNewsletterSource(value: unknown): value is string {
  return typeof value === "string" && /^[a-z_]{2,30}$/.test(value);
}
