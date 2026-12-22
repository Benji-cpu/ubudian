import { expect, it } from "vitest";
import nextConfig from "../../next.config";

it("temporarily redirects /reel to the tagged newsletter page", async () => {
  const redirects = await nextConfig.redirects?.();
  expect(redirects?.find(({ source }) => source === "/reel")).toEqual({
    source: "/reel",
    destination: "/newsletter?src=reel",
    permanent: false,
  });
});
