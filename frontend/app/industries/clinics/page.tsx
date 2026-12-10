import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { industryPage } from "@/components/marketing/industryPage";

export const metadata: Metadata = {
  alternates: { canonical: "/industries/clinics" },
  title: "AI Receptionist for Clinics & Medical Practices",
  description: "Every patient call answered, new patients booked, urgent cases routed to your team.",
};

const PAGE = industryPage({
  title: "Clinics & Medical Practices",
  lead: "Every patient call answered, and every new patient captured.",
  overviewTitle: "AI receptionist for private clinics and practices.",
  overviewIntro: "Front desks are busy with patients in the room while new patients keep calling, many outside clinic hours. Klaros AI answers every call, books the appointment and confirms the details.",
  overview: [
    { title: "The routine, handled", body: "New or returning patient, preferred provider, treatment inquiry, available slots, and clinic location and hours." },
    { title: "Urgent symptoms go to your team", body: "Urgent symptoms are never handled by the AI. They go to your staff or the emergency number you set." },
    { title: "No medical advice", body: "The AI never gives medical advice or diagnoses. It books appointments, answers practical questions, and passes anything clinical to your team." },
  ],
  exampleTitle: "Let your front desk focus on the patients in the room.",
  exampleIntro: "Every call is answered and every new patient is captured. Requests your team must act on reach them with the details already collected: name, mobile number, treatment, preferred provider and time.",
  exampleLabel: "New patient",
  lines: [
    { who: "caller", text: "I'd like to book a teeth-whitening appointment, preferably Thursday evening." },
    { who: "agent", text: "I'm Klaros AI, the clinic's AI receptionist. Is this your first visit with us?" },
    { who: "caller", text: "Yes, my first visit." },
    { who: "agent", text: "Welcome. Thursday at 6:30 pm is available. May I take your name and mobile number to confirm?" },
    { who: "event", text: "New patient → Appointment booked" },
  ],
  builtTitle: "Built around how clinics actually take bookings.",
  features: [
    { title: "Appointment booking", body: "Books into the slots you open, by provider and treatment." },
    { title: "English and Spanish", body: "Patients speak in the language they are comfortable with, and the AI answers in kind." },
    { title: "Urgent cases routed to your team", body: "Anything urgent goes straight to staff or the emergency number you set." },
    { title: "After-hours coverage", body: "New patients who call at night or on weekends are booked instead of lost." },
  ],
  closingTitle: "Never miss a new patient again.",
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
