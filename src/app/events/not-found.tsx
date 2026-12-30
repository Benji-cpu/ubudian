import Link from "next/link";
import { NewsletterSignup } from "@/components/layout/newsletter-signup";

const pill =
  "inline-flex min-h-11 items-center rounded-full border border-brand-gold/40 bg-background px-4 text-sm font-medium text-foreground transition-colors hover:border-brand-gold hover:bg-brand-gold/10";

/**
 * Finished events are archived overnight and land here, while Google and ChatGPT still send
 * people to them. So this page offers what is on now, and the weekly email.
 */
export default function EventsNotFound() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 sm:py-20">
      <h1 className="font-serif text-3xl font-semibold text-brand-deep-green dark:text-brand-gold">
        This event isn&apos;t listed any more
      </h1>
      <p className="mt-3 text-muted-foreground">It has probably been and gone. Here is what is on in Ubud now.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link href="/ubud-tonight" className={pill}>
          Tonight
        </Link>
        <Link href="/ubud-events-this-week" className={pill}>
          This week
        </Link>
        <Link href="/ubud-this-weekend" className={pill}>
          This weekend
        </Link>
        <Link href="/events" className={pill}>
          All events
        </Link>
      </div>
      <div className="mt-10 rounded-lg border border-brand-gold/30 bg-brand-gold/10 px-4 py-5">
        <p className="font-medium text-foreground">See what else is on</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Get a short list for the next seven days by email now, then a new one every Wednesday. Free.
        </p>
        <NewsletterSignup source="event_past" cta="Send my list" className="mt-3 sm:max-w-sm" />
      </div>
    </div>
  );
}
