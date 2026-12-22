import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { rememberSource } from "@/lib/newsletter-source";
import { NewsletterSignup } from "../newsletter-signup";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
  window.localStorage.clear();
  window.sessionStorage.clear();
});

it.each([
  ["/newsletter?src=reel", "newsletter_page", "reel"],
  ["/events?src=email", "footer", "email"],
  ["/?src=weekly_email", undefined, "weekly_email"],
  ["/?src=ab", "home", "ab"],
  ["/?src=" + "a".repeat(30), "home", "a".repeat(30)],
  ["/?src=" + "a".repeat(31), "home", "home"],
  ["/?src=x", "home", "home"],
  ["/?src=Reel", "home", "home"],
  ["/?src=email-1", undefined, undefined],
  ["/newsletter", "newsletter_page", "newsletter_page"],
  ["/newsletter?from=poster", "newsletter_page", "poster"],
  ["/newsletter?from=poster&src=email", "newsletter_page", "email"],
  ["/newsletter?from=poster&src=INVALID", "newsletter_page", "poster"],
  ["/newsletter?from=poster", "footer", "footer"],
  ["/newsletter?from=unknown", "newsletter_page", "newsletter_page"],
])("uses the URL at submit time for %s with fallback %s", async (url, source, expected) => {
  const submit = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true }) });
  vi.stubGlobal("fetch", submit);
  render(<NewsletterSignup source={source} />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "test@example.com" } });
  window.history.replaceState(null, "", url);
  fireEvent.click(screen.getByRole("button", { name: "Subscribe to newsletter" }));
  await screen.findByText(/You're in/);

  const [endpoint, request] = submit.mock.calls[0];
  expect(endpoint).toBe("/api/newsletter/subscribe");
  expect(request.method).toBe("POST");
  expect(JSON.parse(request.body).source).toBe(expected);
});

it("still counts the link that brought the visit after the reader moves to another page", async () => {
  const submit = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true }) });
  vi.stubGlobal("fetch", submit);
  window.history.replaceState(null, "", "/newsletter?src=reel");
  rememberSource();
  window.history.replaceState(null, "", "/events");
  render(<NewsletterSignup source="footer" />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "test@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Subscribe to newsletter" }));
  await screen.findByText(/You're in/);
  expect(JSON.parse(submit.mock.calls[0][1].body).source).toBe("reel");
});
