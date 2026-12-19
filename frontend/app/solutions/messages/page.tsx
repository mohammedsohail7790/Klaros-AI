import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { solutionPage } from "@/components/marketing/solutionPage";

export const metadata: Metadata = {
  alternates: { canonical: "/solutions/messages" },
  title: "AI Message Taking & Voicemail Transcripts",
  description: "Detailed call summaries and voicemail transcripts, delivered to your phone and email the moment each call ends.",
};

const PAGE = solutionPage({
  title: "AI Message Taking & Voicemail Transcription",
  lead: "Detailed call summaries delivered to your phone and email instantly.",
  intro: "Every call is transcribed and summarised: caller name, phone number, purpose and full details, delivered to your email within seconds of the call ending.",
  capabilities: ["Full call transcript with timestamp", "Email delivery of every call summary", "Caller contact information captured automatically", "Urgency flagged for follow-up", "Searchable call history in the dashboard", "CRM auto-entry for seamless follow-up"],
  example: {
    title: "A message, delivered.",
    lines: [
      { who: "caller", text: "Please tell Dan I need a call back about the estimate for the downtown office." },
      { who: "agent", text: "I'll make sure Dan gets that message. Is there a best number to reach you at?" },
      { who: "caller", text: "555 010 4567. Thanks!" },
      { who: "event", text: "Message sent → Email: owner@yourbusiness.com" },
    ],
  },
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
