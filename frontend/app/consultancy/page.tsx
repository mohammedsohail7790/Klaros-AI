import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  title: "AI Consultancy | Klaros AI",
  description: "End-to-end AI systems and implementation for US businesses: an AI receptionist, automation that connects your workflows and CRM, and a roadmap that sets the order.",
};

export default function ConsultancyPage() {
  return <ServicePage {...PAGE} />;
}

const BOOK = { label: "Book a Call", href: "/consult-signup" };
const FIT = { label: "Take 3 Min Fit Check", href: "/fit-check" };

const PAGE: ServicePageProps = {
  eyebrow: "Klaros AI · End-to-End AI Systems & Implementation",
  title: "We design, build and run the AI systems your business depends on.",
  lead: "An AI receptionist that answers every call, automation that connects your workflows and CRM, and a roadmap that sets the order. Priced up front. Yours to keep.",
  chips: ["Fixed price", "Fixed timeline", "In writing"],
  ctas: [BOOK, FIT],
  blocks: [
    {
      kind: "cards",
      columns: 2,
      eyebrow: "At a glance",
      title: "Who it is for, how it starts, what you keep.",
      items: [
        { title: "Who is it for", body: "Owner-led businesses in the USA" },
        { title: "How it starts", body: "A 3 minute fit check, then a fixed-price audit and a roadmap you own" },
        { title: "What we build", body: "Custom software, internal workflows, pipeline engines" },
        { title: "What you keep", body: "Everything. Code, data, accounts, documentation" },
      ],
    },
    {
      kind: "cards",
      eyebrow: "One partner · three ways to start",
      title: "Start with the system that fixes your biggest bottleneck.",
      items: [
        { tag: "01", title: "AI Consultancy", body: "Strategy, Roadmaps & Audits. A fixed-price audit and a prioritised roadmap you own, whether we build it or not." },
        { tag: "02", title: "AI Automation", body: "Back-End Workflow & CRM Engines. Connects your CRM, accounting and operations so every record is entered once and every follow-up runs on its own.", href: "/automation", linkLabel: "See AI Automation" },
        { tag: "03", title: "AI Receptionist", body: "24/7 Voice Agents. Answers every call in English and Spanish, books appointments and routes urgent cases to your team. Live in 15 minutes.", href: "/receptionist", linkLabel: "See the AI Receptionist" },
      ],
    },
    {
      kind: "stats",
      items: [
        { value: "10 days", label: "To build one automation" },
        { value: "15 min", label: "Receptionist, to go live" },
        { value: "3 min", label: "Fit check to a direct answer" },
        { value: "1 week", label: "Opportunity Audit and roadmap" },
      ],
    },
    {
      kind: "steps",
      eyebrow: "How it works",
      title: "Four steps. Each one has the price on the table.",
      items: [
        { title: "The fit check", body: "Answer a few questions about your business. In three minutes you get a direct answer on where AI pays back first." },
        { title: "The Opportunity Audit", body: "We study how you actually run. Once you have answered our questionnaire, we conduct the audit. If we need more detail to complete it, we will ask you for a short virtual meeting. You get a prioritised roadmap with a payoff estimate and a fixed build price for each item, or a straight \"not worth it\". The roadmap is yours." },
        { title: "The build", body: "We build what the roadmap says, at the price and timeline agreed in writing. An automation takes about 10 days. The AI Receptionist goes live in 15 minutes." },
        { title: "Run and support", body: "After launch we monitor, fix and make small changes so it keeps working as your business changes. The monthly support fee is agreed before the build starts." },
      ],
    },
    {
      kind: "table",
      eyebrow: "Pricing",
      title: "Fixed price. Fixed timeline. In writing.",
      head: ["Service", "What you get", "Timeline", "Price"],
      rows: [
        ["Fit check", "A short questionnaire and a direct answer on where AI pays back first.", "3 minutes", "Free, no obligation"],
        ["Opportunity Audit", "A prioritised roadmap with payoff estimates and a fixed build price for every line. Yours to keep.", "About 1 week", "$1,500 fixed"],
        ["Automation build", "One workflow built on our proven core, customised to how you run, connected to your tools and handed over.", "About 10 days", "$3,000 to $20,000 per build, one-time, by scope"],
        ["AI Receptionist", "Answers every call in English and Spanish, books appointments and routes urgent cases.", "Live in 15 minutes", "From $39 per month"],
        ["Monthly support", "Bug fixes are free for the first 30 days. After that, monitoring, fixes and small changes so it keeps working as your business changes.", "From month 2", "$1,500 per month"],
      ],
    },
    {
      kind: "list",
      eyebrow: "Who is it for",
      title: "Built for owner-led businesses where one lost lead hurts.",
      intro: "You are an owner-led business selling high-ticket services. One lead is worth thousands, so a slow reply or a forgotten follow-up is expensive.",
      items: [
        "Real estate brokerages & developers",
        "Law & accounting firms",
        "Insurance & mortgage brokers",
        "Construction & MEP contractors",
        "Logistics & freight",
        "Recruitment & staffing",
        "Property & facilities management",
        "Automotive & equipment dealers",
      ],
      note: "Not for you if you want a six-month transformation programme, a steering committee or a 40-slide deck.",
    },
    {
      kind: "faq",
      title: "Common questions about Klaros AI.",
      items: [
        {
          q: "What services does Klaros AI provide?",
          a: "Klaros AI provides three core pillars of artificial intelligence implementation for small and medium businesses: (1) AI Consultancy: strategic digital transformation, operations optimisation, and custom AI systems; (2) AI Receptionist: a 24/7 voice front-desk agent that answers calls, books appointments, and captures leads; (3) AI Business Automation: end-to-end backend integrations, including automated CRM logging, invoicing workflows, and calendar synchronisation.",
        },
        {
          q: "What is involved in Klaros AI's consultancy engagements?",
          a: "Our consultancy practice audits how your operations run today. We design custom AI roadmaps, build proprietary automation pipelines, and integrate secure LLM systems tailored to your data and compliance needs. The Opportunity Audit takes about 1 week at a fixed price of $1,500. The customised builds that follow take 2 to 6 weeks depending on scope, from $3,000 to $20,000.",
        },
        {
          q: "How does the Klaros AI Receptionist handle calls?",
          a: "It answers inbound phone calls instantly, 24/7/365, with zero hold music and no human agents. It automatically detects the caller's language and switches between English and Spanish.",
        },
        {
          q: "Does the AI receptionist book appointments directly?",
          a: "Yes. It checks your real-time availability and schedules, reschedules, or cancels appointments directly in Google Calendar, Outlook, or Calendly.",
        },
        {
          q: "What systems can Klaros AI automate and connect to?",
          a: "Klaros AI connects directly to HubSpot and your calendar systems, and to Salesforce, Pipedrive and other CRMs through Zapier. For custom workflows, it links to 5,000+ apps via Zapier and custom webhooks to handle automated invoicing, lead scoring, and team notifications. An AI Business Automation build is delivered in about 10 days, from $3,000 to $20,000 depending on scope.",
        },
        {
          q: "Where is my data kept?",
          a: "Klaros AI is built for businesses in the United States, and your data is stored in the United States. See our Privacy Policy and Security page for details.",
        },
      ],
    },
  ],
  closing: {
    title: "Not sure which system comes first?",
    body: "Answer a few questions about your business. In three minutes you get a direct answer on where AI pays back first: the receptionist, the automation layer or a full audit.",
    cta: FIT,
    secondary: { label: "Send us a message", href: "/contact" },
  },
};
