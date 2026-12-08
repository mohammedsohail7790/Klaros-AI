import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  checkLink: vi.fn(),
  getDraft: vi.fn(),
  saveDraft: vi.fn(),
  submitAnswers: vi.fn(),
  startPayment: vi.fn(),
}));
vi.mock("@/lib/auditApi", async () => ({
  ...(await vi.importActual<typeof import("@/lib/auditApi")>("@/lib/auditApi")),
  ...api,
}));

import AuditQuestionnaire from "@/components/marketing/AuditQuestionnaire";
import AuditPay from "@/components/marketing/AuditPay";

const FUTURE = "2027-01-15T00:00:00.000Z";

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.getDraft.mockResolvedValue(null);
  api.saveDraft.mockResolvedValue("ok");
});

describe("AuditQuestionnaire", () => {
  it("shows the company, asks for the two required answers, then sends and says thanks", async () => {
    api.checkLink.mockResolvedValue({
      valid: true,
      kind: "form2",
      company: "Acme Co",
      expiresAt: FUTURE,
    });
    api.submitAnswers.mockResolvedValue(undefined);
    render(<AuditQuestionnaire token="tok123" />);
    expect(await screen.findByText(/Prepared for Acme Co/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Send my answers" }));
    expect(
      await screen.findByText(/Please tell us about your company/),
    ).toBeInTheDocument();
    expect(api.submitAnswers).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/What is your company name/), {
      target: { value: " Acme, we sell widgets " },
    });
    fireEvent.change(
      screen.getByLabelText(/How is this process currently handled/),
      { target: { value: "By hand" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Send my answers" }));
    expect(
      await screen.findByText(/Thank you. We have your answers/),
    ).toBeInTheDocument();
    expect(api.submitAnswers).toHaveBeenCalledWith("tok123", {
      a_company: "Acme, we sell widgets",
      b_process: "By hand",
    });
    expect(localStorage.getItem("klaros-audit-tok123")).toBeNull();
  });

  it("keeps answers on this device as you type", async () => {
    api.checkLink.mockResolvedValue({
      valid: true,
      kind: "form2",
      company: "Acme Co",
      expiresAt: FUTURE,
    });
    render(<AuditQuestionnaire token="tok123" />);
    await screen.findByText(/Prepared for/);
    fireEvent.change(screen.getByLabelText(/What is your company name/), {
      target: { value: "Acme" },
    });
    expect(
      JSON.parse(localStorage.getItem("klaros-audit-tok123") as string).fields,
    ).toEqual({ a_company: "Acme" });
    expect(await screen.findByText("Saved on this device")).toBeInTheDocument();
  });

  it("restores a newer copy from the server", async () => {
    api.checkLink.mockResolvedValue({
      valid: true,
      kind: "form2",
      company: "Acme Co",
      expiresAt: FUTURE,
    });
    api.getDraft.mockResolvedValue({
      savedAt: Date.now(),
      fields: { a_company: "From the server" },
    });
    render(<AuditQuestionnaire token="tok123" />);
    await waitFor(() =>
      expect(screen.getByLabelText(/What is your company name/)).toHaveValue(
        "From the server",
      ),
    );
  });

  it.each([
    [{ valid: false, expired: true }, /expired/],
    [{ valid: false }, /not valid/],
    [{ valid: true, kind: "pay", company: "Acme" }, /not valid/],
  ])("refuses a bad or wrong link %#", async (info, text) => {
    api.checkLink.mockResolvedValue(info);
    render(<AuditQuestionnaire token="tok" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(
      screen.queryByRole("button", { name: "Send my answers" }),
    ).toBeNull();
  });

  it("shows the server's error when sending fails", async () => {
    api.checkLink.mockResolvedValue({
      valid: true,
      kind: "form2",
      company: "Acme",
      expiresAt: FUTURE,
    });
    const { PublicFormError } = await import("@/lib/publicForms");
    api.submitAnswers.mockRejectedValue(
      new PublicFormError("One of the answers is too long."),
    );
    render(<AuditQuestionnaire token="tok" />);
    await screen.findByText(/Prepared for/);
    fireEvent.change(screen.getByLabelText(/What is your company name/), {
      target: { value: "x" },
    });
    fireEvent.change(
      screen.getByLabelText(/How is this process currently handled/),
      { target: { value: "y" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Send my answers" }));
    expect(
      await screen.findByText("One of the answers is too long."),
    ).toBeInTheDocument();
  });
});

describe("AuditPay", () => {
  it("shows the price and sends the client to Stripe", async () => {
    api.checkLink.mockResolvedValue({
      valid: true,
      kind: "pay",
      company: "Acme Co",
      priceAvailable: true,
      priceText: "$1,500",
      expiresAt: FUTURE,
    });
    api.startPayment.mockResolvedValue("https://checkout.stripe.com/c/pay/x");
    const original = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { href: "" },
    });
    render(<AuditPay token="tok" />);
    expect(
      await screen.findByText(/Opportunity Audit: \$1,500/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pay securely" }));
    await waitFor(() =>
      expect(window.location.href).toBe("https://checkout.stripe.com/c/pay/x"),
    );
    Object.defineProperty(window, "location", {
      configurable: true,
      value: original,
    });
  });

  it("says an invoice will follow when no online price exists", async () => {
    api.checkLink.mockResolvedValue({
      valid: true,
      kind: "pay",
      company: "Acme Co",
      priceAvailable: false,
    });
    render(<AuditPay token="tok" />);
    expect(
      await screen.findByText(/we will send you an invoice by email/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pay securely" })).toBeNull();
  });

  it("shows why payment could not start", async () => {
    api.checkLink.mockResolvedValue({
      valid: true,
      kind: "pay",
      company: "Acme",
      priceAvailable: true,
      priceText: "$1,500",
      expiresAt: FUTURE,
    });
    const { PublicFormError } = await import("@/lib/publicForms");
    api.startPayment.mockRejectedValue(
      new PublicFormError("Online payment is not set up yet."),
    );
    render(<AuditPay token="tok" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Pay securely" }),
    );
    expect(
      await screen.findByText("Online payment is not set up yet."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pay securely" })).toBeEnabled();
  });

  it("refuses a link meant for something else", async () => {
    api.checkLink.mockResolvedValue({
      valid: true,
      kind: "form2",
      company: "Acme",
    });
    render(<AuditPay token="tok" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/not valid/);
  });
});
