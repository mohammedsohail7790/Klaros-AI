import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { industryPage } from "@/components/marketing/industryPage";

export const metadata: Metadata = {
  alternates: { canonical: "/industries/insurance" },
  title: "AI Receptionist for Insurance & Mortgage Brokers",
  description: "Capture every quote request and renewal call, fully qualified, for your licensed advisers.",
};

const PAGE = industryPage({
  title: "Insurance & Mortgage Brokers",
  lead: "Capture every quote request.",
  overviewTitle: "AI receptionist for brokers.",
  overviewIntro: "Quote requests and renewal calls arrive all day, often while your advisers are with clients. Klaros AI answers every call, captures the details, and books the consultation or callback.",
  overview: [
    { title: "Insurance brokers", body: "It asks the type of cover (auto, health, home, business), renewal date and current insurer." },
    { title: "Mortgage brokers", body: "It asks purchase price, down payment, employment type and timeline. Each inquiry reaches your adviser fully qualified." },
    { title: "No advice from the AI", body: "The AI does not give financial or insurance advice or quote premiums. It collects the details and hands them to your licensed advisers." },
  ],
  exampleTitle: "Be the first broker to respond.",
  exampleIntro: "Customers compare quotes the same day they inquire. Klaros AI answers at once and gets a qualified request to your adviser while the customer is still deciding.",
  exampleLabel: "Quote request",
  lines: [
    { who: "caller", text: "My car insurance renews next month and I'd like a better quote." },
    { who: "agent", text: "I'm Klaros AI, the broker's AI receptionist. What is your renewal date and who is your current insurer?" },
    { who: "caller", text: "The 14th. Full coverage." },
    { who: "agent", text: "Thank you. I've passed your details to an adviser who will call you with options. What time suits you?" },
    { who: "event", text: "Renewal inquiry → Adviser callback booked" },
  ],
  builtTitle: "Built for regulated advisory teams.",
  features: [
    { title: "Quote and renewal intake", body: "Cover type, renewal date and current insurer captured up front." },
    { title: "Mortgage inquiries", body: "Purchase price, down payment, employment type and timeline for your adviser." },
    { title: "No advice from the AI", body: "It collects details only. Advice and quotes stay with your licensed team." },
    { title: "English and Spanish", body: "Customers are answered in the language they prefer." },
  ],
  closingTitle: "Never miss a quote request again.",
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
