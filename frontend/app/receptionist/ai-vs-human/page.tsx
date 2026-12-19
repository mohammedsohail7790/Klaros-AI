import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/receptionist/ai-vs-human" },
  title: "AI vs. Human Receptionist",
  description: "A cost-benefit comparison of an AI receptionist, a full-time hire and an answering agency, and when each one is the right choice.",
};

export default function AiVsHumanPage() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  eyebrow: "Comparison",
  title: "AI vs. Human Receptionist",
  lead: "A cost-benefit analysis. Which is right for your business?",
  ctas: [
    { label: "Get My AI Receptionist", href: "/contact" },
    { label: "Back to the overview", href: "/receptionist" },
  ],
  blocks: [
    {
      kind: "table",
      eyebrow: "Annual cost",
      title: "What each option costs a year.",
      intro: "Human figures are typical US estimates and will vary by city and role. Klaros AI figures are our list prices.",
      head: ["Expense", "Human FTE", "Human agency", "Klaros AI"],
      rows: [
        ["Salary / wages", "$35,000", "$24,000", "N/A"],
        ["Payroll taxes", "$2,700", "Included", "$0"],
        ["Benefits (health, PTO)", "$8,000", "Included", "$0"],
        ["Training & turnover", "$5,000", "$2,000", "$0"],
        ["Total annual cost", "$52,700", "$26,000", "$468–$1,788"],
      ],
    },
    {
      kind: "list",
      eyebrow: "A fair comparison",
      title: "When to choose a human.",
      items: ["Highly emotional calls (crisis, death claims)", "Sensitive medical or mental health matters", "Customers who refuse AI", "Very low volume (under 5 calls a day)"],
    },
    {
      kind: "list",
      title: "When to choose Klaros AI.",
      items: ["Transactional calls (booking, pricing, hours)", "Save $20,000–$50,000 a year", "Need 24/7 without shift management", "Want every call transcribed and logged in your CRM", "Fine with AI disclosure"],
    },
  ],
  closing: {
    title: "Try Klaros AI free for 14 days.",
    body: "Call your own AI receptionist. If you don't love it, keep your money.",
    cta: { label: "Get My AI Receptionist", href: "/contact" },
    secondary: { label: "Back to the overview", href: "/receptionist" },
  },
};
