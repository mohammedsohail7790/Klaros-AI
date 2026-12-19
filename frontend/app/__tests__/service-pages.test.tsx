import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/MarketingHeader", () => ({ default: () => <header /> }));
vi.mock("@/components/MarketingFooter", () => ({ default: () => <footer /> }));
vi.mock("@/components/GradientBackdrop", () => ({ default: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/" }));
import ReceptionistPage from "@/app/receptionist/page";
import AutomationPage from "@/app/automation/page";
import ConsultancyPage from "@/app/consultancy/page";

const PAGES = [
  ["Receptionist", ReceptionistPage, "Your Business Deserves an AI That Never Sleeps"],
  ["Automation", AutomationPage, "Your Team Shouldn't Run on Copy-Paste"],
  ["Consultancy", ConsultancyPage, "Custom software & AI automation for small and mid-sized businesses."],
] as const;

/** These pages are the US Call IQ / Halla copy rebranded: no leftover old brand names, no Gulf wording. */
const FORBIDDEN = /Halla|Call IQ|calliq|UAE|GCC|Gulf|Arabic|AED|HIPAA/i;

describe("Klaros service pages", () => {
  it.each(PAGES)("%s has its heading and a way to get started", (_n, Page, heading) => {
    const { container } = render(<Page />);
    expect(screen.getByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
    expect([...container.querySelectorAll("a")].some((a) => /^\/(contact|consult-signup|fit-check)$|calliqlabs\.com\/signup/.test(a.getAttribute("href") ?? ""))).toBe(true);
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
    for (const h of ["/receptionist", "/automation", "/consultancy", "/contact"]) expect(hrefs).toContain(h);
    expect(hrefs.filter((h) => /^https?:/.test(h) || /halla|calliq/i.test(h))).toEqual([]);
    expect(container.textContent).not.toMatch(FORBIDDEN);
    expect(container.textContent).toMatch(/\$1,500/);
  });

  it("offers the self-serve idea form as a second path under the hero CTAs", () => {
    render(<HomePage />);
    expect(screen.getByLabelText("What are you building?")).toBeInTheDocument();
  });

  it.each(PAGES)("%s does not show the home page's self-serve idea form", (_n, Page) => {
    render(<Page />);
    expect(screen.queryByLabelText("What are you building?")).not.toBeInTheDocument();
  });
});

import FeaturesPage from "@/app/receptionist/features/page";
import HowItWorksPage from "@/app/receptionist/how-it-works/page";
import CompliancePage from "@/app/receptionist/compliance/page";
import IntegrationsPage from "@/app/receptionist/integrations/page";
import ForwardingPage from "@/app/receptionist/forwarding/page";
import RoiPage from "@/app/receptionist/roi/page";
import FaqPage from "@/app/receptionist/faq/page";
import AiVsHumanPage from "@/app/receptionist/ai-vs-human/page";

const SUB_PAGES = [
  ["Features", FeaturesPage],
  ["How it works", HowItWorksPage],
  ["Compliance", CompliancePage],
  ["Integrations", IntegrationsPage],
  ["Forwarding", ForwardingPage],
  ["ROI", RoiPage],
  ["FAQ", FaqPage],
  ["AI vs human", AiVsHumanPage],
] as const;

/** HIPAA is allowed on the compliance page only, as a warning to clinics, never as a claim. */
const SUB_FORBIDDEN = /Halla|Call IQ|calliq|UAE|GCC|Gulf|Arabic|AED|\bSAR\b|\be&|\bstc\b|Mobily|\bZain\b/i;

describe("Klaros receptionist sub-pages", () => {
  it.each(SUB_PAGES)("%s has a heading, a way to get started, and no old brand or Gulf wording", (_n, Page) => {
    const { container } = render(<Page />);
    expect(screen.getAllByRole("heading", { level: 1 }).length).toBe(1);
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
    expect(hrefs).toContain("/contact");
    expect(hrefs.filter((h) => /^https?:/.test(h) || /halla|calliq/i.test(h))).toEqual([]);
    expect(container.textContent).not.toMatch(SUB_FORBIDDEN);
  });
});

import SolutionsPage from "@/app/solutions/page";
import AnsweringPage from "@/app/solutions/answering/page";
import SchedulingPage from "@/app/solutions/scheduling/page";
import MessagesPage from "@/app/solutions/messages/page";
import RoutingPage from "@/app/solutions/routing/page";
import MultilingualPage from "@/app/solutions/multilingual/page";
import AfterHoursPage from "@/app/solutions/afterhours/page";
import ScreeningPage from "@/app/solutions/screening/page";
import LeadsPage from "@/app/solutions/leads/page";

const SOLUTION_PAGES = [
  ["Solutions", SolutionsPage],
  ["Answering", AnsweringPage],
  ["Scheduling", SchedulingPage],
  ["Messages", MessagesPage],
  ["Routing", RoutingPage],
  ["Multilingual", MultilingualPage],
  ["After hours", AfterHoursPage],
  ["Screening", ScreeningPage],
  ["Leads", LeadsPage],
] as const;

describe("Klaros solution pages", () => {
  it.each(SOLUTION_PAGES)("%s has a heading, a way to get started, and no old brand or Gulf wording", (_n, Page) => {
    const { container } = render(<Page />);
    expect(screen.getAllByRole("heading", { level: 1 }).length).toBe(1);
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
    expect(hrefs).toContain("/contact");
    expect(hrefs.filter((h) => /^https?:/.test(h) || /halla|calliq/i.test(h))).toEqual([]);
    expect(container.textContent).not.toMatch(SUB_FORBIDDEN);
    expect(container.textContent).not.toMatch(/[\u0600-\u06FF]/);
  });
});

import IndustriesPage from "@/app/industries/page";
import IndClinics from "@/app/industries/clinics/page";
import IndLegal from "@/app/industries/legal/page";
import IndInsurance from "@/app/industries/insurance/page";
import IndRealtors from "@/app/industries/realtors/page";
import IndEducation from "@/app/industries/education/page";
import IndHospitality from "@/app/industries/hospitality/page";
import IndAutomotive from "@/app/industries/automotive/page";
import IndHvac from "@/app/industries/hvac/page";
import IndMedicalTourism from "@/app/industries/medical-tourism/page";
import IndDropshipping from "@/app/industries/dropshipping/page";

const INDUSTRY_PAGES = [
  ["Industries", IndustriesPage],
  ["clinics", IndClinics],
  ["legal", IndLegal],
  ["insurance", IndInsurance],
  ["realtors", IndRealtors],
  ["education", IndEducation],
  ["hospitality", IndHospitality],
  ["automotive", IndAutomotive],
  ["hvac", IndHvac],
  ["medical-tourism", IndMedicalTourism],
  ["dropshipping", IndDropshipping],
] as const;

describe("Klaros industry pages", () => {
  it.each(INDUSTRY_PAGES)("%s has a heading, a way to get started, and no old brand or Gulf wording", (_n, Page) => {
    const { container } = render(<Page />);
    expect(screen.getAllByRole("heading", { level: 1 }).length).toBe(1);
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
    expect(hrefs).toContain("/contact");
    expect(hrefs.filter((h) => /^https?:/.test(h) || /halla|calliq/i.test(h))).toEqual([]);
    expect(container.textContent).not.toMatch(SUB_FORBIDDEN);
    expect(container.textContent).not.toMatch(/[\u0600-\u06FF]|Dubai|Saudi|Emirat|free zone|Riyadh|Abu Dhabi/i);
  });
});

import Bl0 from "@/app/blog/page";
import Bl1 from "@/app/blog/emergency-calls/page";
import Bl2 from "@/app/blog/ai-disclosure/page";
import Bl3 from "@/app/blog/crm-integrations/page";
import Bl4 from "@/app/blog/per-minute-pricing/page";
import Bl5 from "@/app/compare/smith-ai/page";
import Bl6 from "@/app/compare/ruby/page";

const BLOG_PAGES = [
  ["blog", Bl0],
  ["blog/emergency-calls", Bl1],
  ["blog/ai-disclosure", Bl2],
  ["blog/crm-integrations", Bl3],
  ["blog/per-minute-pricing", Bl4],
  ["compare/smith-ai", Bl5],
  ["compare/ruby", Bl6],
] as const;

describe("Klaros blog and comparison pages", () => {
  it.each(BLOG_PAGES)("%s has one heading, only Klaros links, and no old brand or Gulf wording", (_n, Page) => {
    const { container } = render(<Page />);
    expect(screen.getAllByRole("heading", { level: 1 }).length).toBe(1);
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
    expect(hrefs.filter((h) => /^https?:/.test(h) || /halla|calliq/i.test(h))).toEqual([]);
    expect(container.textContent).not.toMatch(SUB_FORBIDDEN);
    expect(container.textContent).not.toMatch(/[\u0600-\u06FF]|Dubai|Saudi|Emirat|free zone|Riyadh|Abu Dhabi|Federal Decree/i);
  });
});

import OppAudit from "@/app/opportunity-audit/page";
import FitCheck from "@/app/fit-check/page";
import ConsultSignup from "@/app/consult-signup/page";

vi.mock("@/lib/api", () => ({ sendContactMessage: vi.fn() }));

describe("Klaros consultancy lead pages", () => {
  it.each([
    ["opportunity-audit", OppAudit],
    ["fit-check", FitCheck],
    ["consult-signup", ConsultSignup],
  ] as const)("%s has one heading, only Klaros links, USD and no old brand or Gulf wording", (_n, Page) => {
    const { container } = render(<Page />);
    expect(screen.getAllByRole("heading", { level: 1 }).length).toBe(1);
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
    expect(hrefs.filter((h) => /^https?:/.test(h) || /halla|calliq/i.test(h))).toEqual([]);
    expect(container.textContent).not.toMatch(SUB_FORBIDDEN);
    expect(container.textContent).not.toMatch(/[؀-ۿ]|Dubai|Saudi|Emirat|free zone|Riyadh|Abu Dhabi|dirham|WhatsApp/i);
  });

  it("the audit page says the meeting is optional and shows $1,500", () => {
    const { container } = render(<OppAudit />);
    expect(container.textContent).toMatch(/\$1,500/);
    expect(container.textContent).toMatch(/not mandatory/i);
  });

  it("the fit check and call forms need a name, an email and consent before they send", () => {
    for (const Page of [FitCheck, ConsultSignup]) {
      const { unmount } = render(<Page />);
      expect(screen.getByRole("button", { name: /send my answers|book a call/i })).toBeDisabled();
      unmount();
    }
  });
});
