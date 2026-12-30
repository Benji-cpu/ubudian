import { createAdminClient } from "@/lib/supabase/admin";
import { queryWithRetry } from "@/lib/supabase/retry";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { NEWSLETTER_FROM, sendTransactionalEmail } from "@/lib/email";
import { newsletterWelcome } from "@/lib/email-templates";
import { unsubscribeUrl } from "@/lib/email/unsubscribe";
import { SITE_URL } from "@/lib/constants";
import { isNewsletterSource } from "@/lib/newsletter-source";
import { buildWelcomeWeek } from "@/lib/email/welcome-email";
import { after, NextResponse } from "next/server";
import type { ArchetypeId } from "@/types";

const VALID_ARCHETYPES: ArchetypeId[] = ["seeker", "explorer", "creative", "connector", "epicurean"];

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const { success } = rateLimit(`newsletter-subscribe:${ip}`, { limit: 5, windowSeconds: 900 });
  if (!success) {
    return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 });
  }

  try {
    const { email, archetype, source } = await request.json();

    if (!email || typeof email !== "string") {
      return NextResponse.json(
        { error: "Email is required" },
        { status: 400 }
      );
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address" },
        { status: 400 }
      );
    }

    // Validate archetype if provided
    const validArchetype = typeof archetype === "string" && VALID_ARCHETYPES.includes(archetype as ArchetypeId)
      ? (archetype as ArchetypeId)
      : null;

    // Where they signed up, for counting what works; anything odd is just "website".
    const validSource = isNewsletterSource(source) ? source : "website";

    const normalizedEmail = email.toLowerCase().trim();
    const supabase = createAdminClient();

    // Insert subscriber (upsert to handle duplicates gracefully). Signing up
    // again after unsubscribing is a fresh yes, so it reactivates.
    const { error } = await queryWithRetry(
      () =>
        supabase
          .from("newsletter_subscribers")
          .upsert(
            {
              email: normalizedEmail,
              source: validSource,
              status: "active",
              ...(validArchetype && { archetype: validArchetype }),
            },
            { onConflict: "email" }
          ),
      "newsletter-subscribe"
    );

    if (error) {
      console.error("Newsletter subscribe error:", error);
      return NextResponse.json(
        { error: "Failed to subscribe. Please try again." },
        { status: 500 }
      );
    }

    // The weekly digest skips opted-out profiles; this sign-up overrides an old opt-out.
    await supabase.from("profiles").update({ email_opt_out: false }).eq("email", normalizedEmail);

    // The week's events now, as the sign-up box promises. after() keeps the function alive until
    // it has gone; a bare promise could be cut off once the response is sent.
    const unsubUrl = unsubscribeUrl(normalizedEmail, SITE_URL);
    after(async () => {
      const week = await buildWelcomeWeek(supabase, {
        siteUrl: SITE_URL,
        unsubUrl,
        withDeals: validSource.startsWith("deal"),
      }).catch((err) => {
        console.error("[welcome] could not build the week:", err);
        return null;
      });
      await sendTransactionalEmail(
        normalizedEmail,
        week?.subject ?? "Welcome to The Ubudian!",
        week?.html ?? newsletterWelcome(unsubUrl),
        { unsubUrl, from: NEWSLETTER_FROM }
      );
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Invalid request" },
      { status: 400 }
    );
  }
}
