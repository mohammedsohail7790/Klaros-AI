import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/MarketingHeader", () => ({ default: () => <header /> }));
vi.mock("@/components/MarketingFooter", () => ({ default: () => <footer /> }));
vi.mock("@/components/GradientBackdrop", () => ({ default: () => null }));
import ReceptionistPage from "@/app/receptionist/page";
import AutomationPage from "@/app/automation/page";
import ConsultancyPage from "@/app/consultancy/page";

const PAGES = [
  ["Receptionist", ReceptionistPage, "Your Business Deserves an AI That Never Sleeps"],
  ["Automation", AutomationPage, "Your Team Shouldn't Run on Copy-Paste"],
  ["Consultancy", ConsultancyPage, "We design, build and run the AI systems your business depends on."],
] as const;

/** These pages are the US Call IQ / Halla copy rebranded: no leftover old brand names, no Gulf wording. */
const FORBIDDEN = /Halla|Call IQ|calliq|UAE|GCC|Gulf|Arabic|AED|HIPAA/i;

describe("Klaros service pages", () => {
  it.each(PAGES)("%s has its heading and a way to get started", (_n, Page, heading) => {
    const { container } = render(<Page />);
    expect(screen.getByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
    expect([...container.querySelectorAll("a")].some((a) => /^\/contact$|calliqlabs\.com\/signup/.test(a.getAttribute("href") ?? ""))).toBe(true);
  });

  it.each(PAGES)("%s links nowhere outside Klaros (no hallaai or calliq links)", (_n, Page) => {
    const { container } = render(<Page />);
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
    expect(hrefs.filter((h) => /^https?:/.test(h) || /halla|calliq/i.test(h))).toEqual([]);
  });

  it.each(PAGES)("%s has no old brand or Gulf wording", (_n, Page) => {
    const { container } = render(<Page />);
    expect(container.textContent).not.toMatch(FORBIDDEN);
  });
});

import HomePage from "@/app/page";

describe("Klaros landing page", () => {
  it("follows the Halla AI structure with Klaros wording, links to the three services, and stays standalone", () => {
    const { container } = render(<HomePage />);
    expect(screen.getByRole("heading", { level: 1, name: "We design, build and run the AI systems your business depends on." })).toBeInTheDocument();
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
    for (const h of ["/receptionist", "/automation", "/consultancy", "/build", "/contact"]) expect(hrefs).toContain(h);
    expect(hrefs.filter((h) => /^https?:/.test(h) || /halla|calliq/i.test(h))).toEqual([]);
    expect(container.textContent).not.toMatch(FORBIDDEN);
    expect(container.textContent).toMatch(/\$1,500/);
  });
});
