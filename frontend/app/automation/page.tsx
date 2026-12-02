import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  title: "AI Business Automation | Klaros AI",
  description: "Connect your CRM, scheduling, quoting and invoicing so repeat work runs itself and nothing falls through the cracks.",
};

export default function AutomationPage() {
  return (
    <ServicePage
      eyebrow="AI Business Automation"
      title="Stop doing by hand what a system can do."
      lead="We connect the tools you already use and automate the repeat work between them: follow-ups, scheduling, quotes and invoices."
      chips={["Built around your operations", "Works with your existing tools", "Run and improved with you"]}
      ctas={[
        { label: "Book a call", href: "/contact" },
        { label: "Where it helps", href: "#where-it-helps" },
      ]}
      blocks={[
        {
          kind: "list",
          eyebrow: "Sound familiar?",
          title: "Where good teams lose hours.",
          items: [
            "Leads that go cold because nobody followed up",
            "Data typed into several systems by hand",
            "Quotes and invoices that wait for someone to send them",
            "Scheduling done over email and text",
            "Reports that take a day to put together",
            "Tools that do not talk to each other",
          ],
        },
        {
          kind: "cards",
          id: "where-it-helps",
          eyebrow: "How we help",
          title: "Automation that fits how you work.",
          items: [
            { title: "Lead follow-up", body: "New enquiries get a prompt, consistent response and a clear next step." },
            { title: "Scheduling", body: "Bookings, reminders and rescheduling handled without back and forth." },
            { title: "Quoting", body: "Quotes prepared and sent from the details you already have." },
            { title: "Invoicing", body: "Invoices created and chased on a schedule you set." },
            { title: "CRM upkeep", body: "Records stay up to date without manual entry." },
            { title: "Reporting", body: "The numbers you check each week, gathered for you." },
          ],
        },
        {
          kind: "steps",
          eyebrow: "How it works",
          title: "From a conversation to a running system.",
          items: [
            { title: "Map", body: "We learn how work actually moves through your business." },
            { title: "Choose", body: "We pick what is worth automating first." },
            { title: "Build", body: "An AI engineer builds and connects it to your tools." },
            { title: "Run", body: "We watch it with you and improve it over time." },
          ],
        },
        {
          kind: "faq",
          title: "Common questions",
          items: [
            { q: "Do I need to change my tools?", a: "Usually not. We start with the tools you already use and connect them." },
            { q: "Who builds it?", a: "An AI engineer from our team, working from your actual processes." },
            { q: "Where should we start?", a: "The consultancy can help you decide what is worth building first." },
            { q: "How do I get started?", a: "Book a call and we will talk through your operations." },
          ],
        },
      ]}
      closing={{
        title: "Give your team their time back.",
        body: "Tell us where the manual work is and we will show you what can run itself.",
        cta: { label: "Book a call", href: "/contact" },
        secondary: { label: "See the receptionist", href: "/receptionist" },
      }}
    />
  );
}
