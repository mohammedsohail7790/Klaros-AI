import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { industryPage } from "@/components/marketing/industryPage";

export const metadata: Metadata = {
  alternates: { canonical: "/industries/legal" },
  title: "AI Receptionist for Law Firms & Business Advisers",
  description: "Never miss a new matter or client inquiry. Intake, conflict-check details and consultation booking.",
};

const PAGE = industryPage({
  title: "Law Firms & Business Advisers",
  lead: "Never miss a new matter or client inquiry.",
  overviewTitle: "AI receptionist for law firms, accountants and business advisers.",
  overviewIntro: "Prospective clients call while your team is in court, in negotiations, or with another client. Klaros AI answers professionally, captures the details, and books the consultation.",
  overview: [
    { title: "For law firms", body: "It asks for the matter type (commercial, employment, family, real estate), the jurisdiction, and any court deadline, and collects the names needed for your conflict check. Urgent matters go straight to the lawyer on call." },
    { title: "For business and accounting firms", body: "It captures the type of business, the state, the number of owners and the timeline, so every inquiry reaches your adviser fully qualified." },
    { title: "No legal advice", body: "The AI never gives legal advice. It collects the details and hands them to your team." },
  ],
  exampleTitle: "Practise law while the AI handles intake.",
  exampleIntro: "Klaros AI greets every prospective client professionally and collects the essentials: matter type, parties, urgency and timeline. Your team starts with a qualified inquiry instead of a voicemail.",
  exampleLabel: "Prospective client",
  lines: [
    { who: "caller", text: "I need a lawyer for a commercial dispute with a supplier." },
    { who: "agent", text: "I'm Klaros AI, the firm's AI receptionist. I can book a consultation. Is there a hearing or deadline coming up?" },
    { who: "caller", text: "A hearing in two weeks." },
    { who: "agent", text: "Understood. I'm flagging this as time-sensitive and booking the earliest consultation with a commercial lawyer." },
    { who: "event", text: "Time-sensitive matter → Consultation booked" },
  ],
  builtTitle: "Built for law firms and advisers.",
  features: [
    { title: "Matter and conflict-check intake", body: "Collects matter type, jurisdiction, deadlines and the names your conflict check needs." },
    { title: "Business formation inquiries", body: "Captures the type of business, state, owners and timeline for your adviser." },
    { title: "English and Spanish", body: "Clients explain their matter in the language they prefer." },
    { title: "Urgent matters to the lawyer on call", body: "Hearing dates and time-sensitive matters are flagged and routed immediately." },
  ],
  closingTitle: "Never miss a billable consultation again.",
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
