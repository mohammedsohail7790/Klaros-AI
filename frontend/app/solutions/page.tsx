import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/solutions" },
  title: "AI Receptionist Solutions",
  description: "Eight jobs, one assistant: answering, scheduling, messages, lead capture, routing, bilingual calls, after-hours and spam blocking.",
};

export default function SolutionsPage() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  eyebrow: "Solutions",
  title: "Everything the AI receptionist does on a call.",
  lead: "Eight jobs, one assistant. Pick the one you need most.",
  ctas: [
    { label: "Get My AI Receptionist", href: "/contact" },
    { label: "View pricing", href: "/#pricing" },
  ],
  blocks: [
    {
      kind: "cards",
      eyebrow: "01 · All solutions",
      title: "Eight jobs, done every time.",
      items: [
        { title: "24/7 AI Answering Service", body: "Never miss a customer call again. Every call answered instantly, 24/7/365.", href: "/solutions/answering" },
        { title: "AI Appointment Scheduling", body: "Book, reschedule, and cancel appointments automatically, 24/7.", href: "/solutions/scheduling" },
        { title: "AI Message Taking & Voicemail Transcription", body: "Detailed call summaries delivered to your phone and email instantly.", href: "/solutions/messages" },
        { title: "AI Lead Capture & Qualification", body: "Custom questions. Smart scoring. Only talk to the calls that matter.", href: "/solutions/leads" },
        { title: "AI Call Routing & Forwarding", body: "The right call goes to the right person at the right time.", href: "/solutions/routing" },
        { title: "English and Spanish Answering", body: "Never lose a customer to a language barrier again. Both languages are included on every plan.", href: "/solutions/multilingual" },
        { title: "After Hours Call Handling", body: "Your business never closes. Neither does your AI.", href: "/solutions/afterhours" },
        { title: "Call Screening & Spam Blocking", body: "You never pay for spam. Zero tolerance for robocalls and solicitors.", href: "/solutions/screening" },
      ],
    },
  ],
  closing: {
    title: "Try it free for 14 days.",
    body: "No credit card. All features are unlocked during your trial.",
    cta: { label: "Get My AI Receptionist", href: "/contact" },
    secondary: { label: "Calculate my ROI", href: "/receptionist/roi" },
  },
};
