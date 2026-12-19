import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/opportunity-audit" },
  title: "The Opportunity Audit",
  description: "We study how your business runs and hand you a prioritized roadmap with a payoff estimate and fixed build price for each opportunity. $1,500, about one week.",
};

export default function OpportunityAuditPage() {
  return <ServicePage {...PAGE} />;
}

const FIT = { label: "Start with the 3 minute fit check", href: "/fit-check" };
const BOOK = { label: "Or book a call", href: "/consult-signup" };

const PAGE: ServicePageProps = {
  eyebrow: "Klaros AI · Consultancy",
  title: "The Opportunity Audit. Find out what to automate first.",
  lead: "We study how your business actually runs and hand you a prioritised roadmap with a payoff estimate and a fixed build price for every opportunity. $1,500, fixed, about one week.",
  chips: ["$1,500 fixed", "About one week", "A roadmap you own"],
  ctas: [FIT, BOOK],
  blocks: [
    {
      kind: "cards",
      columns: 2,
      eyebrow: "At a glance",
      title: "Price, time, what you get and how it starts.",
      items: [
        { title: "Price", body: "$1,500, fixed" },
        { title: "Time", body: "About one week" },
        { title: "You get", body: "A roadmap you own" },
        { title: "How it starts", body: "The 3 minute fit check" },
      ],
    },
    {
      kind: "steps",
      eyebrow: "How it works",
      title: "Four steps, from first question to roadmap.",
      items: [
        { title: "The fit check", body: "Three minutes, a few questions about your business. We reply by email within 3 business days." },
        { title: "Your questionnaire", body: "If we are a good match, we email you a longer questionnaire about how your operations run. It takes about 20 minutes." },
        { title: "We prepare your audit", body: "We study your answers and conduct your audit. It takes about a week. If we need more detail to complete it, we may ask you for a short virtual meeting. A meeting is not mandatory, and you do not need to prepare anything." },
        { title: "You receive your audit", body: "A prioritised roadmap with a payoff estimate and a fixed build price for every opportunity, or a plain \"not worth it\". The roadmap is yours." },
      ],
    },
    {
      kind: "cards",
      eyebrow: "What you get",
      title: "A roadmap you can act on the same week.",
      items: [
        { title: "Where your hours go", body: "The tasks that eat the most time and money, with the hours and dollars behind each one." },
        { title: "What AI can take over", body: "Each opportunity is rated for payoff and effort, and the ones that are not viable are marked as such." },
        { title: "A fixed price for every line", body: "Builds are priced per item, from $3,000 up to $20,000 depending on scope, and valid for 30 days." },
        { title: "An order to build in", body: "What to do first, what can wait, and what to leave alone. You can build it with us, with another vendor or with your own team." },
      ],
    },
    {
      kind: "gallery",
      eyebrow: "See a real audit",
      title: "A real 4-page sample report.",
      intro: "Generated from the same engine we use for a real client, with placeholder business data, so you know exactly what you're paying for.",
      items: [
        { src: "/sample-audit/preview-1-cover.png", alt: "Sample Klaros AI Opportunity Audit — cover page" },
        { src: "/sample-audit/preview-2-findings.png", alt: "Sample Klaros AI Opportunity Audit — findings and opportunities" },
        { src: "/sample-audit/preview-3-roadmap.png", alt: "Sample Klaros AI Opportunity Audit — proposed roadmap" },
        { src: "/sample-audit/preview-4-investment.png", alt: "Sample Klaros AI Opportunity Audit — project investment" },
      ],
      downloadCta: { label: "Download the full sample PDF", href: "/sample-audit/klaros-ai-sample-opportunity-audit.pdf" },
    },
    {
      kind: "faq",
      title: "Questions owners ask before they start.",
      items: [
        { q: "Do I have to buy a build afterwards?", a: "No. The roadmap is yours whether we build it or not. You can take it to another vendor or to your own team." },
        { q: "What if the audit finds nothing worth automating?", a: "We tell you plainly. A line that does not pay back is marked \"not worth it\" rather than sold to you." },
        { q: "What do I need to prepare?", a: "Nothing beyond answering the questionnaire, which takes about 20 minutes. If we need more detail we may ask for a short virtual meeting, but it is not mandatory." },
        { q: "How long are the build prices valid?", a: "The fixed price for each line in your roadmap is valid for 30 days. You approve the exact price in writing before any build starts." },
        { q: "What does it cost?", a: "The Opportunity Audit is $1,500, fixed. Builds are priced per item in your roadmap, from $3,000 to $20,000 depending on scope." },
      ],
    },
  ],
  closing: {
    title: "Start with the fit check.",
    body: "Three minutes. If an audit makes sense for you, we tell you what happens next by email.",
    cta: { label: "Take the 3-Minute Fit Check", href: "/fit-check" },
    secondary: { label: "hello@meetklaros.com", href: "mailto:hello@meetklaros.com" },
  },
};
