import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/blog" },
  title: "Blog",
  description: "Insights on AI receptionists, call handling, scheduling and growth for US small businesses, from the Klaros AI team.",
};

export default function BlogPage() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  eyebrow: "Blog",
  title: "Klaros AI Blog",
  lead: "Insights on AI receptionists, call handling, and growth.",
  ctas: [
    { label: "Get My AI Receptionist", href: "/contact" },
    { label: "View pricing", href: "/#pricing" },
  ],
  blocks: [
    {
      kind: "cards",
      eyebrow: "01 · All articles",
      title: "Read the latest.",
      items: [
        { tag: "Guide", title: "AI vs. Human Receptionist: The Cost-Benefit Analysis", body: "We crunch the numbers. For most small businesses, pure AI wins. Read why.", href: "/receptionist/ai-vs-human", linkLabel: "Read" },
        { tag: "Mar 1, 2025", title: "How to Handle Emergency Calls with an AI Receptionist", body: "Emergency calls require speed and empathy. Here is a proven setup.", href: "/blog/emergency-calls", linkLabel: "Read" },
        { tag: "Dec 2026", title: "AI Disclosure and Call Recording: What to Tell Callers", body: "What to tell callers, when to get consent, and what to ask about your data.", href: "/blog/ai-disclosure", linkLabel: "Read" },
        { tag: "Feb 20, 2025", title: "7 CRM Integrations That Will Double Your Lead Conversion", body: "Zapier plus Klaros AI plus these CRMs means automatic follow-up that never sleeps.", href: "/blog/crm-integrations", linkLabel: "Read" },
        { tag: "Jan 25, 2025", title: "Why Per-Minute Pricing Is Fairer Than Per-Call", body: "A detailed breakdown with a worked example.", href: "/blog/per-minute-pricing", linkLabel: "Read" },
        { tag: "Guide", title: "Call Forwarding Guides for Every Carrier", body: "Step-by-step for AT&T, Verizon, T-Mobile and business phone systems.", href: "/receptionist/forwarding", linkLabel: "Read" },
      ],
    },
  ],
  closing: {
    title: "Try it free for 14 days.",
    body: "No credit card. All features are unlocked during your trial.",
    cta: { label: "Get My AI Receptionist", href: "/contact" },
  },
};
