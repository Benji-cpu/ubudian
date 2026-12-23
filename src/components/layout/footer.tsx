import Image from "next/image";
import Link from "next/link";
import { NAV_LINKS, SITE_NAME } from "@/lib/constants";
import { getSiteSettings, type SiteSettings } from "@/lib/site-settings";
import { NewsletterSignup } from "./newsletter-signup";

// Must stay in sync with the same map in `mobile-menu.tsx`. `/guides` was
// missing here, so the footer could render a Guides link straight into
// `guides/layout.tsx`'s notFound() whenever the flag was off.
const HREF_TO_FLAG: Record<string, keyof SiteSettings> = {
  "/guides": "guides_enabled",
};

export async function Footer() {
  const settings = await getSiteSettings();
  const visibleLinks = NAV_LINKS.filter((link) => {
    const flag = HREF_TO_FLAG[link.href];
    return !flag || settings[flag];
  });

  return (
    <footer className="border-t border-brand-gold/15 bg-brand-deep-green dark:bg-background">
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        {/* Title */}
        <div className="text-center">
          <Image
            src="/brand/logo.svg"
            alt=""
            width={56}
            height={56}
            className="mx-auto h-14 w-14"
          />
          <h3 className="mt-4 font-display text-2xl font-normal text-brand-gold">
            {SITE_NAME}
          </h3>
          <p className="mt-2 text-sm text-brand-off-white/80">
            Ubud&apos;s deals and events, updated daily. Free.
          </p>
        </div>

        {/* Navigation */}
        <nav className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          {visibleLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="py-2 text-sm text-brand-off-white/80 transition-colors hover:text-brand-off-white"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Newsletter */}
        <div className="mx-auto mt-10 max-w-md text-center">
          <p className="text-sm text-brand-off-white/80">
            One email a week: what&apos;s on in Ubud, and the best deals.
          </p>
          <NewsletterSignup variant="dark" source="footer" className="mt-4" />
        </div>

        {/* Social / Info */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-6">
          {/* Instagram link removed 5 Oct: @theubudian isn't confirmed as ours. Restore only on Ben's word. */}
          {[
            { href: "/ubud-tonight", label: "Ubud tonight" },
            { href: "/ubud-events-this-week", label: "This week" },
            { href: "/ubud-this-weekend", label: "This weekend" },
            { href: "/for-venues", label: "For venues" },
          ].map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="py-2 text-sm text-brand-off-white/80 transition-colors hover:text-brand-gold"
            >
              {l.label}
            </Link>
          ))}
          <Link
            href="/about"
            className="py-2 text-sm text-brand-off-white/80 transition-colors hover:text-brand-gold"
          >
            About &amp; Contact
          </Link>
          <Link
            href="/privacy"
            className="py-2 text-sm text-brand-off-white/80 transition-colors hover:text-brand-gold"
          >
            Privacy
          </Link>
          <Link
            href="/terms"
            className="py-2 text-sm text-brand-off-white/80 transition-colors hover:text-brand-gold"
          >
            Terms
          </Link>
        </div>

        {/* Copyright */}
        <div className="mt-10 text-center text-sm text-brand-off-white/80">
          &copy; {new Date().getFullYear()} {SITE_NAME}. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
