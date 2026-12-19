import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/receptionist/faq" },
  title: "AI Receptionist FAQ",
  description: "Answers about the Klaros AI receptionist: live agents, AI disclosure, free trial, setup, spam calls, call recording and cancelling.",
};

export default function FaqPage() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  eyebrow: "FAQ",
  title: "Frequently Asked Questions",
  lead: "Everything you need to know. 14-day free trial available.",
  ctas: [
    { label: "Get My AI Receptionist", href: "/contact" },
    { label: "Back to the overview", href: "/receptionist" },
  ],
  blocks: [
    {
      kind: "faq",
      title: "Your questions, answered.",
      items: [
        { q: "What is Klaros AI and how does it work?", a: "Klaros AI is a 100% automated AI receptionist. When a customer calls your number, our AI answers instantly. It listens, understands natural speech, asks qualifying questions, schedules appointments, answers FAQs, and takes messages. No live agents. No humans." },
        { q: "Do you use live agents?", a: "No. Zero live agents. Every call is handled entirely by our AI. If a call requires a human, the AI takes a detailed message and immediately emails it to you." },
        { q: "Do I have to tell callers they're speaking with AI?", a: "We recommend it as good practice, and Klaros AI handles this automatically. Our AI says: \"Hi, you've reached [Your Business]. I'm Klaros AI, an AI receptionist. How can I help you today?\" AI disclosure can be optionally disabled, but only after signing an indemnity form accepting full legal responsibility." },
        { q: "Do you offer a free trial?", a: "Yes. 14-day free trial on Essential and Professional. No credit card required. Try free. If you don't love it, cancel. You never pay a cent." },
        { q: "Is there a setup fee?", a: "No. Setup is free. You can be live in under 15 minutes." },
        { q: "Do I pay for spam calls?", a: "No. Our AI detects and drops spam within seconds. You are never charged for spam or robocalls." },
        { q: "Do you offer call recording?", a: "Yes, but it's off by default. If you'd like it enabled, we can turn it on for your account. The AI will inform callers and only records with their consent. Recordings are encrypted and automatically deleted after 30 days." },
        { q: "Can I cancel anytime?", a: "Yes. Monthly plans: 7 days' notice. Annual plans: non-refundable after 14 days, but you can cancel future renewal." },
        { q: "Does it work on WhatsApp?", a: "Yes, as an add-on (early access). The AI agent runs on your own WhatsApp Business number: it answers questions, books and reschedules appointments, sends reminders and confirmations, hands over to your team, and saves new contacts to your CRM. Meta's own WhatsApp message fees are billed to you by Meta. Ask us for the add-on price." },
      ],
    },
  ],
  closing: {
    title: "Still have a question?",
    body: "Talk to us, or start your free 14-day trial.",
    cta: { label: "Get My AI Receptionist", href: "/contact" },
    secondary: { label: "Back to the overview", href: "/receptionist" },
  },
};
