import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { industryPage } from "@/components/marketing/industryPage";

export const metadata: Metadata = {
  alternates: { canonical: "/industries/education" },
  title: "AI Receptionist for Schools & Training Providers",
  description: "Answer every parent and student call, capture the inquiry and book the tour.",
};

const PAGE = industryPage({
  title: "Schools, Nurseries & Training Providers",
  lead: "Answer every parent and student.",
  overviewTitle: "AI receptionist for education providers.",
  overviewIntro: "Admissions season brings a surge of calls from parents and prospective students, often in the evening. Klaros AI answers every call, captures the inquiry, and books the school tour or consultation.",
  overview: [
    { title: "The essentials", body: "The child's age or grade, programme of interest, start date and contact details. It answers common questions about fees, hours and location using the information you provide." },
    { title: "Anything specific goes to admissions", body: "Questions the AI cannot answer go to your admissions team with the details already captured." },
    { title: "Training providers and colleges", body: "It handles course inquiries, intake dates and registration requests." },
  ],
  exampleTitle: "Never lose an admissions inquiry.",
  exampleIntro: "Parents often contact several schools in the same evening. Klaros AI answers at once and moves each family to the next step.",
  exampleLabel: "Admissions inquiry",
  lines: [
    { who: "caller", text: "I'd like to register my daughter for 3rd grade next September. Do you have places?" },
    { who: "agent", text: "I'm Klaros AI, the school's AI receptionist. Which programme are you interested in, and may I book a school tour for you?" },
    { who: "caller", text: "The Montessori programme. A tour on Tuesday would be great." },
    { who: "agent", text: "Thank you. I've requested a Tuesday tour and passed your inquiry to the admissions team. May I take your name and mobile number?" },
    { who: "event", text: "Admissions inquiry → Tour requested" },
  ],
  builtTitle: "Built for admissions teams.",
  features: [
    { title: "Admissions inquiries", body: "Captures age or grade, programme and start date." },
    { title: "School tour booking", body: "Books visits into the slots your team opens." },
    { title: "English and Spanish", body: "Parents are answered in the language they prefer." },
    { title: "Fees, hours and location", body: "Answers routine questions from the information you provide." },
  ],
  closingTitle: "Never miss a parent inquiry again.",
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
