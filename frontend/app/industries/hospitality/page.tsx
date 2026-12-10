import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { industryPage } from "@/components/marketing/industryPage";

export const metadata: Metadata = {
  alternates: { canonical: "/industries/hospitality" },
  title: "AI Receptionist for Hotels & Restaurants",
  description: "Every reservation call answered, bookings captured, group and event inquiries passed to your sales team.",
};

const PAGE = industryPage({
  title: "Hotels, Restaurants & Hospitality",
  lead: "Every reservation answered.",
  overviewTitle: "AI receptionist for hotels and restaurant groups.",
  overviewIntro: "Reservation calls peak at the busiest moments: dinner service, check-in hours and weekends. Klaros AI answers every call, takes the booking, and confirms the details, so your team stays with the guests in front of them.",
  overview: [
    { title: "Restaurants", body: "It captures date, time, party size, seating preference and any special occasion, and answers common questions about menus, opening hours, parking and location." },
    { title: "Group and event inquiries", body: "Group, event and private-dining inquiries go to your sales team with the details already collected." },
    { title: "Hotels and apartments", body: "It handles room inquiries, rate questions and late-arrival notes, and passes anything it cannot answer to reception." },
  ],
  exampleTitle: "Keep every table and room filled.",
  exampleIntro: "A missed reservation call is a lost guest. Klaros AI answers at once, captures every booking, and sends your team a clean summary.",
  exampleLabel: "Table reservation",
  lines: [
    { who: "caller", text: "I'd like a table for six on Friday evening, preferably outdoors." },
    { who: "agent", text: "I'm Klaros AI, the restaurant's AI receptionist. What time would you like, and is it a special occasion?" },
    { who: "caller", text: "Around 8 pm. It's a birthday." },
    { who: "agent", text: "Lovely. I've requested an outdoor table for six on Friday at 8 pm and noted the birthday. May I take your name and mobile number?" },
    { who: "event", text: "Reservation captured → Sent to the team" },
  ],
  builtTitle: "Built for how hospitality runs.",
  features: [
    { title: "Reservation capture", body: "Date, time, party size, seating and special occasions, recorded for your team." },
    { title: "Group and event inquiries", body: "Larger bookings go to your sales team with the details already collected." },
    { title: "English and Spanish", body: "Guests are answered in their own language, day or night." },
    { title: "Menus, hours and directions", body: "Answers routine questions so your team does not have to." },
  ],
  closingTitle: "Never miss a reservation again.",
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
