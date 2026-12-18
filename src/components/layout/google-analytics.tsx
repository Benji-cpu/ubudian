import Script from "next/script";

/**
 * Google Analytics 4 (account "The Ubudian", stream theubudian.life, set up 18 Dec 2026).
 * Loads only on the production deployment, so local and preview builds send nothing.
 * The measurement id is public: it ships in every page. NEXT_PUBLIC_GA_ID overrides it.
 */
const PRODUCTION_ID = "G-K6MNC365VR";

export function GoogleAnalytics() {
  const id = process.env.NEXT_PUBLIC_GA_ID ?? (process.env.VERCEL_ENV === "production" ? PRODUCTION_ID : undefined);
  if (!id || !/^G-[A-Z0-9]+$/.test(id)) return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="afterInteractive" />
      <Script id="ga4-init" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${id}');`}
      </Script>
    </>
  );
}
