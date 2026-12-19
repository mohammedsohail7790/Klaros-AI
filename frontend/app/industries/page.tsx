import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/industries" },
  title: "Industries We Serve",
  description: "An AI receptionist pre-configured for clinics, law firms, brokers, real estate, schools, hospitality, automotive and HVAC.",
};

export default function IndustriesPage() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  eyebrow: "Industries",
  title: "Industries We Serve",
  lead: "Pre-configured for the businesses that drive the US economy, answering in English or Spanish.",
  ctas: [
    { label: "Book a Call", href: "/contact" },
    { label: "View pricing", href: "/#pricing" },
  ],
  blocks: [
    {
      kind: "cards",
      eyebrow: "01 · All industries",
      title: "Pick yours.",
      items: [
        { title: "Clinics & Medical", body: "Appointment booking, new-patient intake.", href: "/industries/clinics" },
        { title: "Real Estate", body: "Lead qualification, showing requests.", href: "/industries/realtors" },
        { title: "Legal & Business Advisers", body: "Consultation booking, new-matter and formation inquiries.", href: "/industries/legal" },
        { title: "HVAC & Facilities Maintenance", body: "Service-agreement requests, emergency routing.", href: "/industries/hvac" },
        { title: "Hotels & Restaurants", body: "Reservations, group and event inquiries.", href: "/industries/hospitality" },
        { title: "Automotive", body: "Test drives, rentals, service bookings.", href: "/industries/automotive" },
        { title: "Schools & Training", body: "Admissions inquiries, school tours.", href: "/industries/education" },
        { title: "Insurance & Mortgage", body: "Quote requests, renewals, callbacks.", href: "/industries/insurance" },
        { title: "Medical Tourism", body: "24/7 international patient intake, package questions.", href: "/industries/medical-tourism" },
        { title: "Dropshipping & E-commerce", body: "Order-status, returns, product questions.", href: "/industries/dropshipping" },
      ],
    },
  ],
  closing: {
    title: "Don't see your industry?",
    body: "The AI is configured around your calls, whatever your business. Talk to us.",
    cta: { label: "Book a Call", href: "/contact" },
    secondary: { label: "See the solutions", href: "/solutions" },
  },
};
