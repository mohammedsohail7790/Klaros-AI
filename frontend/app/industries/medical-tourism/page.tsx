import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/industries/medical-tourism" },
  title: "Klaros AI for Medical Tourism Clinics",
  description: "A patient pipeline, consent-gated intake and safety classifier for clinics and agencies serving international patients — not a generic receptionist with your logo on it.",
};

export default function MedicalTourismPage() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  eyebrow: "Medical Tourism",
  title: "Your International Patient Pipeline, Not Just a Call Log",
  lead: "Patients compare clinics across time zones before they ever book. Klaros answers the moment they reach out, qualifies real interest from noise, and keeps every health detail gated behind consent — built specifically for international patient intake, not folded into a generic receptionist.",
  service: {
    name: "Klaros AI for Medical Tourism",
    description: "A dedicated patient pipeline, consent-gated health intake and safety classifier for clinics and agencies serving international patients, built on the Klaros AI Receptionist and Business Builder.",
    offers: [
      { name: "Medical tourism build", description: "A patient pipeline, consent intake, safety classifier and dashboards built around your providers, procedures and destinations.", price: "3000" },
    ],
  },
  ctas: [
    { label: "Book a Call", href: "/contact" },
    { label: "All industries", href: "/industries" },
  ],
  heroAside: [
    { label: "Who it's for", value: "Clinics and agencies serving international patients" },
    { label: "What's built", value: "Provider directory, patient pipeline, consent-gated intake, referral tracking" },
    { label: "Built-in safety", value: "Emergencies and clinical questions always go to a person" },
    { label: "Languages today", value: "English and Spanish" },
  ],
  blocks: [
    {
      kind: "stats",
      items: [
        { value: "14", label: "knowledge categories seeded for your clinic" },
        { value: "2", label: "languages, English and Spanish" },
        { value: "24/7", label: "inquiry coverage across time zones" },
      ],
    },
    {
      kind: "cards",
      eyebrow: "Built for international patient intake",
      title: "More than a receptionist with your logo on it",
      intro: "Medical tourism inquiries carry health information, cross time zones and need a real provider behind every answer. The pipeline is built around that, not bolted on afterward.",
      items: [
        {
          title: "Provider and procedure directory",
          body: "Every inquiry is checked against your real procedures, verified providers and destinations, so a patient is never told something your clinic can't actually deliver.",
        },
        {
          title: "Consent-gated health intake",
          body: "Health information is only ever stored once a patient gives explicit consent. It's never logged, never shown in lists, and visible only to the roles that manage the module.",
        },
        {
          title: "Safety-first qualification",
          body: "Emergency, diagnosis, prescription and outcome-guarantee requests are detected automatically. A flagged inquiry is never scored as a qualified lead — it goes straight to a person.",
        },
        {
          title: "Referral and commission tracking",
          body: "Every booked consultation keeps its referral source and commission intact, from the first inquiry through to the booked appointment.",
        },
      ],
    },
    {
      kind: "example",
      eyebrow: "In practice",
      title: "The patient books while they're still deciding.",
      intro: "Klaros answers immediately, in the patient's language, and keeps them moving toward a booked consultation instead of a closed tab.",
      lines: [
        { who: "caller", text: "Hi, I'm looking into a procedure abroad. Can you tell me about pricing and recovery time?" },
        { who: "agent", text: "I'm Klaros AI. I can share our package overview and book you a free consultation with the clinic. Which procedure are you considering?" },
        { who: "caller", text: "A dental implant package." },
        { who: "agent", text: "Got it. I'm sending the package details to your email and booking your consultation call." },
        { who: "event", text: "Package sent → Consultation booked" },
      ],
    },
    {
      kind: "cards",
      columns: 2,
      eyebrow: "Proof",
      title: "Already running for a live clinic",
      items: [
        {
          title: "Live on a real travel-and-care brand",
          body: "This pipeline already runs for a live medical tourism tenant on Klaros today, handling real patient inquiries end to end — not a demo environment.",
        },
        {
          title: "Nothing invented, nothing guessed",
          body: "Pricing, providers and availability only ever come from what your clinic has actually verified. Anything unverified is held back rather than guessed at.",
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
        ["Medical tourism build", "A patient pipeline, consent intake, safety classifier and dashboards built around your providers, procedures and destinations.", "About 10 days and up", "$3,000 to $20,000 per build, by scope"],
        ["Klaros Partner", "Ongoing maintenance and tuning as your providers, procedures and volume change, with priority response.", "Monthly · cancel anytime", "From $1,500 per month"],
      ],
    },
    {
      kind: "faq",
      title: "Questions clinics ask before they start.",
      items: [
        { q: "Does the AI ever diagnose or give medical advice?", a: "No. It never diagnoses, prescribes or advises. Any question that touches diagnosis, prescriptions or clinical outcomes is detected automatically and handed to a person." },
        { q: "What happens to a patient's health information?", a: "It's only ever stored with the patient's explicit consent, and it's never logged, aggregated or shown in lists. Only the roles that manage the module can see it." },
        { q: "What if a patient describes an emergency?", a: "Emergency language is detected and routed to a person immediately — it's never scored as a qualified lead or left for a human to find later." },
        { q: "Can it work with our existing providers and procedures?", a: "Yes. Every answer is checked against your real provider directory, procedures and destinations, so nothing is promised that your clinic can't deliver." },
        { q: "Is this different from the generic AI receptionist?", a: "Yes. It's the AI Receptionist plus a dedicated patient pipeline, consent-gated intake and a safety classifier built specifically for international patient inquiries." },
      ],
    },
  ],
  closing: {
    title: "Stop losing patients to the clinic that answers first.",
    body: "Book a call and we'll map your providers, procedures and destinations into a pipeline built for international patients.",
    cta: { label: "Book a Call", href: "/contact" },
    secondary: { label: "All industries", href: "/industries" },
  },
};
