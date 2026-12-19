import type { Metadata } from "next";
import ArticlePage, { type ArticleProps } from "@/components/marketing/ArticlePage";

export const metadata: Metadata = {
  alternates: { canonical: "/blog/emergency-calls" },
  title: "How to Handle Emergency Calls with an AI Receptionist",
  description: "Emergency calls need speed, accuracy and empathy. Here is how to configure your AI to handle them.",
};

export default function Page() {
  return <ArticlePage {...ARTICLE} />;
}

const ARTICLE: ArticleProps = {
  title: "How to Handle Emergency Calls with an AI Receptionist",
  lead: "Emergency calls require speed, accuracy and empathy. Here's how to configure your AI to handle them well.",
  meta: "Published March 1, 2025 · 5 min read",
  sections: [
    {
      paragraphs: [
        "Picture this: it's 2:00 AM. A customer's pipe just burst and water is flooding their office. They call your number, panicked. Who answers?",
        "With Klaros AI, your AI receptionist answers immediately, with a calm voice that collects the critical details and gets help moving.",
        "A missed emergency call can mean thousands of dollars in lost revenue, a damaged reputation, and a customer who never calls again. An answered emergency call means you dispatch a technician, protect the customer's property, and earn their loyalty.",
      ],
    },
    {
      heading: "Step 1: Define what \"emergency\" means for your business",
      paragraphs: ["Not every after-hours call is an emergency. Before you configure your AI, define exactly what is:"],
      bullets: [
        "Clinics: severe pain, heavy bleeding, breathing difficulty. Route to your on-call provider or direct the caller to 911.",
        "HVAC and facilities maintenance: no cooling in extreme heat, water leaks, power outage, elevator entrapment.",
        "Property managers: flooding, fire-alarm activation, security incidents.",
        "Hotels: guest safety issues, room-access problems, serious maintenance faults.",
      ],
      callout: { label: "Pro tip:", text: "Make a list of red-flag keywords for your industry, such as flooding, smoke, bleeding, seizure or gas leak. The AI uses them to escalate calls." },
    },
    {
      heading: "Step 2: Configure your AI's emergency call flow",
      paragraphs: ["During onboarding you set up your emergency call flow. A typical one looks like this:"],
      numbered: [
        "Answer with urgency: \"I'm Klaros AI, the AI dispatcher for [Your Business]. Are you reporting an emergency?\"",
        "Collect critical details: \"What's the problem? Where are you? Is there immediate danger?\"",
        "Flag and escalate: \"I'm dispatching this as an emergency. Your on-call technician will contact you within 5 minutes.\"",
        "Notify your team: the AI emails your on-call team the job summary with address, problem, customer name and phone number.",
      ],
    },
    {
      heading: "Step 3: Set up your on-call notifications",
      paragraphs: ["The AI is only as good as its notification system."],
      bullets: [
        "Primary contact: your on-call technician's email address.",
        "Backup contact: a second email address that gets the same alert.",
        "Email summary: a detailed email with the full transcript sent to your dispatch team.",
        "Slack notification: a message to your #emergencies channel (through Zapier).",
      ],
      callout: { label: "Example email:", text: "EMERGENCY: Water leak at Tower B, suite 704. Caller reports active flooding. On-call technician: please call 555-010-1234 immediately. Status: dispatching now." },
    },
    {
      heading: "Step 4: Test your emergency flow",
      paragraphs: ["Before you go live, test with a few mock calls:"],
      bullets: [
        "Does the AI recognise your emergency keywords?",
        "Does it capture the address and problem description correctly?",
        "Does the alert email arrive within seconds of the call turning urgent?",
        "Does the backup contact work if the primary doesn't respond?",
      ],
      callout: { label: "Common mistake:", text: "Many businesses never test with a real simulated call. Don't wait for a real emergency to find out your notifications aren't working." },
    },
    {
      heading: "The bottom line",
      paragraphs: ["Emergency calls are the most important calls your business receives. With Klaros AI configured and tested, you never miss one."],
    },
  ],
};
