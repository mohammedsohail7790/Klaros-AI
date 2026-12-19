import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { industryPage } from "@/components/marketing/industryPage";

export const metadata: Metadata = {
  alternates: { canonical: "/industries/dropshipping" },
  title: "AI Receptionist for Dropshipping & E-commerce Brands",
  description: "\"Where is my order?\" shouldn't need a human every time. 24/7 order-status, returns and product questions.",
};

const PAGE = industryPage({
  title: "Dropshipping & E-commerce Brands",
  lead: "\"Where is my order?\" is most of your inbox. It doesn't need to be.",
  overviewTitle: "AI receptionist for dropshipping and direct-to-consumer brands.",
  overviewIntro: "Order-status questions, return requests and product questions arrive constantly, in bursts, often outside business hours — and a slow reply drives chargebacks and bad reviews more than almost anything else.",
  overview: [
    { title: "Order-status, answered instantly", body: "It looks up order status, shipping and tracking details and answers the question on the spot, instead of putting the customer in a queue." },
    { title: "Returns and product questions", body: "It walks a customer through your return policy and answers common product questions from your own catalog details." },
    { title: "Escalates what it can't resolve", body: "A damaged item, a dispute or anything unusual is routed straight to your team with the order details already attached." },
  ],
  exampleTitle: "The customer gets an answer, not a ticket number.",
  exampleIntro: "Klaros AI answers order and return questions immediately, so your team only sees the cases that actually need a person.",
  exampleLabel: "Customer",
  lines: [
    { who: "caller", text: "Hi, I ordered 5 days ago and haven't gotten a shipping update." },
    { who: "agent", text: "I'm Klaros AI. Can I get your order number or the email you ordered with?" },
    { who: "caller", text: "It's #10492." },
    { who: "agent", text: "Your order shipped yesterday and is tracking for delivery in 2 days. I've texted you the tracking link." },
    { who: "event", text: "Order status resolved → No ticket needed" },
  ],
  builtTitle: "Built for dropshipping and e-commerce support.",
  features: [
    { title: "Order-status lookups", body: "Answers \"where is my order\" directly from your store's order data, no human needed." },
    { title: "Returns handled consistently", body: "Walks every customer through the same return policy, every time." },
    { title: "24/7, including order spikes", body: "Handles the burst of messages right after a sale or promo without a queue forming." },
    { title: "Escalates the real cases", body: "Damaged items, disputes and anything unusual reach your team with the order already attached." },
  ],
  closingTitle: "Stop losing hours to \"where is my order?\"",
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
