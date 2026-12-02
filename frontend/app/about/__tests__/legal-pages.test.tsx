import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/MarketingHeader", () => ({ default: () => <header /> }));
vi.mock("@/components/MarketingFooter", () => ({ default: () => <footer /> }));
vi.mock("@/components/GradientBackdrop", () => ({ default: () => null }));
import AboutPage from "@/app/about/page";
import SecurityPage from "@/app/security/page";
import PrivacyPage from "@/app/privacy/page";
import TermsPage from "@/app/terms/page";

const PAGES = [
  ["About", AboutPage, "About Klaros AI"],
  ["Security", SecurityPage, "Security"],
  ["Privacy", PrivacyPage, "Privacy Policy"],
  ["Terms", TermsPage, "Terms of Use"],
] as const;

describe("Klaros company pages (US market)", () => {
  it.each(PAGES)("%s has its heading", (_n, Page, heading) => {
    render(<Page />);
    expect(screen.getByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
  });

  it.each(PAGES)("%s names Klaros, never Halla as the company, and has nothing about the UAE or GCC", (_n, Page) => {
    const { container } = render(<Page />);
    const text = container.textContent ?? "";
    expect(text).toMatch(/Klaros/);
    expect(text).not.toMatch(/\b(UAE|GCC|Emirates|Dubai|Middle East|dirham|AED|VAT)\b/i);
    expect(text).not.toMatch(/Halla AI is the brand|Halla AI was founded|Halla AI Partner|hallaai\.com/i);
  });

  it("the security page shows the data-protection table with the US data location", () => {
    render(<SecurityPage />);
    expect(screen.getByRole("columnheader", { name: "Safeguard" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "Data location" })).toBeInTheDocument();
    expect(screen.getByText(/in the United States/)).toBeInTheDocument();
  });

  it("the privacy policy keeps Klaros's own consent rule for patient information", () => {
    render(<PrivacyPage />);
    expect(screen.getByText(/never sends a person's identifiable details to a clinic/i)).toBeInTheDocument();
  });

  it("the terms keep the not-a-healthcare-provider notice and name North Carolina law", () => {
    render(<TermsPage />);
    expect(screen.getByText(/not a healthcare provider/i)).toBeInTheDocument();
    expect(screen.getByText(/State of North Carolina, USA\. The parties/)).toBeInTheDocument();
  });
});
