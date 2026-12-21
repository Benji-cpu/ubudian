export function ListYourDeal({ pageSlug }: { pageSlug: string }) {
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-1 text-sm text-muted-foreground">
      Run a venue in Ubud?{" "}
      <a
        href={`/tonight/add?from=${encodeURIComponent(pageSlug)}`}
        className="inline-flex min-h-11 items-center font-medium text-brand-deep-green underline underline-offset-4 dark:text-brand-gold"
      >
        List your deal, free.
      </a>
    </p>
  );
}
