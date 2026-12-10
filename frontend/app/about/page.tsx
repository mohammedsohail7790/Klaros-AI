import type { Metadata } from "next";
import LegalPage, { LegalSection } from "@/components/LegalPage";

export const metadata: Metadata = {
  alternates: { canonical: "/about" },
  title: "About Klaros AI",
  description: "Klaros AI is a lean team of business owners and AI engineers building AI consultancy, business automation and an AI receptionist for growing US businesses.",
};

const SECTIONS: LegalSection[] = [
  {
    heading: "Our story",
    body: [
      "Klaros AI was founded in 2025 by former business owners and AI engineers. We kept seeing the same pattern: capable teams losing hours and revenue to work that never needed a human in the first place. Missed calls, manual follow-ups, disconnected systems, leads that went cold. Not from lack of effort, but because the people running the business were busy running it. AI can close that gap, if it is chosen well, built properly, and running inside live operations.",
      "That is why Klaros AI is three things working together: an AI Consultancy that finds what is worth building, an AI Business Automation layer that connects your CRM, scheduling, quoting and invoicing, and an AI Receptionist that makes sure every call and message gets answered. Same team, same AI stack, one point of contact.",
    ],
  },
  {
    heading: "Proven tools, not theory",
    body: [
      "Our AI Receptionist and AI Business Automation are working products you can test today. Our consultancy advice comes from what already works.",
    ],
  },
  {
    heading: "An AI engineer, not just software",
    body: [
      "Every engagement is built by an AI engineer who maps your actual operations, then configures the receptionist, automation or roadmap to fit. Not a self-serve tool you are left to configure alone.",
    ],
  },
  {
    heading: "Transparency by choice",
    body: [
      "We recommend clear AI disclosure on every call, chat and message. It builds trust and keeps you compliant.",
    ],
  },
  {
    heading: "One point of contact",
    body: [
      "Receptionist, automation, consultancy, or all three: one team, one AI stack. You are never bounced between departments to get an answer.",
    ],
  },
  {
    heading: "Our commitments",
    body: [
    ],
    bullets: [
      "14-day free trial: no credit card, no questions asked.",
      "No-pressure diagnostic call: a clear look at what we would build first, whether that is a receptionist, an automation or a full roadmap. No obligation.",
      "No hidden fees: every service is quoted upfront. What you see is what you pay.",
      "US-based support: live chat 9am to 5pm Eastern Time, email 24/7.",
    ],
  },
];

export default function AboutPage() {
  return (
    <LegalPage
      title="About Klaros AI"
      intro="A lean team of business owners and AI engineers, building the AI systems that growing businesses across the United States need and putting them to work from day one."
      sections={SECTIONS}
    />
  );
}
