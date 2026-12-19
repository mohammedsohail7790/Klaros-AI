import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/receptionist/how-it-works" },
  title: "How the AI Receptionist Works",
  description: "Live in under 15 minutes. No coding, no IT. Set up your Klaros AI receptionist yourself in five steps.",
};

export default function HowItWorksPage() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  eyebrow: "AI Receptionist · How it works",
  title: "Live in under 15 minutes. No coding. No IT.",
  lead: "Set it up yourself today in five steps.",
  ctas: [
    { label: "Get My AI Receptionist", href: "/contact" },
    { label: "Back to the overview", href: "/receptionist" },
  ],
  blocks: [
    {
      kind: "steps",
      title: "Five steps to a receptionist that never sleeps.",
      items: [
        { title: "Sign up and choose your plan.", body: "Start your 14-day free trial, no credit card. Pick a plan by call volume and upgrade any time." },
        { title: "Set up your AI receptionist.", body: "Set your greeting, business hours, qualifying questions and escalation rules during onboarding." },
        { title: "Connect your calendar and CRM.", body: "Link Google Calendar, Calendly, HubSpot or 5,000+ apps through Zapier. Whatever the AI books or captures syncs automatically." },
        { title: "Forward your number.", body: "Forward calls from any carrier (AT&T, Verizon, T-Mobile and others, or your business phone system) in 5 to 15 minutes." },
        { title: "Go live.", body: "Test with a few calls, then you are live. Every call answered, every lead captured, every appointment booked." },
      ],
    },
    {
      kind: "list",
      title: "Need a hand?",
      intro: "Our live chat team can walk you through setup, free of charge.",
      items: ["Free setup help", "Works with any carrier", "No new hardware", "Keep your existing number"],
    },
  ],
  closing: {
    title: "Get started in 15 minutes.",
    body: "Free for 14 days. No credit card.",
    cta: { label: "Get My AI Receptionist", href: "/contact" },
    secondary: { label: "Back to the overview", href: "/receptionist" },
  },
};
