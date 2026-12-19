import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { solutionPage } from "@/components/marketing/solutionPage";

export const metadata: Metadata = {
  alternates: { canonical: "/solutions/routing" },
  title: "AI Call Routing & Forwarding",
  description: "The right call goes to the right person at the right time. Route by caller, topic, hours or urgency, and forward to any number.",
};

const PAGE = solutionPage({
  title: "AI Call Routing & Forwarding",
  lead: "The right call goes to the right person at the right time.",
  intro: "The AI works out what each call needs. Emergency? You get an instant email alert and the call can transfer to your team. Routine? Logged and handled. After hours? Your hours and greeting apply automatically.",
  capabilities: ["Intent-based routing (sales, support, billing)", "Time-of-day and day-of-week rules", "Emergency vs. routine triage", "Warm transfer to your cell on demand", "Department routing (sales, service, accounts)", "After-hours and holiday rules"],
  example: {
    title: "Smart routing.",
    lines: [
      { who: "caller", text: "We have an urgent water leak, it is flooding our office!" },
      { who: "agent", text: "Flagged as emergency. I'm alerting your on-call technician now. Is the water shut-off accessible?" },
      { who: "caller", text: "Yes, by the water heater." },
      { who: "agent", text: "Emergency team dispatched. They'll call within 5 minutes. Is Suite 704 correct?" },
      { who: "event", text: "Emergency alert emailed → On-call tech notified" },
    ],
  },
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
