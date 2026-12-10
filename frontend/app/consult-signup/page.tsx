import type { Metadata } from "next";
import LeadForm, { type LeadSection } from "@/components/marketing/LeadForm";
import LeadPage from "@/components/marketing/LeadPage";

export const metadata: Metadata = {
  alternates: { canonical: "/consult-signup" },
  title: "Book a Call",
  description: "A clear look at where you are losing time and revenue, and what we would build first. No slide deck, no jargon, no obligation.",
};

const SECTIONS: LeadSection[] = [
  {
    title: "Tell us about your business",
    fields: [
      { kind: "text", key: "name", label: "Full name", required: true, placeholder: "Jordan Smith" },
      { kind: "email", key: "email", label: "Business email", required: true, placeholder: "jordan@business.com" },
      { kind: "tel", key: "phone", label: "Business phone", placeholder: "(555) 123-4567" },
      { kind: "text", key: "company", label: "Business name", placeholder: "Smith & Co." },
      { kind: "select", key: "priority", label: "What is your biggest priority right now?", required: true, options: ["Operations Automation", "AI Receptionist", "Not sure yet, help me figure it out"] },
      { kind: "textarea", key: "problem", label: "What is eating the most time or money right now?", placeholder: "For example: we re-enter the same job info in three different tools every day..." },
    ],
  },
];

export default function ConsultSignupPage() {
  return (
    <LeadPage
      eyebrow="Klaros AI · Consultancy"
      title="Book a Call"
      lead="A clear look at where you are losing time and revenue, and what we would build first. No slide deck, no jargon, no obligation. We will come to the call already thinking about where AI can help."
      note="No obligation · No slide deck · We reply within 3 business days"
    >
      <LeadForm
        subject="BOOK A CALL request"
        sections={SECTIONS}
        gateway="consult-request"
        submitLabel="Book a Call"
        consent="I agree that Klaros may store these answers and contact me about my request."
        successTitle="Thanks, we have your request."
        successBody="We will reply to {email} within 3 business days to arrange the call."
      />
      <p className="mt-6 text-center text-sm text-muted">
        Looking for the AI Receptionist instead? <a href="/receptionist" className="underline">See the AI Receptionist</a>
      </p>
    </LeadPage>
  );
}
