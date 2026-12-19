import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/receptionist/features" },
  title: "AI Receptionist Features",
  description: "Everything a great receptionist does, without the payroll: 24/7 answering, booking, messages, spam blocking, and CRM and calendar sync.",
};

export default function FeaturesPage() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  eyebrow: "AI Receptionist · Features",
  title: "Everything a great receptionist does, without the payroll.",
  lead: "24/7/365 call handling by AI. No live agents. No hidden fees. All of this is on every plan.",
  ctas: [
    { label: "Get My AI Receptionist", href: "/contact" },
    { label: "Back to the overview", href: "/receptionist" },
  ],
  blocks: [
    {
      kind: "cards",
      eyebrow: "01 · On every plan",
      title: "Four jobs, done every time.",
      columns: 2,
      items: [
        { title: "Answers every call.", body: "An instant answer, 24/7/365, with no hold music and no voicemail. It detects the caller's language and switches between English and Spanish without a transfer or a hold." },
        { title: "Books and captures.", body: "It books, reschedules and cancels appointments automatically. It asks your custom qualifying questions and routes each lead to your CRM." },
        { title: "Tells you what happened.", body: "It emails you a detailed message after every call, and transfers urgent calls to your team, so an emergency reaches them at once." },
        { title: "Keeps the noise out.", body: "It detects spam calls and drops them, and you never pay for them. You manage everything from a mobile-friendly browser dashboard, with no app to install." },
      ],
    },
    {
      kind: "cards",
      eyebrow: "02 · On the Professional plan",
      title: "Three things more, for teams with a CRM.",
      columns: 3,
      items: [
        { title: "CRM integration.", body: "HubSpot, Salesforce and 5,000+ other apps through Zapier." },
        { title: "Native calendar sync.", body: "Google Calendar, Outlook and Calendly." },
        { title: "Custom AI voice.", body: "The AI matches your brand voice and your terminology." },
      ],
    },
  ],
  closing: {
    title: "Try every feature free for 14 days.",
    body: "No credit card. All features are unlocked during your trial.",
    cta: { label: "Get My AI Receptionist", href: "/contact" },
    secondary: { label: "Back to the overview", href: "/receptionist" },
  },
};
