import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { solutionPage } from "@/components/marketing/solutionPage";

export const metadata: Metadata = {
  alternates: { canonical: "/solutions/multilingual" },
  title: "Bilingual AI Answering, English and Spanish",
  description: "Never lose a customer to a language barrier. English and Spanish included on every plan.",
};

const PAGE = solutionPage({
  title: "English and Spanish AI Answering",
  lead: "Never lose a customer to a language barrier again. English and Spanish are included on every plan.",
  intro: "The AI automatically detects the caller's language and responds seamlessly, with no menu to press and no transfer.",
  capabilities: ["English and Spanish on all plans", "Auto language detection, no menu required", "Full feature support in both languages", "No extra charge for bilingual support", "Consistent quality in both languages"],
  example: {
    title: "A call in Spanish.",
    lines: [
      { who: "caller", text: "Hola, necesito hacer una cita para mañana." },
      { who: "agent", text: "Hola, habla Klaros AI, el recepcionista de inteligencia artificial. Con gusto le ayudo. ¿A qué hora le conviene?" },
      { who: "caller", text: "¿A las 10 de la mañana?" },
      { who: "agent", text: "Tengo disponible las 10 de la mañana y ya la reservé. Recibirá un mensaje de confirmación." },
      { who: "event", text: "Appointment booked → Confirmation sent" },
    ],
  },
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
