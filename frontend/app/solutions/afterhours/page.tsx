import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { solutionPage } from "@/components/marketing/solutionPage";

export const metadata: Metadata = {
  alternates: { canonical: "/solutions/afterhours" },
  title: "After Hours Call Handling",
  description: "Your business never closes. An AI receptionist answers after-hours calls, captures the details and flags emergencies, so no caller is lost overnight.",
};

const PAGE = solutionPage({
  title: "After Hours Call Handling",
  lead: "Your business never closes. Neither does your AI.",
  intro: "Set different rules for different times. After hours, weekends and holidays are all handled with custom greetings, routing and emergency escalation.",
  capabilities: ["Separate rules per time window (days, nights, weekends)", "Emergency escalation after hours with instant email alerts", "Custom after-hours greeting (for example, \"We're closed, but...\")", "On-call team email alerts for emergencies", "Appointment booking 24/7 regardless of hours", "Morning summary of overnight calls"],
  example: {
    title: "After hours, 11:47 PM.",
    lines: [
      { who: "caller", text: "There's a water leak in our office and it's getting worse. I can't find the shut-off!" },
      { who: "agent", text: "I'm Klaros AI. Our office is closed, but I can help with emergencies. Is water actively spraying or just leaking?" },
      { who: "caller", text: "Spraying. It's getting worse." },
      { who: "agent", text: "I'm dispatching this as an emergency. Your on-call technician will contact you within 10 minutes. Is Suite 704 correct?" },
      { who: "event", text: "Emergency alert emailed → On-call technician notified" },
    ],
  },
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
