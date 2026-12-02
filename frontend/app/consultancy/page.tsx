import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  title: "AI Consultancy | Klaros AI",
  description: "Find out where AI will pay off in your business, with a clear roadmap you can act on, from the team that builds it.",
};

export default function ConsultancyPage() {
  return (
    <ServicePage
      eyebrow="AI Consultancy"
      title="Know what is worth building before you build it."
      lead="We look at how your business really runs, find where AI helps, and give you a plain roadmap. If you want it built, the same team builds it."
      chips={["Practical, not theoretical", "Written roadmap", "Same team builds and runs it"]}
      ctas={[
        { label: "Book a call", href: "/contact" },
        { label: "Three ways to start", href: "#ways-to-start" },
      ]}
      blocks={[
        {
          kind: "cards",
          id: "ways-to-start",
          eyebrow: "Three ways to start",
          title: "Pick the starting point that fits.",
          columns: 3,
          items: [
            { tag: "Conversation", title: "Fit call", body: "A short call to talk through your business and see whether we can help." },
            { tag: "Assessment", title: "Opportunity Audit", body: "We study your operations and deliver a prioritised list of what to automate and why." },
            { tag: "Build", title: "Build and run", body: "We build the highest-value items and keep them running with you." },
          ],
        },
        {
          kind: "steps",
          eyebrow: "How it works",
          title: "Four steps, one team.",
          items: [
            { title: "Fit call", body: "We learn your business and goals." },
            { title: "Opportunity Audit", body: "We map your operations and rank the opportunities." },
            { title: "Build", body: "An AI engineer builds what you choose." },
            { title: "Run", body: "We run and improve it alongside you." },
          ],
        },
        {
          kind: "list",
          eyebrow: "Who it is for",
          title: "Teams that are busy running the business.",
          items: ["Owner-led and growing businesses", "Teams with repeat manual work", "Businesses unsure where to start with AI", "Leaders who want a plan before spending"],
        },
        {
          kind: "faq",
          title: "Common questions",
          items: [
            { q: "What do I get from an audit?", a: "A written roadmap: what to automate, in what order, and what each item involves." },
            { q: "Do I have to buy a build afterwards?", a: "No. The roadmap is yours to act on however you choose." },
            { q: "How is it priced?", a: "Pricing depends on the scope. We agree it with you before any work starts." },
            { q: "Where is my data kept?", a: "Our Privacy Policy and Security page explain how data is handled and where it is stored." },
            { q: "How do I get started?", a: "Book a call and we will talk through where you are." },
          ],
        },
      ]}
      closing={{
        title: "Start with a conversation.",
        body: "Tell us about your business and we will tell you honestly where AI can help.",
        cta: { label: "Book a call", href: "/contact" },
        secondary: { label: "See automation", href: "/automation" },
      }}
    />
  );
}
