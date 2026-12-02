import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  title: "AI Receptionist | Klaros AI",
  description: "An AI receptionist that answers every call, books appointments, captures leads and takes messages for your business, day and night.",
};

export default function ReceptionistPage() {
  return (
    <ServicePage
      eyebrow="AI Receptionist"
      title="Never miss another call."
      lead="Klaros AI answers your calls around the clock, books appointments, captures leads and passes you a clear summary of every conversation."
      chips={["Answers 24/7", "Books into your calendar", "Clear summary of every call"]}
      ctas={[
        { label: "Book a call", href: "/contact" },
        { label: "See how it works", href: "#how-it-works" },
      ]}
      blocks={[
        {
          kind: "cards",
          id: "what-it-does",
          eyebrow: "What it does",
          title: "A front desk that is always on.",
          intro: "Set up around your business, your hours and your rules.",
          items: [
            { title: "Answers every call", body: "Day, night and weekends. Callers reach a helpful voice instead of voicemail." },
            { title: "Schedules appointments", body: "Checks your availability and books straight into your calendar." },
            { title: "Captures leads", body: "Collects name, number and what the caller needs, and passes it on." },
            { title: "Takes messages", body: "Every conversation ends with a short written summary for you." },
            { title: "Routes calls", body: "Sends urgent or specific calls to the right person when you want them to." },
            { title: "Follows your after-hours rules", body: "Different behaviour for open hours, lunch, evenings and holidays." },
          ],
        },
        {
          kind: "steps",
          id: "how-it-works",
          eyebrow: "How it works",
          title: "Set up with you, not left to you.",
          items: [
            { title: "Tell us about your business", body: "Services, hours, common questions and how you like calls handled." },
            { title: "We configure your agent", body: "An AI engineer sets the voice, wording and call rules to fit." },
            { title: "Connect your tools", body: "Link your calendar and CRM so bookings and leads land where you work." },
            { title: "Go live and refine", body: "We review real calls with you and adjust as you go." },
          ],
        },
        {
          kind: "example",
          eyebrow: "What a call can look like",
          title: "An illustrative example.",
          intro: "Wording is configured for your business. This example is for illustration only.",
          lines: [
            { who: "caller", text: "Hi, I'd like to book an appointment for next week." },
            { who: "agent", text: "Happy to help. What day works best, and can I take your name and number?" },
            { who: "caller", text: "Tuesday afternoon. It's Sam, 555-0100." },
            { who: "agent", text: "Thanks Sam. I have 2:30 pm on Tuesday. Shall I book it?" },
            { who: "event", text: "Appointment booked and summary sent to the team." },
          ],
        },
        {
          kind: "list",
          eyebrow: "Who it is for",
          title: "Businesses where the phone is the front door.",
          items: ["Home services and trades", "Clinics and wellness", "Salons and studios", "Legal and professional services", "Real estate and property", "Any small team that cannot always pick up"],
          note: "Callers are told they are speaking with an AI assistant.",
        },
        {
          kind: "faq",
          title: "Common questions",
          items: [
            { q: "Will callers know it is AI?", a: "Yes. The receptionist says it is an AI assistant, in a natural and friendly way." },
            { q: "Can it book into my calendar?", a: "Yes. We connect your calendar so it only offers times you are free." },
            { q: "What happens if it cannot help?", a: "It takes a message and flags the call, or routes it to you, depending on the rules we set." },
            { q: "Do I set it up myself?", a: "No. An AI engineer configures it around your business and adjusts it with you." },
            { q: "How do I get started?", a: "Book a call and we will talk through your business and what you need." },
          ],
        },
      ]}
      closing={{
        title: "Let every call get answered.",
        body: "Talk to us about what your phones need to do.",
        cta: { label: "Book a call", href: "/contact" },
        secondary: { label: "See automation", href: "/automation" },
      }}
    />
  );
}
