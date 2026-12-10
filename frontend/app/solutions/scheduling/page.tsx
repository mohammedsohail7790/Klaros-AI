import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { solutionPage } from "@/components/marketing/solutionPage";

export const metadata: Metadata = {
  alternates: { canonical: "/solutions/scheduling" },
  title: "AI Appointment Scheduling",
  description: "Book, reschedule and cancel appointments automatically, 24/7, straight into your calendar, with reminders that cut no-shows.",
};

const PAGE = solutionPage({
  title: "AI Appointment Scheduling",
  lead: "Book, reschedule, and cancel appointments automatically, 24/7.",
  intro: "Your AI receptionist checks your calendar in real time and books appointments without you lifting a finger. It integrates with Google Calendar, Outlook and Calendly natively, and 5,000+ more apps through Zapier.",
  capabilities: ["Real-time calendar check, no double bookings", "Book, reschedule and cancel appointments", "Automatic confirmation by email", "Multiple appointment types and durations", "Business hours and blackout dates support", "Calendly, Google Calendar, Acuity and more"],
  example: {
    title: "A booking request.",
    lines: [
      { who: "caller", text: "I need a consultation with an attorney about a contract dispute." },
      { who: "agent", text: "I can help schedule that. Our attorneys have availability this Thursday or Friday. What works for you?" },
      { who: "caller", text: "Thursday at 2pm?" },
      { who: "agent", text: "Thursday at 2pm is available. I've booked your consultation. You'll receive a confirmation email and calendar invite shortly." },
      { who: "event", text: "Calendar synced → Invite sent" },
    ],
  },
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
