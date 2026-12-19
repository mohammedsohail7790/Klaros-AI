import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/receptionist/forwarding" },
  title: "Call Forwarding Guides",
  description: "Set up Klaros AI in minutes: port your number, get a new one, or forward calls from your mobile carrier or business phone system.",
};

export default function ForwardingPage() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  eyebrow: "Call Forwarding Guides",
  title: "Set Up Klaros AI in Minutes",
  lead: "Step-by-step instructions for mobile carriers and business phone systems.",
  ctas: [
    { label: "Get My AI Receptionist", href: "/contact" },
    { label: "Back to the overview", href: "/receptionist" },
  ],
  blocks: [
    {
      kind: "cards",
      eyebrow: "Three ways to connect",
      title: "Choose how to get your calls to Klaros AI.",
      columns: 3,
      items: [
        { tag: "Option 1", title: "Port your number", body: "Transfer your existing number to Klaros AI. Takes 5–10 days." },
        { tag: "Option 2", title: "Get a new number", body: "Get a brand new number from Klaros AI. Available immediately." },
        { tag: "Option 3", title: "Forward calls", body: "Forward calls from your existing carrier. Takes 5–15 minutes and you keep your number. This guide covers this option." },
      ],
    },
    {
      kind: "cards",
      eyebrow: "Mobile carriers",
      title: "Forwarding codes for your phone.",
      intro: "Unconditional sends every call straight to Klaros AI, so your phone never rings. Conditional only forwards when you don't pick up, your line is busy, or your phone is off. Most businesses prefer conditional so they can still answer personally.",
      columns: 2,
      items: [
        { title: "AT&T and T-Mobile: forward every call", body: "Activate: dial **21* followed by your Klaros AI number, then #. Example: **21*15555550123#. Cancel: dial ##21#." },
        { title: "AT&T and T-Mobile: forward when you miss it", body: "Busy: **67*number# (cancel ##67#). No answer: **61*number# (cancel ##61#). Unreachable: **62*number# (cancel ##62#). Tip: ##002# cancels all conditional forwarding at once." },
        { title: "Verizon: forward every call", body: "Activate: dial *72, wait for the tone, then enter your Klaros AI number. Cancel: dial *73." },
        { title: "Verizon: forward when you miss it", body: "No answer: *71 followed by the number (cancel *720). Busy: *90 followed by the number (cancel *900)." },
      ],
    },
    {
      kind: "list",
      eyebrow: "A note on codes",
      title: "If a code does not work.",
      items: ["Codes can vary by device, plan or roaming status", "Contact your carrier's support line", "Check your carrier's app, which usually lets you manage forwarding", "Our support team can walk you through it"],
    },
    {
      kind: "steps",
      eyebrow: "Business VoIP or PBX",
      title: "Forwarding from a business phone system.",
      intro: "If your business uses a cloud phone system or PBX, forwarding is set in your provider's admin portal rather than with a dial code.",
      items: [
        { title: "Log in", body: "Open your phone system's admin portal and find the call handling or forwarding settings for your number." },
        { title: "Add the destination", body: "Add your Klaros AI number as a forwarding destination." },
        { title: "Choose the mode", body: "Choose unconditional (always forward) or conditional (forward when unanswered or busy). If conditional, set a ring time of 10–15 seconds." },
        { title: "Save and test", body: "Save the changes and test with a call to your business number." },
      ],
    },
    {
      kind: "faq",
      title: "Troubleshooting",
      items: [
        { q: "Calls are going to voicemail instead of Klaros AI", a: "Your carrier may have a shorter ring timeout. Set your forward time to 10–15 seconds." },
        { q: "I hear two greetings (carrier voicemail and Klaros AI)", a: "Disable your carrier's voicemail. Contact your provider to turn off the default mailbox." },
        { q: "Forwarding works but caller ID shows my own number", a: "This is normal. Your carrier sends the original caller ID inside the call metadata. Klaros AI can see the real caller." },
        { q: "Do these codes work while roaming?", a: "Usually yes, but international roaming can sometimes disable call forwarding. If a code fails while abroad, set it up before you travel." },
      ],
    },
  ],
  closing: {
    title: "Our support team can help you configure forwarding for any carrier.",
    body: "Free for 14 days. No credit card.",
    cta: { label: "Get My AI Receptionist", href: "/contact" },
    secondary: { label: "Contact support", href: "/contact" },
  },
};
