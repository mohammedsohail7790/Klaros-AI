import type { Metadata } from "next";
import LeadForm, { type LeadSection } from "@/components/marketing/LeadForm";
import LeadPage from "@/components/marketing/LeadPage";

export const metadata: Metadata = {
  alternates: { canonical: "/fit-check" },
  title: "3 Minute Fit Check",
  description: "Answer a few quick questions about your business. No account, no password. We reply by email within 3 business days.",
};

const SECTIONS: LeadSection[] = [
  {
    title: "About you",
    fields: [
      { kind: "text", key: "name", label: "Your name", required: true, placeholder: "Jordan Smith" },
      { kind: "email", key: "email", label: "Work email", required: true, placeholder: "jordan@business.com" },
      { kind: "tel", key: "phone", label: "Phone", placeholder: "(555) 123-4567" },
      { kind: "select", key: "role", label: "Your role", required: true, options: ["Owner or founder", "Manager", "Other"] },
      { kind: "select", key: "decides", label: "Do you decide on projects like this?", required: true, options: ["Yes", "I decide together with others", "No, I am gathering information"] },
    ],
  },
  {
    title: "About the company",
    fields: [
      { kind: "text", key: "company", label: "Company name", required: true, placeholder: "Smith & Co." },
      { kind: "text", key: "website", label: "Website", placeholder: "www.example.com" },
      { kind: "select", key: "size", label: "How many people work in the company?", required: true, options: ["1 to 5", "6 to 15", "16 to 50", "51 to 150", "More than 150"], hint: "Include everyone: office, warehouse, field and shift staff." },
      { kind: "select", key: "office", label: "How many of them work in an office or make decisions?", options: ["1 to 5", "6 to 15", "16 to 50", "More than 50"], hint: "Leave out warehouse, field and shift staff." },
      { kind: "multi", key: "departments", label: "Which departments does the company have?", options: ["Sales", "Operations", "Finance and accounts", "Warehouse or logistics", "Procurement", "HR", "Customer service", "Marketing", "IT"] },
      { kind: "select", key: "industry", label: "What does the company do?", required: true, options: ["Trading or wholesale", "Professional services", "Healthcare", "Hospitality or food", "Real estate", "Logistics or transport", "Construction or contracting", "Education or training", "Retail or e-commerce", "Manufacturing", "Other"] },
      { kind: "text", key: "location", label: "City and state", placeholder: "Austin, TX" },
      { kind: "select", key: "years", label: "How many years has it operated?", options: ["Under 1 year", "1 to 3 years", "4 to 10 years", "More than 10 years"] },
    ],
  },
  {
    title: "What you use today",
    fields: [
      { kind: "select", key: "accounting", label: "Accounting software", required: true, options: ["QuickBooks", "Xero", "Zoho Books", "Excel or spreadsheets only", "Other", "None"] },
      { kind: "select", key: "erp", label: "ERP or business management system", required: true, options: ["SAP Business One", "Odoo", "NetSuite", "Microsoft Dynamics", "Zoho One", "Other", "None"] },
      { kind: "select", key: "crm", label: "Customer records (CRM)", options: ["HubSpot", "Zoho CRM", "Salesforce", "Monday.com", "A spreadsheet", "Text messages only", "Other", "None"] },
      { kind: "multi", key: "channels", label: "How do customers reach you?", options: ["Phone", "Text message", "Email", "Website form", "Walk-in", "Social media", "Marketplace"] },
      { kind: "multi", key: "tools", label: "Other tools you use", options: ["Google Workspace", "Microsoft 365", "Online store (Shopify or similar)", "Point of sale", "Project or task tool", "HR or payroll", "Phone system"] },
    ],
  },
  {
    title: "What is slowing you down",
    fields: [
      { kind: "multi", key: "bottlenecks", label: "Where does the most time or money go?", options: ["Answering calls and messages", "Quotes and invoices", "Scheduling", "Entering the same data in several places", "Reports and admin", "Chasing payments", "Inventory and orders", "Marketing and content", "Onboarding staff", "Something else"], hint: "Choose all that apply." },
      { kind: "textarea", key: "problem", label: "In a sentence or two, what is the problem?", required: true, placeholder: "For example: our invoices are typed by hand from emails and take two days every month." },
      { kind: "text", key: "hours", label: "About how many staff hours a week does each of these take?", hint: "Tick the areas above first, then give a rough number of hours for each." },
      { kind: "textarea", key: "tried", label: "Have you tried to fix it before? What happened?" },
    ],
  },
  {
    title: "Your data and hosting",
    fields: [
      { kind: "multi", key: "data", label: "Where does the information for this task live today?", options: ["In business software (CRM, ERP or shop)", "In spreadsheets or Google Sheets", "In emails and digital documents", "On paper or in manual files", "Not sure, it is all over the place"] },
      { kind: "select", key: "privacy", label: "Do you have strict data privacy or security requirements?", options: ["No, standard cloud is fine", "Yes, I have specific requirements", "Not sure"], hint: "Klaros runs on standard US cloud infrastructure and your data is stored in the United States." },
    ],
  },
  {
    title: "Timing and budget",
    fields: [
      { kind: "select", key: "start", label: "When would you like to start?", required: true, options: ["This month", "In 1 to 3 months", "Later", "Just exploring"] },
      { kind: "select", key: "budget", label: "What could you invest in a first engagement?", options: ["Under $1,500", "$1,500 to $5,000", "$5,000 to $20,000", "Over $20,000", "Not sure yet"], hint: "A first engagement usually starts with the $1,500 one-week Opportunity Audit." },
      { kind: "text", key: "heard", label: "How did you hear about us?" },
    ],
  },
];

export default function FitCheckPage() {
  return (
    <LeadPage
      eyebrow="Klaros AI · Consultancy"
      title="Is Klaros a fit for your business?"
      lead="Answer a few quick questions about your company. It takes about three minutes, with no account and no password. We reply by email."
      note={
        <>
          No obligation · No slide deck · We reply within 3 business days · Only have 10 seconds?{" "}
          <a href="/mini-audit" className="underline">Try the free instant mini-audit</a> instead.
        </>
      }
    >
      <LeadForm
        subject="FIT CHECK request"
        sections={SECTIONS}
        gateway="fit-check"
        submitLabel="Send my answers"
        consent="I agree that Klaros may store these answers and contact me about my request."
        successTitle="Thanks, your answers are on their way."
        successBody="We will reply to {email} within 3 business days. If it looks like a match, we will tell you what happens next."
      />
    </LeadPage>
  );
}
