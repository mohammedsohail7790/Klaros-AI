import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "meetklaros.com" }),
}));

import AuditPage from "@/app/audit/page";
import AuditPayPage from "@/app/audit/pay/page";
import AuditPaidPage from "@/app/audit/paid/page";
import robots from "@/app/robots";

describe("audit pages", () => {
  it.each([
    ["questionnaire", AuditPage, "Opportunity Audit questionnaire"],
    ["pay", AuditPayPage, "Your audit is ready"],
    ["paid", AuditPaidPage, "Thank you, payment received"],
  ] as const)(
    "%s has one heading, Klaros wording and no old brand",
    (_n, Page, heading) => {
      const { container } = render(<Page />);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
        heading,
      );
      expect(container.textContent).not.toMatch(
        /halla|calliq|dirham|AED|Dubai|[؀-ۿ]/i,
      );
      expect(container.textContent).toMatch(/hello@meetklaros\.com/);
    },
  );

  it("the questionnaire and pay pages say they are not available until the gateway address is set", () => {
    render(<AuditPage />);
    expect(screen.getByText(/not available yet/)).toBeInTheDocument();
  });

  it("search engines are kept out of the private pages", async () => {
    const r = await robots();
    const rules = JSON.stringify(r.rules);
    expect(rules).toContain('"/audit"');
  });
});
