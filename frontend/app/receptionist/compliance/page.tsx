import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/receptionist/compliance" },
  title: "Compliance & Data Protection",
  description: "How Klaros AI handles AI disclosure, call recording and personal data for US businesses.",
};

export default function CompliancePage() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  eyebrow: "Compliance",
  title: "Compliance & Data Protection",
  lead: "How Klaros AI handles AI disclosure, call recording and personal data for businesses in the United States. This page is general information, not legal advice. Rules differ by state and sector, so please confirm your obligations with your legal adviser.",
  ctas: [
    { label: "Talk to Us", href: "/contact" },
    { label: "Read our security page", href: "/security" },
  ],
  blocks: [
    {
      kind: "cards",
      eyebrow: "Call recording and consent",
      title: "Can I record calls with Klaros AI?",
      columns: 2,
      items: [
        { title: "Off by default.", body: "Call recording is off by default, and you decide whether to enable it." },
        { title: "Consent rules vary by state.", body: "Some states allow recording with the consent of one party. Others, such as California and Florida, require every party to consent. If you enable recording, tell callers at the start of the call and obtain their consent, and check the rules for the states you serve." },
      ],
    },
    {
      kind: "cards",
      eyebrow: "AI disclosure",
      title: "Does Klaros AI tell callers it is an AI?",
      columns: 2,
      items: [
        { title: "Yes, by default.", body: "The greeting identifies Klaros AI as the business's AI receptionist, for example: \"I'm Klaros AI, the AI receptionist for [Your Business].\"" },
        { title: "We recommend keeping it on.", body: "It builds trust and keeps you transparent with customers, whatever the rules in your state or sector." },
      ],
    },
    {
      kind: "cards",
      eyebrow: "Personal data",
      title: "How we handle caller information.",
      columns: 2,
      items: [
        { title: "What is Klaros AI's role?", body: "We process caller information on your behalf to answer calls and book appointments. Before deployment we can discuss where data is processed and stored for your sector." },
        { title: "Access and deletion.", body: "To request access, correction or deletion of data, contact us through the contact page. You can also read our Privacy Policy and Data Deletion page." },
      ],
    },
    {
      kind: "cards",
      eyebrow: "Clinics and health data",
      title: "I run a clinic. What should I know?",
      columns: 2,
      items: [
        { title: "Speak to us first.", body: "If you handle health information, laws such as HIPAA may apply to you. Speak to us before enabling call recording or transcripts." },
        { title: "No medical advice.", body: "Klaros AI is designed to book appointments and handle practical questions, and never to give medical advice." },
      ],
    },
    {
      kind: "cards",
      eyebrow: "Related resources",
      title: "Keep reading.",
      columns: 3,
      items: [
        { title: "Security", body: "Encryption and data protection.", href: "/security", linkLabel: "Read more" },
        { title: "Privacy Policy", body: "How Klaros AI collects and protects your data.", href: "/privacy", linkLabel: "Read more" },
        { title: "Terms of Use", body: "Terms and conditions for using Klaros AI.", href: "/terms", linkLabel: "Read more" },
      ],
    },
  ],
  closing: {
    title: "Talk to us about your requirements.",
    body: "Tell us your state and sector and we will walk you through recording, disclosure and data handling.",
    cta: { label: "Book a Call", href: "/contact" },
    secondary: { label: "Back to the overview", href: "/receptionist" },
  },
};
