import type { Metadata } from "next";
import ArticlePage, { type ArticleProps } from "@/components/marketing/ArticlePage";

export const metadata: Metadata = {
  alternates: { canonical: "/blog/crm-integrations" },
  title: "7 CRM Integrations for Your AI Receptionist",
  description: "Zapier plus Klaros AI plus these CRMs means automatic follow-up that never sleeps.",
};

export default function Page() {
  return <ArticlePage {...ARTICLE} />;
}

const crm = (heading: string, body: string, zap?: string) => ({
  heading,
  paragraphs: [body],
  ...(zap ? { callout: { label: "Zap idea:", text: zap } } : {}),
});

const ARTICLE: ArticleProps = {
  title: "7 CRM Integrations That Will Double Your Lead Conversion",
  lead: "Zapier plus Klaros AI plus these CRMs means automatic follow-up that never sleeps. Turn every call into a customer.",
  meta: "Published February 20, 2025 · 6 min read",
  sections: [
    {
      paragraphs: [
        "The challenge: you're capturing leads with your AI receptionist, but then what? If you're entering leads into your CRM by hand, you're losing time and losing deals.",
        "When Klaros AI captures a lead, it can push that lead into your CRM straight away. No manual data entry and no delay. Here are seven CRMs to pair with it.",
      ],
    },
    crm("1. HubSpot", "Native integration. When Klaros AI captures a qualified lead, it creates a contact in HubSpot, logs the call transcript, and assigns the lead to your sales team.", "When Klaros AI captures a lead → create contact in HubSpot → assign to owner → send welcome email"),
    crm("2. Salesforce", "Native integration (basic). Leads captured by the AI are created as leads or contacts in Salesforce. Advanced workflows are available through Zapier.", "When Klaros AI captures a lead → create lead in Salesforce → assign to queue → log call activity"),
    crm("3. Pipedrive", "Zapier integration. Create deals in Pipedrive from Klaros AI leads, so you can track every opportunity.", "When Klaros AI captures a lead → create deal in Pipedrive → add call transcript as note → set follow-up reminder"),
    crm("4. Zoho CRM", "Zapier integration. Push leads from Klaros AI into Zoho CRM with all the conversation details.", "When Klaros AI captures a lead → create contact in Zoho → add lead details → assign to sales rep"),
    crm("5. Copper", "Zapier integration. Copper's Google Workspace integration makes it a favourite for Google users. Create leads and log calls automatically."),
    crm("6. Freshsales", "Zapier integration. Create contacts and deals in Freshsales from Klaros AI calls."),
    crm("7. Insightly", "Zapier integration. A good fit for small to mid-size businesses. Create contacts, leads and opportunities automatically."),
    {
      heading: "Why it matters",
      paragraphs: ["When a lead is captured at 2:00 AM, your CRM has already logged it and assigned it to your sales team by morning. Fast follow-up is one of the strongest levers on conversion."],
    },
  ],
};
