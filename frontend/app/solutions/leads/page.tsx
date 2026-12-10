import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { solutionPage } from "@/components/marketing/solutionPage";

export const metadata: Metadata = {
  alternates: { canonical: "/solutions/leads" },
  title: "AI Lead Capture & Qualification",
  description: "Custom questions and smart scoring on every call, so you only spend your time on the leads that matter. Details go straight to your CRM.",
};

const PAGE = solutionPage({
  title: "AI Lead Capture & Qualification",
  lead: "Custom questions. Smart scoring. Only talk to the calls that matter.",
  intro: "Define your ideal customer. The AI asks custom qualification questions, scores leads, and routes hot leads to your phone while cold leads go to your CRM for automated follow-up.",
  capabilities: ["Custom qualification questions per lead type", "Lead scoring based on your criteria", "Every new lead included in your call email", "Cold leads go to your CRM for nurturing", "HubSpot direct; Salesforce and Pipedrive through Zapier", "Conversion tracking dashboard"],
  example: {
    title: "Lead qualification.",
    lines: [
      { who: "caller", text: "I'm looking to buy a 2-bedroom condo downtown." },
      { who: "agent", text: "Great! What's your approximate budget?" },
      { who: "caller", text: "$450,000 to $550,000." },
      { who: "agent", text: "And when are you looking to move?" },
      { who: "caller", text: "Within the next three months." },
      { who: "event", text: "Qualified lead → Notified by email → Added to CRM" },
    ],
  },
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
