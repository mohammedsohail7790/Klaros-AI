import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  title: "Klaros AI | End-to-End AI Systems for US Businesses",
  description:
    "Klaros AI designs, builds and runs AI systems for US businesses: an AI receptionist, automation that connects your tools, and a fixed-price roadmap.",
};

export default function HomePage() {
  return <ServicePage {...PAGE} />;
}

const BOOK = { label: "Book a Call", href: "/contact" };

const PAGE: ServicePageProps = {
  eyebrow: "Klaros AI · End-to-End AI Systems & Implementation",
  title: "We design, build and run the AI systems your business depends on.",
  lead: "An AI receptionist that answers every call, automation that connects your workflows and CRM, and a roadmap that sets the order. Priced up front. Yours to keep.",
  chips: ["Fixed price", "Fixed timeline", "In writing"],
  ctas: [BOOK, { label: "See pricing", href: "#pricing" }],
  showIdeaForm: true,
  heroAside: [
    { label: "Who is it for", value: "Owner-led businesses · $1.5M–$15M revenue · 10–50 staff" },
    { label: "How it starts", value: "A 3 minute fit check, then a fixed-price audit and a roadmap you own" },
    { label: "What we build", value: "An AI receptionist, workflow automation and the roadmap behind both" },
    { label: "What you keep", value: "Everything. Code, data, accounts, documentation" },
  ],
  service: {
    name: "Klaros AI — AI Receptionist, Automation and Consultancy",
    description:
      "End-to-end AI systems for US small and mid-sized businesses: a 24/7 AI receptionist, workflow and CRM automation, and a fixed-price consultancy roadmap.",
    offers: [
      { name: "Fit check", description: "A short questionnaire and a direct answer on where AI pays back first.", price: "0" },
      { name: "Opportunity Audit", description: "A prioritised roadmap with payoff estimates and a fixed build price for every line.", price: "1500" },
      { name: "AI Receptionist", description: "Answers every call in English and Spanish, books appointments and routes urgent cases.", price: "39" },
    ],
  },
  blocks: [
    {
      kind: "cards",
      id: "services",
      eyebrow: "One partner · three ways to start",
      title: "Start with the system that fixes your biggest bottleneck.",
      items: [
        { tag: "01", title: "AI Consultancy", body: "Strategy, roadmaps and audits. A fixed-price audit and a prioritised roadmap you own, whether we build it or not.", href: "/consultancy", linkLabel: "Explore AI Consultancy" },
        { tag: "02", title: "AI Automation", body: "Back-end workflow and CRM engines. Connects your CRM, accounting and operations so every record is entered once and every follow-up runs on its own.", href: "/automation", linkLabel: "See AI Automation" },
        { tag: "03", title: "AI Receptionist", body: "A 24/7 voice agent. Answers every call in English and Spanish, books appointments and routes urgent cases to your team. Live in 15 minutes.", href: "/receptionist", linkLabel: "See the AI Receptionist" },
      ],
    },
    {
      kind: "cards",
      id: "mini-audit",
      eyebrow: "Not sure yet?",
      title: "Two free ways to find out, before you spend anything.",
      intro: "No email, no account, no obligation.",
      columns: 2,
      items: [
        { title: "Free instant mini-audit", body: "Answer 3 quick questions and get an instant, automated first read on where AI pays back first. For the full picture, it funnels into the $1,500 Opportunity Audit.", href: "/mini-audit", linkLabel: "Get my free take" },
        { title: "3-minute fit check", body: "A short questionnaire and a direct, human-reviewed answer on where AI pays back first in your business.", href: "/fit-check", linkLabel: "Start the fit check" },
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
      id: "how-it-works",
      eyebrow: "How it works",
      title: "Four steps. Each one has the price on the table.",
      items: [
        { title: "The fit check", body: "Answer a few questions about your business. In three minutes you get a direct answer on where AI pays back first." },
        { title: "The Opportunity Audit", body: "We study how you actually run. Once you have answered our questionnaire, we conduct the audit. If we need more detail to complete it, we will ask you for a short virtual meeting. You get a prioritised roadmap with a payoff estimate and a fixed build price for each item. The roadmap is yours." },
        { title: "The build", body: "We build what the roadmap says, at the price and timeline agreed in writing. An automation takes about 10 days. The AI Receptionist goes live in 15 minutes." },
        { title: "Run and support", body: "After launch we monitor, fix and make small changes so it keeps working as your business changes." },
      ],
    },
    {
      kind: "gallery",
      id: "dashboard",
      eyebrow: "See it live",
      title: "Real screens from the Klaros AI dashboard.",
      intro: "Every call becomes a lead here automatically, and every booking lands straight on your calendar.",
      items: [
        { src: "/screenshots/dashboard/overview.png", alt: "Klaros AI leads dashboard with calls automatically turned into leads" },
        { src: "/screenshots/dashboard/calendar.png", alt: "Klaros AI calendar showing appointments booked by the AI receptionist" },
      ],
    },
    {
      kind: "table",
      id: "pricing",
      eyebrow: "Pricing",
      title: "Fixed price. Fixed timeline. In writing.",
      head: ["Service", "What you get", "Timeline", "Price"],
      rows: [
        ["Fit check", "A short questionnaire and a direct answer on where AI pays back first.", "3 minutes", "Free, no obligation"],
        ["Opportunity Audit", "A prioritised roadmap with payoff estimates and a fixed build price for every line. Yours to keep.", "About 1 week", "$1,500 fixed"],
        ["Automation build", "A workflow built on our proven core, customised to how you run, connected to your tools and handed over.", "About 10 days and up", "$3,000 to $20,000 per build, by scope"],
        ["AI Receptionist", "Answers every call in English and Spanish, books appointments and routes urgent cases.", "Live in 15 minutes", "From $39 per month"],
        ["Monthly support", "Bug fixes are free for the first 30 days. After that, monitoring, fixes and small changes.", "From month 2", "$1,500 per month"],
      ],
    },
    {
      kind: "list",
      eyebrow: "Who is it for",
      title: "Built for owner-led businesses where one lost lead hurts.",
      intro: "One lead is worth thousands, so a slow reply or a forgotten follow-up is expensive.",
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
      id: "faq",
      title: "Questions owners ask before they start.",
      items: [
        { q: "What does Klaros AI do?", a: "Klaros AI designs, builds and runs AI systems for small and medium businesses: an AI receptionist for your calls, automation that connects your CRM, scheduling and invoicing, and consultancy that sets the order of what to build." },
        { q: "Do you use live agents on calls?", a: "No. Every call is handled by AI. If a call needs a person, the AI takes a detailed message and notifies you." },
        { q: "Do I own what you build?", a: "Yes. You keep the code, data, accounts and documentation." },
        { q: "Where is my data kept?", a: "Klaros AI is built for businesses in the United States, and your data is stored in the United States. See our Privacy Policy and Security page for details." },
        { q: "How do I get started?", a: "Book a call. We will talk through your business and tell you where AI pays back first." },
      ],
    },
  ],
  closing: {
    title: "Not sure which system comes first?",
    body: "Answer a few questions about your business. In three minutes you get a direct answer on where AI pays back first: the receptionist, the automation layer or a full audit.",
    cta: BOOK,
    secondary: { label: "See the AI Receptionist", href: "/receptionist" },
  },
};
