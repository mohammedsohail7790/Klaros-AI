import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/consultancy" },
  title: "AI Consultancy",
  description: "Custom software and AI automation for small and mid-sized US businesses. A fixed-price audit, then fixed-price builds in 2 to 6 weeks. You keep everything.",
};

export default function ConsultancyPage() {
  return <ServicePage {...PAGE} />;
}

const FIT = { label: "Start with the 3 minute fit check", href: "/fit-check" };
const PRICING = { label: "See pricing", href: "#pricing" };

const PAGE: ServicePageProps = {
  eyebrow: "Klaros AI · Consultancy",
  title: "Custom software & AI automation for small and mid-sized businesses.",
  lead: "We eliminate human bottlenecks in operations by engineering custom AI infrastructure, internal workflows and automated pipeline engines. Built in 2–6 weeks. Priced up front. Yours to keep.",
  chips: ["Fixed price", "Fixed timeline", "In writing"],
  service: {
    name: "Klaros AI Consultancy",
    description: "Custom software and AI automation for small and mid-sized US businesses: a fixed-price audit, then fixed-price builds in 2 to 6 weeks.",
    offers: [
      { name: "Opportunity Audit", description: "A prioritised roadmap with payoff estimates and a fixed build price for every line.", price: "1500" },
    ],
  },
  ctas: [FIT, PRICING],
  blocks: [
    {
      kind: "cards",
      columns: 2,
      eyebrow: "At a glance",
      title: "Who it is for, how it starts, what you keep.",
      items: [
        { title: "Who is it for", body: "Owner-led businesses · $1.5M–$15M revenue · 10–50 staff" },
        { title: "How it starts", body: "A 3 minute fit check, then a fixed-price audit and a roadmap you own" },
        { title: "What we build", body: "Custom software, internal workflows, pipeline engines" },
        { title: "What you keep", body: "Everything. Code, data, accounts, documentation" },
      ],
    },
    {
      kind: "cards",
      eyebrow: "02 · The problem",
      title: "Your best people are doing work a machine should do.",
      items: [
        { tag: "01", title: "The Monday-morning spreadsheet ritual.", body: "Someone spends two hours every Monday copying numbers from three systems into one spreadsheet, so you can look at last week." },
        { tag: "02", title: "Orders retyped into three systems.", body: "A deal closes in the CRM. Then it is typed into accounting. Then into the delivery sheet. Every re-key is a typo waiting to happen." },
        { tag: "03", title: "Leads that go cold.", body: "A high-ticket inquiry lands at 7 pm. By the time someone replies, they have called your competitor. One lost lead can cost more than the fix ever would." },
        { tag: "04", title: "The system only one person understands.", body: "The workflow lives in one person's head and a spreadsheet nobody else dares to touch. When they are off sick, so is the business." },
      ],
    },
    {
      kind: "ticks",
      items: ["None of this needs a six-figure project. It needs the right 2–6 weeks."],
    },
    {
      kind: "cards",
      columns: 2,
      eyebrow: "03 · The equaliser",
      title: "Enterprise-grade software. Without the enterprise.",
      intro: "Custom software and AI automation used to belong to companies that could afford six-figure quotes and months of development. They do not anymore.",
      items: [
        { title: "No long discovery phase", body: "No discovery phase that lasts a quarter. We scope it, price it and build it." },
        { title: "No account manager in the way", body: "No account manager standing between you and the person building. No 40-slide strategy deck." },
      ],
    },
    {
      kind: "cards",
      columns: 2,
      eyebrow: "04 · Your objections",
      title: "Every reason you do not trust tech agencies. Answered up front.",
      items: [
        { title: "Hidden hourly fees? Fixed price.", body: "Every build is quoted item by item in your audit roadmap before work starts. The number does not move." },
        { title: "Blown timelines? Fixed timeline. In writing.", body: "Builds run 2–6 weeks, and the delivery date goes into the agreement." },
        { title: "Over-engineered bloat? One thing, done properly.", body: "We build the item with the biggest payoff first, around the way you already work. No platform you did not ask for." },
        { title: "Locked in? You own everything.", body: "Code, data, accounts and documentation are handed over in full. If you leave, you take it all with you. No lock-in. No ransom." },
      ],
    },
    {
      kind: "steps",
      eyebrow: "05 · How it works",
      title: "Fit check first, then audit, build, partner. Each step is a decision with the price already on the table.",
      items: [
        { title: "The Opportunity Audit · about 1 week · $1,500 fixed", body: "Once the fit check shows a match, we study how you actually run. You get a prioritised roadmap: every automation opportunity, the payoff estimate, and a fixed build price for each, or a straight \"not worth it\". The roadmap is yours. Take it to anyone." },
        { title: "The First Build · 2–6 weeks · $3,000–$20,000 fixed", body: "We build the number one item on the roadmap, around your existing workflows. The price is the price from the audit. No second negotiation." },
        { title: "Klaros Partner · monthly, cancel anytime · from $1,500 per month", body: "Once the first build works, we keep it working: continuous improvements, small automations, maintenance, priority response and a quarterly roadmap review." },
        { title: "Team Training & Adoption · half-day + playbooks · from $1,500 per workshop", body: "Your team learns to run the systems and the AI tools around them. Often discounted when bundled with a build or a Partner plan." },
      ],
    },
    {
      kind: "table",
      id: "pricing",
      eyebrow: "06 · Pricing",
      title: "Fixed price. Fixed timeline. In writing.",
      intro: "All prices are in US dollars. Audit roadmap prices are valid for 30 days. You approve the exact price in writing before any build starts.",
      head: ["Service", "What you get", "Timeline", "Price"],
      rows: [
        ["The Opportunity Audit", "A prioritised roadmap with payoff estimates and a build price for every line. Valid for 30 days.", "About 1 week", "$1,500 fixed"],
        ["Implementation", "The exact fixed price is set in the audit roadmap, before any work begins.", "2–6 weeks", "$3,000–$20,000 fixed"],
        ["Klaros Partner", "Continuous improvements, small automations, support, priority response and quarterly roadmap reviews.", "Monthly · cancel anytime", "From $1,500 per month"],
        ["Team Training & Adoption", "A standalone team workshop. Often discounted when bundled into a build or Partner plan.", "Half-day + playbooks", "From $1,500 per workshop"],
      ],
    },
    {
      kind: "list",
      eyebrow: "07 · Who is it for",
      title: "Built for owner-led businesses where one lost lead hurts.",
      intro: "You turn over roughly $1.5M–$15M a year, you have 10–50 staff, and you sell high-ticket services. One lead is worth thousands, so a slow reply or a forgotten follow-up is expensive.",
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
      title: "Questions owners ask before they say yes.",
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
    title: "Start with the Opportunity Audit.",
    body: "$1,500. Fixed. About one week. A roadmap you own.",
    cta: FIT,
    secondary: { label: "hello@meetklaros.com", href: "mailto:hello@meetklaros.com" },
  },
};
