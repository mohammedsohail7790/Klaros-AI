import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/compare/smith-ai" },
  title: "Klaros AI vs. Smith.ai",
  description: "An honest, side-by-side comparison of a pure AI receptionist and a hybrid human-AI service.",
};

export default function Page() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  eyebrow: "Comparison",
  title: "Klaros AI vs. Smith.ai",
  lead: "An honest, side-by-side comparison. Pure AI versus hybrid human-AI. Competitor figures are published or estimated USD prices, may have changed, and should be checked on their site.",
  ctas: [
    { label: "Get My AI Receptionist", href: "/contact" },
    { label: "View pricing", href: "/#pricing" },
  ],
  blocks: [
    {
      kind: "table",
      eyebrow: "Features",
      title: "Feature comparison.",
      head: ["Feature", "Klaros AI Essential", "Klaros AI Professional", "Smith.ai"],
      rows: [
        ["Monthly price", "$39", "$149", "$97.50+"],
        ["Included minutes", "250", "750", "Per-call pricing"],
        ["Overage", "$0.20/min", "$0.15/min", "Per-call fees"],
        ["Live agents", "No, pure AI", "No, pure AI", "Yes (hybrid)"],
        ["Call recording", "Optional, opt-in", "Optional, opt-in", "Yes"],
        ["Live chat support", "Yes", "Yes", "Higher plans"],
        ["Free trial", "14 days, no credit card", "14 days, no credit card", "Credit card required"],
      ],
    },
    {
      kind: "table",
      eyebrow: "Cost",
      title: "Cost at different call volumes.",
      intro: "Smith.ai figures are estimates based on published plans.",
      head: ["Monthly minutes", "Klaros AI Professional", "Smith.ai (estimated)"],
      rows: [
        ["500 minutes", "$149 (within the included minutes)", "~$250–$400"],
        ["1,000 minutes", "$186.50 ($149 + 250 × $0.15)", "~$400–$700"],
        ["2,000 minutes", "$386.50 ($149 + 1,250 × $0.15)", "~$500–$1,000"],
        ["4,000 minutes", "$636.50 ($149 + 3,250 × $0.15)", "~$900–$1,800"],
      ],
    },
    {
      kind: "cards",
      eyebrow: "Pros and cons",
      title: "Detailed breakdown.",
      columns: 2,
      items: [
        { title: "Klaros AI · Pure AI", body: "Pros: 100% AI, so no live-agent costs; transparent per-minute overage; 14-day free trial with no credit card; call recording off by default; English and Spanish on every plan. Con: no live human backup option. Best for small to medium businesses that want pure AI at a predictable, low cost." },
        { title: "Smith.ai · Hybrid", body: "Pros: hybrid AI and live agents for complex calls; call recording included; good for high-touch customer service. Cons: significantly more expensive at scale; per-call pricing is less predictable; live agents mean higher base costs. Best for businesses that need live human agents for complex calls and will pay a premium." },
      ],
    },
    {
      kind: "cards",
      eyebrow: "When to choose each",
      title: "Which is right for you?",
      columns: 2,
      items: [
        { title: "Choose Klaros AI if", body: "You want pure AI at a fraction of the cost of live agents. Your calls are mostly transactional (booking, pricing, hours). You want predictable per-minute pricing and a free trial without a credit card. You want call recording off by default." },
        { title: "Choose Smith.ai if", body: "You specifically need live human agents for complex calls. Your calls involve sensitive or highly emotional situations. You require call recording for compliance or training. You prefer a hybrid AI and human model." },
      ],
    },
  ],
  closing: {
    title: "Experience a pure AI receptionist.",
    body: "14-day free trial. No credit card required. Cancel anytime.",
    cta: { label: "Get My AI Receptionist", href: "/contact" },
    secondary: { label: "View pricing", href: "/#pricing" },
  },
};
