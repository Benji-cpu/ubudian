import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AfterTapOffer } from "@/components/events/after-tap-offer";
import { InterestButton } from "@/components/events/interest-button";
import { OutboundClickBeacon } from "@/components/events/outbound-click-beacon";

const HREFS = ["https://tickets.example/e1"];

function page() {
  return render(
    <>
      <a href="https://tickets.example/e1" onClick={(e) => e.preventDefault()}>Tickets</a>
      <a href="https://elsewhere.example/" onClick={(e) => e.preventDefault()}>Elsewhere</a>
      <InterestButton eventId="e1" initialCount={0} />
      <AfterTapOffer />
      <OutboundClickBeacon eventId="e1" hrefs={HREFS} />
    </>,
  );
}
const box = () => screen.queryByPlaceholderText("Enter your email");

describe("AfterTapOffer", () => {
  afterEach(cleanup);
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("fetch", vi.fn(async () => ({ json: async () => ({ data: { interest: 1 } }) })));
  });

  it("stays hidden until a tap that shows interest", () => {
    page();
    expect(box()).toBeNull();
    fireEvent.click(screen.getByText("Elsewhere"));
    expect(box()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /interested/i }));
    expect(box()).not.toBeNull();
  });

  it("opens after the ticket link is used", () => {
    page();
    fireEvent.click(screen.getByText("Tickets"));
    expect(box()).not.toBeNull();
  });

  it("never asks someone who already signed up here", () => {
    localStorage.setItem("ubudian_subscribed", "true");
    page();
    fireEvent.click(screen.getByText("Tickets"));
    expect(box()).toBeNull();
  });
});
