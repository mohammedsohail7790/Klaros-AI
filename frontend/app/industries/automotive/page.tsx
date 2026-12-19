import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { industryPage } from "@/components/marketing/industryPage";

export const metadata: Metadata = {
  alternates: { canonical: "/industries/automotive" },
  title: "AI Receptionist for Car Dealers & Service Centers",
  description: "Turn every call and inquiry into a test drive, rental or service booking, with an AI receptionist that answers 24/7 and books for you.",
};

const PAGE = industryPage({
  title: "Car Dealers, Rental & Service Centers",
  lead: "Turn every inquiry into a test drive or booking.",
  overviewTitle: "AI receptionist for automotive businesses.",
  overviewIntro: "Car buyers, renters and owners call with the same urgency: a price, a booking, a car that will not start. Klaros AI answers every call, captures what the customer needs, and books the test drive, rental or service slot.",
  overview: [
    { title: "Dealers", body: "It captures the model of interest, new or used, budget and finance needs." },
    { title: "Rental companies", body: "It takes dates, pick-up location and licence type." },
    { title: "Service centers", body: "It logs the vehicle, the fault and a preferred time. Ready buyers and breakdown calls reach the right person immediately, with the details already captured." },
  ],
  exampleTitle: "Answer every inquiry before a competitor does.",
  exampleIntro: "Buyers shop around. Klaros AI answers instantly and puts the next step in front of your sales or service team.",
  exampleLabel: "Test drive inquiry",
  lines: [
    { who: "caller", text: "I'm interested in the new SUV I saw online. Can I test drive it this weekend?" },
    { who: "agent", text: "I'm Klaros AI, the showroom's AI receptionist. Are you paying cash or considering financing, and which day suits you?" },
    { who: "caller", text: "Financing. Saturday afternoon works." },
    { who: "agent", text: "Noted. I've requested a Saturday afternoon test drive and passed your financing interest to a sales advisor. May I take your name and mobile number?" },
    { who: "event", text: "Qualified lead → Test drive requested" },
  ],
  builtTitle: "Built for dealers, rental companies and service centers.",
  features: [
    { title: "Test drive and showroom bookings", body: "Captures model, budget and preferred time for your sales advisors." },
    { title: "Rental inquiries", body: "Takes dates, pick-up location and licence type before handing over." },
    { title: "Service and breakdown requests", body: "Logs vehicle, fault and time, and flags breakdowns to your team." },
    { title: "English and Spanish", body: "Customers are answered in the language they prefer." },
  ],
  closingTitle: "Never miss a buyer inquiry again.",
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
