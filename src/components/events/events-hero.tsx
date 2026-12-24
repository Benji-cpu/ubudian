import Link from "next/link";

/** The question most readers arrive with, many of them from ChatGPT: what is on now (24 Dec 2026). */
const WHEN = [
  { href: "/ubud-tonight", label: "Tonight" },
  { href: "/ubud-this-weekend", label: "This weekend" },
  { href: "/ubud-events-this-week", label: "This week" },
];

interface EventsHeroProps {
  totalCount?: number;
  /**
   * Render the title as a plain element instead of `<h1>`. The streaming
   * skeleton renders this same hero, and both copies end up in the raw HTML
   * that crawlers read — so the fallback must not also claim the page heading.
   */
  asHeading?: boolean;
}

/**
 * Compact masthead for `/events`. Deliberately short — a title and one line —
 * so the first event rows sit just below the fold instead of behind a
 * full-height portal. Was a `<PageHero variant="deep-green">` (100dvh, CTAs,
 * footnotes); trimmed per user feedback that the agenda should be reachable
 * without wading through copy.
 *
 * Light, plain-spoken since 5 Oct 2026 to match the "Ubud, today" home page:
 * venue owners and families land here, so no insider voice.
 */
export function EventsHero({ totalCount, asHeading = true }: EventsHeroProps) {
  const hasCount = typeof totalCount === "number" && totalCount > 0;
  const Title = asHeading ? "h1" : "div";

  return (
    <section className="border-b border-border bg-background py-5 sm:py-8">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Title className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          What&apos;s on in Ubud
        </Title>
        <p className="mt-1.5 max-w-xl text-sm text-muted-foreground sm:text-base">
          {hasCount
            ? `${totalCount} gatherings coming up: dance, sound, ceremony, workshops and more.`
            : "Dance, sound, ceremony, workshops and more, checked every night."}
        </p>
        <nav aria-label="Events by day" className="mt-3 flex flex-wrap gap-2">
          {WHEN.map((w) => (
            <Link
              key={w.href}
              href={w.href}
              className="inline-flex min-h-11 items-center rounded-full border border-brand-gold/40 px-4 text-sm font-medium text-foreground transition-colors hover:border-brand-gold hover:bg-brand-gold/10"
            >
              {w.label}
            </Link>
          ))}
        </nav>
      </div>
    </section>
  );
}
