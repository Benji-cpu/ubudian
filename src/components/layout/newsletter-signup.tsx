"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, CheckCircle2, Share2 } from "lucide-react";
import { SITE_URL } from "@/lib/constants";
import { isNewsletterSource, rememberedSource } from "@/lib/newsletter-source";

const SHARE_TEXT = `A free weekly email with what's on in Ubud, and the best deals: ${SITE_URL}/newsletter?src=friend`;

interface NewsletterSignupProps {
  className?: string;
  variant?: "light" | "dark";
  /** Where the sign-up happened when the link has no valid source. */
  source?: string;
  /** The button's words, where the text beside the form promises the week's events now. */
  cta?: string;
}

const FROM_SOURCES = new Set(["poster", "partner", "venue_share", "facebook", "reddit"]);

function getSignupSource(fallback?: string) {
  const params = new URLSearchParams(window.location.search);
  const src = params.get("src");
  if (isNewsletterSource(src)) return src;

  // Older ?from= links only attributed the newsletter page's main form.
  const from = params.getAll("from");
  if (fallback === "newsletter_page" && from.length === 1 && FROM_SOURCES.has(from[0])) {
    return from[0];
  }
  return rememberedSource() ?? fallback;
}

function getStoredArchetype(): string | null {
  try {
    const raw = localStorage.getItem("ubudian_quiz_result");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed.primary_archetype || parsed.primary || null;
  } catch {
    return null;
  }
}

export function NewsletterSignup({ className, variant = "light", source: fallback, cta = "Subscribe" }: NewsletterSignupProps) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;

    setStatus("loading");
    try {
      const archetype = getStoredArchetype();
      const source = getSignupSource(fallback);
      const res = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, ...(archetype && { archetype }), ...(source && { source }) }),
      });

      const data = await res.json();

      if (!res.ok) {
        setStatus("error");
        setMessage(data.error || "Something went wrong. Please try again.");
        return;
      }

      setStatus("success");
      setMessage("You're in. This week's events are on their way to your inbox.");
      setEmail("");
      try {
        localStorage.setItem("ubudian_subscribed", "true");
      } catch {
        // ignore
      }
    } catch {
      setStatus("error");
      setMessage("Something went wrong. Please try again.");
    }
  }

  const isDark = variant === "dark";
  // Someone who signed up on a deals page came for deals; everyone else came for what's on.
  const next = fallback?.startsWith("deal")
    ? { href: "/deals", label: "this week's deals here" }
    : { href: "/ubud-events-this-week", label: "this week's events here" };

  if (status === "success") {
    return (
      <div className={className}>
        <div className={`flex items-center justify-center gap-2 ${isDark ? "text-brand-gold" : "text-brand-deep-green"}`}>
          <CheckCircle2 className="h-5 w-5" />
          <p className="text-sm font-medium">{message}</p>
        </div>
        <p className={`mt-2 text-center text-sm ${isDark ? "text-brand-off-white/80" : "text-muted-foreground"}`}>
          After that, one email every Wednesday morning. You can also see{" "}
          <Link href={next.href} className="font-medium underline">
            {next.label}
          </Link>
          .
        </p>
        <p className="mt-2 text-center">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(SHARE_TEXT)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1.5 text-sm font-medium underline ${isDark ? "text-brand-gold" : "text-brand-deep-green"}`}
          >
            <Share2 className="h-4 w-4" />
            Know someone who&apos;d like it? Send it on WhatsApp
          </a>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={className}>
      <div className="flex gap-2">
        <Input
          type="email"
          placeholder="Enter your email"
          aria-label="Email address for newsletter"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className={
            isDark
              ? "border-brand-off-white/20 bg-white/5 text-brand-off-white placeholder:text-brand-off-white/40"
              : "bg-background"
          }
        />
        <Button
          type="submit"
          disabled={status === "loading"}
          aria-label={cta === "Subscribe" ? "Subscribe to newsletter" : `${cta}: this week's events by email`}
          className={
            isDark
              ? "h-11 bg-brand-gold text-[#1A2A22] hover:bg-brand-gold/90"
              : "h-11"
          }
        >
          {status === "loading" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            cta
          )}
        </Button>
      </div>
      {status === "error" && (
        <p className="mt-1.5 text-sm text-destructive">{message}</p>
      )}
    </form>
  );
}
