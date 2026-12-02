import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/MarketingHeader", () => ({ default: () => <header /> }));
vi.mock("@/components/MarketingFooter", () => ({ default: () => <footer /> }));
vi.mock("@/components/GradientBackdrop", () => ({ default: () => null }));
import ReceptionistPage from "@/app/receptionist/page";
import AutomationPage from "@/app/automation/page";
import ConsultancyPage from "@/app/consultancy/page";

const PAGES = [
  ["Receptionist", ReceptionistPage, "Never miss another call."],
  ["Automation", AutomationPage, "Stop doing by hand what a system can do."],
  ["Consultancy", ConsultancyPage, "Know what is worth building before you build it."],
] as const;

/** Claims Hk has not confirmed for the US must not appear until confirmed. */
const FORBIDDEN = /Halla|UAE|GCC|Gulf|Arabic|AED|HIPAA|WhatsApp|Spanish|bilingual|\$\s?\d|\d+\s?%|ROI|testimonial|15 minutes/i;

describe("Klaros service pages", () => {
  it.each(PAGES)("%s has its heading and a link to /contact", (_n, Page, heading) => {
    const { container } = render(<Page />);
    expect(screen.getByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
    expect([...container.querySelectorAll("a")].some((a) => a.getAttribute("href") === "/contact")).toBe(true);
  });

  it.each(PAGES)("%s makes no unconfirmed claims", (_n, Page) => {
    const { container } = render(<Page />);
    expect(container.textContent).not.toMatch(FORBIDDEN);
  });
});
