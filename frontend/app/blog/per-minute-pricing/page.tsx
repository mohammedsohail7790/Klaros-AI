import type { Metadata } from "next";
import ArticlePage, { type ArticleProps } from "@/components/marketing/ArticlePage";

export const metadata: Metadata = {
  alternates: { canonical: "/blog/per-minute-pricing" },
  title: "Why Per-Minute Pricing Is Fairer Than Per-Call",
  description: "A detailed breakdown with a worked example of per-minute versus per-call pricing.",
};

export default function Page() {
  return <ArticlePage {...ARTICLE} />;
}

const ARTICLE: ArticleProps = {
  title: "Why Per-Minute Pricing Is Fairer Than Per-Call",
  lead: "A detailed breakdown with a worked example.",
  meta: "Published January 25, 2025 · 5 min read",
  sections: [
    {
      callout: { label: "The short answer:", text: "per-minute pricing is fairer because you only pay for what you use. Per-call pricing charges the same for a 30-second call as a 10-minute call." },
    },
    {
      heading: "The problem with per-call pricing",
      paragraphs: [
        "Many AI receptionist services charge per call. In practice, a 30-second spam call costs $1.50, the same as a 10-minute customer consultation.",
        "Per-call pricing only makes sense for the long call. For everything shorter, you overpay.",
      ],
    },
    {
      heading: "The Klaros AI approach",
      paragraphs: ["Klaros AI charges per minute, not per call, and never charges for spam."],
      bullets: [
        "You only pay for what you use. Short calls cost less. Long calls cost more, which means you are having meaningful conversations with customers.",
        "Spam calls cost nothing. Our AI detects and drops spam within seconds, and you are not charged for it.",
        "Predictable costs. You know exactly what you are paying for, with no hidden fees.",
        "Fair to your business. A 30-second appointment confirmation should not cost the same as a detailed consultation.",
      ],
    },
    {
      heading: "A worked example",
      paragraphs: [
        "A clinic receives 200 calls a month. 60% are spam and 40% are real calls averaging 4 minutes. The figures are illustrative, using $0.15 a minute and $1.50 a call.",
      ],
      bullets: [
        "Per-call pricing: 200 calls × $1.50 = $300 a month.",
        "Per-minute pricing with spam not charged: 80 real calls × 4 minutes × $0.15 = $48 a month.",
        "Annual saving: $3,024 a year.",
      ],
    },
  ],
  cta: { title: "Ready to start saving?", label: "Get My AI Receptionist", href: "/contact" },
};
