import { describe, it, expect, vi, beforeEach } from "vitest";

const mockFrom = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: mockFrom,
  }),
}));

vi.mock("@/lib/email", () => ({
  NEWSLETTER_FROM: "The Ubudian <newsletter@theubudian.life>",
  sendTransactionalEmail: vi.fn().mockResolvedValue(true),
}));

const mockWeek = vi.fn();
vi.mock("@/lib/email/welcome-email", () => ({ buildWelcomeWeek: (...a: unknown[]) => mockWeek(...a) }));

// Run what the route defers until after the response straight away, and let a test wait for it.
let deferred: Promise<unknown> = Promise.resolve();
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (fn: () => Promise<unknown>) => {
    deferred = fn();
  },
}));

// The welcome email carries a signed unsubscribe link.
vi.stubEnv("EMAIL_UNSUB_SECRET", "test-secret");

vi.mock("@/lib/rate-limit", () => ({
  rateLimit: () => ({ success: true, remaining: 4, resetAt: Date.now() + 900000 }),
  getClientIp: () => "127.0.0.1",
}));

import { POST } from "../route";
import { sendTransactionalEmail } from "@/lib/email";

function makeRequest(body: Record<string, unknown>) {
  return new Request("http://localhost/api/newsletter/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/newsletter/subscribe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWeek.mockResolvedValue({ subject: "The week", html: "<p>week</p>" });
    mockFrom.mockImplementation(() => ({
      upsert: () => Promise.resolve({ data: null, error: null }),
      update: () => ({
        eq: () => Promise.resolve({ data: null, error: null }),
      }),
    }));
  });

  it("returns 400 for missing email", async () => {
    const res = await POST(makeRequest({}));
    expect(res.status).toBe(400);
  });

  it("returns 400 for invalid email", async () => {
    const res = await POST(makeRequest({ email: "not-an-email" }));
    expect(res.status).toBe(400);
  });

  it("subscribes valid email", async () => {
    const res = await POST(makeRequest({ email: "test@example.com" }));
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
  });

  it("handles database errors gracefully", async () => {
    mockFrom.mockImplementation(() => ({
      upsert: () => Promise.resolve({ data: null, error: { message: "DB error", code: "500" } }),
    }));

    const res = await POST(makeRequest({ email: "test@example.com" }));
    expect(res.status).toBe(500);
  });

  it("sends the week's events straight away, with the deals only for a deals sign-up", async () => {
    await POST(makeRequest({ email: "test@example.com", source: "event" }));
    await deferred;
    expect(mockWeek.mock.calls[0][1].withDeals).toBe(false);
    expect(vi.mocked(sendTransactionalEmail).mock.calls[0].slice(0, 3)).toEqual(["test@example.com", "The week", "<p>week</p>"]);

    await POST(makeRequest({ email: "test@example.com", source: "deals_top" }));
    await deferred;
    expect(mockWeek.mock.calls[1][1].withDeals).toBe(true);
  });

  it.each([
    ["there is nothing to list", () => mockWeek.mockResolvedValue(null)],
    ["the week can't be built", () => mockWeek.mockRejectedValue(new Error("down"))],
  ])("still sends the plain welcome when %s", async (_name, arrange) => {
    arrange();
    await POST(makeRequest({ email: "test@example.com" }));
    await deferred;
    expect(vi.mocked(sendTransactionalEmail).mock.calls[0][1]).toBe("Welcome to The Ubudian!");
  });
});
