import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/receptionist/integrations" },
  title: "AI Receptionist Integrations",
  description: "Connect Klaros AI to your CRM and calendar directly, and to 5,000+ other apps through Zapier.",
};

export default function IntegrationsPage() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  eyebrow: "AI Receptionist · Integrations",
  title: "Works with the tools you already use.",
  lead: "Connect Klaros AI to your CRM and calendar directly, and to 5,000+ other apps through Zapier.",
  ctas: [
    { label: "Get My AI Receptionist", href: "/contact" },
    { label: "Back to the overview", href: "/receptionist" },
  ],
  blocks: [
    {
      kind: "cards",
      eyebrow: "01 · Direct connections",
      title: "Native, no Zapier needed.",
      columns: 2,
      items: [
        { title: "Google Calendar.", body: "Two-way sync. When the AI books an appointment it appears on your calendar at once. Professional plan." },
        { title: "Calendly.", body: "The AI checks your Calendly availability and books directly. Available on all plans; Professional adds native sync." },
        { title: "HubSpot.", body: "Leads the AI captures are created as contacts or deals in HubSpot automatically. Professional plan." },
        { title: "Salesforce.", body: "Basic lead and contact creation. Advanced workflows are available through Zapier. Professional plan." },
      ],
    },
    {
      kind: "list",
      eyebrow: "02 · Everything else",
      title: "5,000+ apps through Zapier.",
      intro: "If it connects to Zapier, it connects to Klaros AI. Every new lead the AI captures can be sent to your other apps.",
      items: ["Salesforce", "HubSpot", "Pipedrive", "Zoho CRM", "Acuity", "Setmore", "Slack", "Microsoft Teams", "Google Sheets", "Airtable", "Mailchimp", "QuickBooks", "Asana", "Trello", "Notion"],
      note: "Examples: a captured lead becomes a CRM contact or a spreadsheet row, a booked appointment lands in Google Calendar with a confirmation email, and a new-call message goes to a Slack channel.",
    },
  ],
  closing: {
    title: "Connect your tools in minutes.",
    body: "Free for 14 days. No credit card.",
    cta: { label: "Get My AI Receptionist", href: "/contact" },
    secondary: { label: "Back to the overview", href: "/receptionist" },
  },
};
