import type { Metadata } from "next";
import ServicePage from "@/components/marketing/ServicePage";
import { industryPage } from "@/components/marketing/industryPage";

export const metadata: Metadata = {
  alternates: { canonical: "/industries/hvac" },
  title: "AI Receptionist for HVAC & Facilities Maintenance",
  description: "Built for firms that run on service agreements: emergencies routed, requests logged by site and unit.",
};

const PAGE = industryPage({
  title: "HVAC & Facilities Maintenance",
  lead: "Built for firms that run on service agreements, not one-off jobs.",
  overviewTitle: "AI receptionist for HVAC and facilities maintenance companies.",
  overviewIntro: "Contract customers expect an answer at any hour, and in the summer a failed cooling unit is an emergency. Klaros AI answers every call, captures the building, unit and fault, and alerts your on-call technician.",
  overview: [
    { title: "Contracts and breakdowns separated", body: "It separates service-agreement inquiries from one-off breakdowns, so sales and service each get the right call with the details already captured." },
    { title: "Tenant requests logged", body: "For property managers and landlords, it also logs tenant requests with the building and unit number." },
    { title: "On-call alerts", body: "Failed units and urgent faults alert your on-call technician within seconds." },
  ],
  exampleTitle: "Keep every maintenance contract running.",
  exampleIntro: "Klaros AI logs each request with building, unit and fault, flags emergencies to your on-call technician, and passes new contract inquiries to your sales team.",
  exampleLabel: "AC breakdown",
  lines: [
    { who: "caller", text: "Our AC stopped in the office on the 7th floor. We have a maintenance contract with you." },
    { who: "agent", text: "I'm Klaros AI, the AI receptionist. Can you confirm the building name and unit number?" },
    { who: "caller", text: "Tower B, suite 704." },
    { who: "agent", text: "Thank you. I've logged this against your contract as urgent and the on-call technician is being alerted now." },
    { who: "event", text: "Contract request → Technician notified" },
  ],
  builtTitle: "Built for contract-based maintenance teams.",
  features: [
    { title: "Contract and one-off requests separated", body: "Each call is tagged so sales and service act on the right one." },
    { title: "Building and unit logging", body: "Every request is recorded against the right site and tenant." },
    { title: "Emergency routing", body: "Failed units and urgent faults alert your on-call technician within seconds." },
    { title: "English and Spanish", body: "Answers building managers, tenants and staff in their own language." },
  ],
  closingTitle: "Never miss a maintenance call again.",
});

export default function Page() {
  return <ServicePage {...PAGE} />;
}
