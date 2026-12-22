import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SpecialSubmissionForm } from "@/components/specials/special-submission-form";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

it("submits only the referring slug from the form URL", async () => {
  window.history.replaceState(null, "", "/tonight/add?from=weekly-email&extra=ignored");
  const submit = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ error: null }) });
  vi.stubGlobal("fetch", submit);
  render(<SpecialSubmissionForm />);

  for (const [label, value] of [
    ["What is it?", "Half-price lunch"],
    ["Business name", "Example Cafe"],
    ["Your name", "Test"],
    ["WhatsApp number", "00000000"],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole("button", { name: "Publish my deal" }));
  await screen.findByRole("heading", { name: /Thanks/ });
  const [url, request] = submit.mock.calls[0];
  expect(url).toBe("/api/specials/submit");
  expect(JSON.parse(request.body).from).toBe("weekly-email");
  expect(request.body).not.toContain("ignored");
});

it("opens the folded fields when one of them has a mistake", async () => {
  const submit = vi.fn();
  vi.stubGlobal("fetch", submit);
  render(<SpecialSubmissionForm />);
  const folded = screen.getByLabelText("Email (optional)").closest("details")!;
  expect(folded.open).toBe(false);
  for (const [label, value] of [
    ["What is it?", "Half-price lunch"],
    ["Business name", "Example Cafe"],
    ["Your name", "Test"],
    ["WhatsApp number", "00000000"],
    ["Email (optional)", "not-an-email"],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole("button", { name: "Publish my deal" }));
  await screen.findByText("Valid email, or leave it empty");
  expect(folded.open).toBe(true);
  expect(submit).not.toHaveBeenCalled();
});
