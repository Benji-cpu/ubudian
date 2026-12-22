import type { Metadata } from "next";
import { SpecialSubmissionForm } from "@/components/specials/special-submission-form";

export const metadata: Metadata = {
  title: "Add your deal — Ubud deals",
  description:
    "List your restaurant or café's weekly deal on The Ubudian for free. It shows on the days it runs.",
};

export default function AddSpecialPage() {
  return (
    <div>
      <section className="bg-brand-cream px-4 pb-6 pt-8 sm:py-14">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="font-serif text-3xl font-medium tracking-tight text-brand-deep-green sm:text-5xl">
            List your deal, free
          </h1>
          <p className="mt-3 text-muted-foreground sm:text-lg">
            For Ubud restaurants, cafés, spas, classes and studios. Most deals are live by the next morning.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
        <SpecialSubmissionForm />
        <ul className="mt-8 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>One deal per form. Add as many as you run.</li>
          <li>We don&apos;t list drink deals.</li>
          <li>Once a month we message you to check it&apos;s still running. If we don&apos;t hear back, it comes off.</li>
        </ul>
      </section>
    </div>
  );
}
