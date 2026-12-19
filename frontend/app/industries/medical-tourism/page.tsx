import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { industryPage } from "@/components/marketing/industryPage";

export const metadata: Metadata = {
  alternates: { canonical: "/industries/medical-tourism" },
  title: "AI Receptionist for Medical Tourism Clinics",
  description: "Never lose an international patient inquiry to time zones. 24/7 intake, procedure questions and consultation booking in English and Spanish.",
};

const PAGE = industryPage({
  title: "Medical Tourism & International Patient Clinics",
  lead: "A patient inquiring at 2am their time shouldn't wait for your office to open.",
  overviewTitle: "AI receptionist for clinics and agencies serving international patients.",
  overviewIntro: "Medical tourism inquiries arrive around the clock, from patients in other time zones, often comparing several clinics before they book. The first clinic to answer, in the patient's language, usually wins the booking.",
  overview: [
    { title: "Always open", body: "Every inquiry is answered the moment it arrives, day or night, instead of waiting for a human to be at a desk in your timezone." },
    { title: "Procedure and package questions", body: "It answers common questions about procedures, recovery time, travel logistics and package pricing, and books a consultation call for anything that needs a clinician." },
    { title: "No medical advice", body: "The AI never diagnoses or advises. It qualifies the inquiry and hands it to your team." },
  ],
  exampleTitle: "The patient books while they're still deciding.",
  exampleIntro: "Klaros AI answers immediately, in the patient's language, and keeps them moving toward a booked consultation instead of a closed tab.",
  exampleLabel: "Prospective patient",
  lines: [
    { who: "caller", text: "Hi, I'm looking into a procedure abroad. Can you tell me about pricing and recovery time?" },
    { who: "agent", text: "I'm Klaros AI. I can share our package overview and book you a free consultation with the clinic. Which procedure are you considering?" },
    { who: "caller", text: "A dental implant package." },
    { who: "agent", text: "Got it. I'm sending the package details to your email and booking your consultation call." },
    { who: "event", text: "Package sent → Consultation booked" },
  ],
  builtTitle: "Built for medical tourism and international patient teams.",
  features: [
    { title: "24/7 coverage across time zones", body: "Patients abroad get an answer the moment they reach out, not when your office opens." },
    { title: "Package and logistics questions", body: "Answers pricing, travel and recovery questions from your own package details, then books the consultation." },
    { title: "English and Spanish", body: "Patients describe their interest in the language they're comfortable in." },
    { title: "Qualified handoff to your team", body: "Every booked consultation arrives with the procedure, timeline and contact details already captured." },
  ],
  closingTitle: "Never lose a patient to a slower clinic.",
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
