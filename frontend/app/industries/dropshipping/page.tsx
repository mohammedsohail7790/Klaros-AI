import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/industries/dropshipping" },
  title: "Klaros AI for Dropshipping & E-commerce Brands",
  description: "An order and fulfillment pipeline that never guesses a price, a stock number or a delivery date — built specifically for dropshipping, not a generic receptionist.",
};

export default function DropshippingPage() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  eyebrow: "Dropshipping & E-commerce",
  title: "An Order Pipeline That Knows What It Doesn't Know",
  lead: "\"Where is my order?\" stops being a guess. Klaros tracks every enquiry, order, shipment and return against your real catalogue — and never invents a price, a stock number or a delivery date to close the conversation.",
  service: {
    name: "Klaros AI for Dropshipping",
    description: "A dedicated order and fulfillment pipeline, deterministic qualification and commerce safety classifier for dropshipping and e-commerce brands, built on the Klaros AI Receptionist and Business Builder.",
    offers: [
      { name: "Dropshipping build", description: "A catalogue, order pipeline, qualification and commerce safety layer built around your suppliers, products and policies.", price: "3000" },
    ],
  },
  ctas: [
    { label: "Book a Call", href: "/contact" },
    { label: "All industries", href: "/industries" },
  ],
  heroAside: [
    { label: "Who it's for", value: "Dropshipping and direct-to-consumer brands" },
    { label: "What's built", value: "Catalogue, enquiries, orders, fulfillment, shipping and returns" },
    { label: "Built-in safety", value: "Chargeback, fraud and fabrication attempts are flagged, not guessed around" },
    { label: "What you keep", value: "Supplier, product, order and return records, tenant-isolated" },
  ],
  blocks: [
    {
      kind: "stats",
      items: [
        { value: "8", label: "tenant-isolated data tables: suppliers to returns" },
        { value: "17", label: "knowledge categories seeded for your catalogue" },
        { value: "24/7", label: "order-status coverage, including order spikes" },
      ],
    },
    {
      kind: "cards",
      eyebrow: "Built for dropshipping order pipelines",
      title: "More than a receptionist with your logo on it",
      intro: "Order support lives or dies on knowing what's actually true about stock, shipping and price. The pipeline is built to say \"I don't know yet\" instead of guessing.",
      items: [
        {
          title: "Unknown stays unknown",
          body: "Price, stock, delivery window and return eligibility are only ever shown when they've actually been recorded. Nothing is guessed just to close the conversation.",
        },
        {
          title: "Deterministic qualification",
          body: "Enquiries are qualified against your real catalogue: availability, shipping regions, budget and margin. An unclear case stays pending instead of being scored as a false positive.",
        },
        {
          title: "Commerce safety classifier",
          body: "Chargeback, fraud, payment-dispute and fabrication attempts — invented specs, prices or delivery dates — are detected automatically and routed to a person.",
        },
        {
          title: "Full order lifecycle",
          body: "Enquiry → qualified → order → fulfillment → shipped → delivered → return → refund, tracked as real state machines, not a spreadsheet someone forgets to update.",
        },
      ],
    },
    {
      kind: "example",
      eyebrow: "In practice",
      title: "The customer gets an answer, not a ticket number.",
      intro: "Klaros answers order and return questions immediately, so your team only sees the cases that actually need a person.",
      lines: [
        { who: "caller", text: "Hi, I ordered 5 days ago and haven't gotten a shipping update." },
        { who: "agent", text: "I'm Klaros AI. Can I get your order number or the email you ordered with?" },
        { who: "caller", text: "It's #10492." },
        { who: "agent", text: "Your order shipped yesterday and is tracking for delivery in 2 days. I've texted you the tracking link." },
        { who: "event", text: "Order status resolved → No ticket needed" },
      ],
    },
    {
      kind: "cards",
      columns: 2,
      eyebrow: "Proof",
      title: "Already running for a live store",
      items: [
        {
          title: "Live on a real dropshipping brand",
          body: "This pipeline already runs for a live dropshipping tenant on Klaros today, handling real orders end to end — not a demo environment.",
        },
        {
          title: "No payment moved, no money held",
          body: "Klaros records orders, payments and refunds that your team confirms. It never collects a payment or moves money itself.",
        },
      ],
    },
    {
      kind: "table",
      id: "pricing",
      eyebrow: "Pricing",
      title: "Fixed price. Fixed timeline. In writing.",
      intro: "The exact price is set before any work begins, the same way it is for every Klaros build.",
      head: ["Service", "What you get", "Timeline", "Price"],
      rows: [
        ["Dropshipping build", "A catalogue, order pipeline, qualification and commerce safety layer built around your suppliers, products and policies.", "About 10 days and up", "$3,000 to $20,000 per build, by scope"],
        ["Klaros Partner", "Ongoing maintenance and tuning as your catalogue, suppliers and order volume change, with priority response.", "Monthly · cancel anytime", "From $1,500 per month"],
      ],
    },
    {
      kind: "faq",
      title: "Questions store owners ask before they start.",
      items: [
        { q: "Does it guess stock levels or delivery dates?", a: "No. Price, stock, delivery window and return eligibility only ever show when they've actually been recorded. Unknown stays unknown rather than being guessed." },
        { q: "What happens with a chargeback or fraud attempt?", a: "It's detected automatically and routed straight to a person, flagged with the category — never guessed around or resolved automatically." },
        { q: "Can it handle returns and refunds?", a: "It tracks the full return and refund state from request to close. Your team confirms and records the refund; Klaros never moves money itself." },
        { q: "What if a customer asks something the AI can't verify?", a: "It's flagged so the answer only ever comes from your verified catalogue and policy data — never invented on the spot." },
        { q: "Is this different from the generic AI receptionist?", a: "Yes. It's the AI Receptionist plus a dedicated order, fulfillment and returns pipeline with qualification and commerce safety built specifically for dropshipping." },
      ],
    },
  ],
  closing: {
    title: "Stop guessing your way through order support.",
    body: "Book a call and we'll map your catalogue, suppliers and policies into an order pipeline built for dropshipping.",
    cta: { label: "Book a Call", href: "/contact" },
    secondary: { label: "All industries", href: "/industries" },
  },
};
