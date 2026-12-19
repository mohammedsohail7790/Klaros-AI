import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { solutionPage } from "@/components/marketing/solutionPage";

export const metadata: Metadata = {
  alternates: { canonical: "/solutions/answering" },
  title: "24/7 AI Answering Service",
  description: "Never miss a customer call again. Every call answered instantly, 24/7/365.",
};

const PAGE = solutionPage({
  title: "24/7 AI Answering Service",
  lead: "Never miss a customer call again. Every call answered instantly, 24/7/365.",
  intro: "Klaros AI answers every inbound call 24 hours a day, 7 days a week, 365 days a year, including holidays, weekends and 3am emergencies. No hold music. No voicemail. Instant, professional response every time.",
  capabilities: ["Answers in under 2 seconds", "Unlimited simultaneous calls", "Custom greeting with your business name", "English and Spanish on every plan", "Call summaries by email", "Zero spam charges: never pay for robocalls"],
  example: {
    title: "One call pays for months.",
    lines: [
      { who: "caller", text: "Hi, I need to schedule an appointment for next week." },
      { who: "agent", text: "I'm Klaros AI, the AI receptionist for Riverside Dental. I can help with that. What day works best for you?" },
      { who: "caller", text: "Tuesday morning, if possible." },
      { who: "agent", text: "I have availability Tuesday at 9:30am or 11:00am. Which would you prefer?" },
      { who: "event", text: "Appointment booked → Confirmation sent" },
    ],
  },
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
