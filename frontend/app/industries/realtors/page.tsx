import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { industryPage } from "@/components/marketing/industryPage";

export const metadata: Metadata = {
  alternates: { canonical: "/industries/realtors" },
  title: "AI Receptionist for Real Estate Agents & Brokerages",
  description: "Every viewing request answered, buyers and renters qualified, showings booked into your calendar.",
};

const PAGE = industryPage({
  title: "Real Estate: Brokerages & Agents",
  lead: "Every showing request answered.",
  overviewTitle: "AI receptionist for real estate brokerages.",
  overviewIntro: "Property inquiries come from portal listings, referrals and signs, often after office hours. Klaros AI answers every call, qualifies the buyer or tenant, and books the showing into your agent's calendar.",
  overview: [
    { title: "It asks what matters", body: "Buy or rent, area, budget, bedrooms, move-in timeline, and cash or mortgage." },
    { title: "Ready buyers reach you instantly", body: "Ready buyers reach your phone at once; the rest go to your CRM for follow-up." },
    { title: "Agents see the full summary", body: "Your agents see the full summary before they call back." },
  ],
  exampleTitle: "Be the first agency to answer.",
  exampleIntro: "Listing inquiries are time-sensitive. Klaros AI answers instantly, qualifies the lead, and puts the showing in your agent's diary while the buyer is still interested.",
  exampleLabel: "Property inquiry",
  lines: [
    { who: "caller", text: "Hello, I saw your listing for a 2-bedroom downtown. Is it still available?" },
    { who: "agent", text: "Hello, I'm Klaros AI, the agency's AI receptionist. I'll confirm availability with the agent. Is this for living or investment, and what is your budget range?" },
    { who: "caller", text: "Investment. Around $450,000 to $500,000, and I'd like to see it this week." },
    { who: "agent", text: "Thank you. I'll request a showing and send your details to the agent now. Which day suits you?" },
    { who: "event", text: "Qualified lead → Showing request sent to agent" },
  ],
  builtTitle: "Built for how property sales run.",
  features: [
    { title: "Lead qualification", body: "Buy or rent, area, budget, bedrooms, timeline, cash or mortgage." },
    { title: "Listings and new builds", body: "Separate flows for each, with the listing reference captured." },
    { title: "English and Spanish", body: "Serve buyers, renters and investors in their own language." },
    { title: "Instant hand-off to agents", body: "Ready buyers reach your agent's phone with a summary before they call back." },
  ],
  closingTitle: "Never miss a showing request again.",
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
