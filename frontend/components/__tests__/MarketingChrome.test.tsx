import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/" }));

import MarketingHeader from "@/components/MarketingHeader";
import MarketingFooter from "@/components/MarketingFooter";

/** Klaros is its own product for the US market: nothing in the site header or footer sends people to Halla AI (hallaai.com). */
describe("site header and footer", () => {
  const hallaLinks = (root: HTMLElement) => [...root.querySelectorAll("a")].filter((a) => /hallaai\.com/i.test(a.getAttribute("href") ?? ""));

  it("the header has no link to Halla AI, on desktop or in the phone menu", () => {
    const { container } = render(<MarketingHeader />);
    expect(hallaLinks(container)).toEqual([]);
    expect(screen.queryByRole("group", { name: /Halla/i })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(hallaLinks(container)).toEqual([]);
    expect(container.textContent).not.toMatch(/Halla/i);
  });

  it("the header still shows the Klaros navigation", () => {
    render(<MarketingHeader />);
    for (const name of ["Receptionist", "Automation", "Consultancy", "Pricing", "About", "Sign in"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
  });

  it("the header lists the pages under Receptionist and Consultancy, and every menu link is a real address", () => {
    const { container } = render(<MarketingHeader />);
    for (const name of ["Features", "How it works", "Integrations", "Opportunity Audit", "Fit check"]) {
      expect(container.querySelector(`nav[aria-label="Main"] a[href^="/"]`)).not.toBeNull();
      expect([...container.querySelectorAll('nav[aria-label="Main"] a')].some((a) => a.textContent?.startsWith(name))).toBe(true);
    }
    for (const a of container.querySelectorAll("a")) expect(a.getAttribute("href")).toMatch(/^\//);
  });

  it("the phone menu opens with the same pages and closes on Escape", () => {
    const { container } = render(<MarketingHeader />);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(container.querySelector('nav[aria-label="Mobile"]')).not.toBeNull();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByRole("button", { name: "Open menu" })).toBeInTheDocument();
  });

  it("the footer groups links in columns, offers the fit check, and shows the contact email", () => {
    const { container } = render(<MarketingFooter />);
    for (const title of ["Services", "Receptionist", "Solutions", "Industries", "Resources", "Company"]) {
      expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: /3-Minute Fit Check/ })).toHaveAttribute("href", "/fit-check");
    expect(container.querySelector('a[href="mailto:hello@meetklaros.com"]')).not.toBeNull();
  });

  it("the footer has no Halla link or family line, and keeps the legal and contact links", () => {
    const { container } = render(<MarketingFooter />);
    expect(hallaLinks(container)).toEqual([]);
    expect(container.textContent).not.toMatch(/Halla/i);
    for (const [name, href] of [["About", "/about"], ["Security", "/security"], ["Privacy", "/privacy"], ["Terms of Use", "/terms"], ["Contact", "/contact"]] as const) {
      expect(screen.getByRole("link", { name })).toHaveAttribute("href", href);
    }
  });
});
