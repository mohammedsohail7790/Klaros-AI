import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/compare/ruby" },
  title: "Klaros AI vs. Ruby",
  description: "Pure AI versus 100% human receptionists: a side-by-side comparison of features and cost.",
};

export default function Page() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  eyebrow: "Comparison",
  title: "Klaros AI vs. Ruby",
  lead: "Pure AI versus 100% human receptionists. Competitor figures are published or estimated USD prices, may have changed, and should be checked on their site.",
  ctas: [
    { label: "Get My AI Receptionist", href: "/contact" },
    { label: "View pricing", href: "/#pricing" },
  ],
  blocks: [
    {
      kind: "table",
      eyebrow: "Features",
      title: "Feature comparison.",
      head: ["Feature", "Klaros AI Essential", "Klaros AI Professional", "Ruby"],
      rows: [
        ["Monthly price", "$39", "$149", "$140+"],
        ["Included minutes", "250", "750", "Limited"],
        ["Overage", "$0.20/min", "$0.15/min", "$0.50+/min"],
        ["Live agents", "No, pure AI", "No, pure AI", "Yes (100% human)"],
        ["24/7 coverage", "Included", "Included", "Extra cost"],
        ["Call recording", "Optional, opt-in", "Optional, opt-in", "Yes"],
        ["Live chat support", "Yes", "Yes", "No"],
        ["English and Spanish", "Included", "Included", "Extra cost"],
        ["Free trial", "14 days, no credit card", "14 days, no credit card", "Credit card required"],
      ],
    },
    {
      kind: "table",
      eyebrow: "Cost",
      title: "Cost at different call volumes.",
      intro: "Ruby figures are estimates for comparable service levels. Pricing varies by plan and features.",
      head: ["Monthly minutes", "Klaros AI Professional", "Ruby (estimated)"],
      rows: [
        ["500 minutes", "$149 (within the included minutes)", "~$350–$500"],
        ["1,000 minutes", "$186.50 ($149 + 250 × $0.15)", "~$600–$800"],
        ["2,000 minutes", "$386.50 ($149 + 1,250 × $0.15)", "~$1,000–$1,200"],
        ["4,000 minutes", "$636.50 ($149 + 3,250 × $0.15)", "~$1,800–$2,200"],
      ],
    },
    {
      kind: "cards",
      eyebrow: "Pros and cons",
      title: "Detailed breakdown.",
      columns: 2,
      items: [
        { title: "Klaros AI · Pure AI", body: "Pros: 24/7 coverage included at no extra charge; English and Spanish included; transparent per-minute overage; 14-day free trial with no credit card; call recording off by default. Con: no live human backup. Best for businesses that want 24/7 coverage and predictable low pricing without paying for human receptionists." },
        { title: "Ruby · 100% human", body: "Pros: live human receptionists on every call; call recording included; good for high-touch, relationship-based calls. Cons: significantly more expensive; 24/7 coverage and extra languages cost more; free trial requires a credit card. Best for businesses that need a live human voice on every call and have the budget for premium service." },
      ],
    },
  ],
  closing: {
    title: "Start saving today.",
    body: "14-day free trial. No credit card required. Cancel anytime.",
    cta: { label: "Get My AI Receptionist", href: "/contact" },
    secondary: { label: "View pricing", href: "/#pricing" },
  },
};
