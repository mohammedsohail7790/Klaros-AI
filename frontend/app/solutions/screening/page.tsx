import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { solutionPage } from "@/components/marketing/solutionPage";

export const metadata: Metadata = {
  alternates: { canonical: "/solutions/screening" },
  title: "Call Screening & Spam Blocking",
  description: "You never pay for spam. Robocalls and solicitors are screened out, so your team only hears from real callers and customers.",
};

const PAGE = solutionPage({
  title: "Call Screening & Spam Blocking",
  lead: "You never pay for spam. Zero tolerance for robocalls and solicitors.",
  intro: "The AI detects spam within seconds and hangs up automatically. You are never charged. For legitimate calls, the AI screens and qualifies before connecting to you.",
  capabilities: ["Spam and robocall detection in seconds", "Never pay for spam calls: zero charges", "Screen caller purpose before transfer", "Block known spam numbers automatically", "Spam log for your records", "Caller authentication option for sensitive calls"],
  example: {
    title: "A spam call, blocked.",
    lines: [
      { who: "agent", text: "[Spam pattern detected, call terminated in 0.3 seconds]" },
      { who: "event", text: "Spam blocked → No charge" },
    ],
  },
  extra: {
    title: "Why it matters.",
    items: [
      { title: "Never pay for spam", body: "If our AI detects spam, you are charged 0 minutes. Competitors charge you for the full call length." },
      { title: "Caller ID spoofing protection", body: "Our AI identifies spam patterns even when caller ID is spoofed, blocking robocalls that fake local numbers." },
    ],
  },
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
