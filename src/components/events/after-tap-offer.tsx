"use client";

import { useEffect, useState } from "react";
import { NewsletterSignup } from "@/components/layout/newsletter-signup";

const KEEN = "ubudian:keen";

/** Called when a reader taps "I'm interested" or opens this event's ticket or organiser link. */
export function announceKeen(): void {
  window.dispatchEvent(new Event(KEEN));
}

/**
 * The week's list, offered at the moment someone shows they want to go out
 * rather than only further down the page. Stays hidden until that tap, and for
 * anyone who has already signed up in this browser.
 */
export function AfterTapOffer() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const onKeen = () => {
      try {
        if (localStorage.getItem("ubudian_subscribed") === "true") return;
      } catch {}
      setShow(true);
    };
    window.addEventListener(KEEN, onKeen);
    return () => window.removeEventListener(KEEN, onKeen);
  }, []);

  if (!show) return null;
  return (
    <div className="mx-auto mt-4 max-w-3xl px-4 sm:px-6">
      <div className="rounded-lg border border-brand-gold/30 bg-brand-gold/10 px-4 py-4">
        <p className="font-medium text-foreground">Planning your week in Ubud?</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Get a short list for the next seven days by email now, then a new one every Wednesday. Free.
        </p>
        <NewsletterSignup source="event_tap" cta="Send my list" className="mt-3 sm:max-w-sm" />
      </div>
    </div>
  );
}
