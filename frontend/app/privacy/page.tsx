import type { Metadata } from "next";
import LegalPage, { LegalSection } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What Klaros AI collects, why, who it is shared with, and the controls you have.",
};

const SECTIONS: LegalSection[] = [
  {
    heading: "Who we are and our role",
    body: [
      "Klaros AI is the brand of Clean Room LLC, doing business as Vertex Connect, a company registered in the State of North Carolina, USA (\"Klaros AI\", \"we\", \"us\"). For website visitors, enquiries and our customers' account details, we are the controller. For data we process on behalf of clients (such as callers' details, customer messages, leads, patient enquiries and CRM records), the client is the controller and we act as processor, on their instructions.",
      "Halla AI is a separate voice and conversation platform that can send enquiries to Klaros. Halla publishes its own policy for the calls it handles.",
    ],
  },
  {
    heading: "What we collect",
    body: [
      "We collect only what each service needs:",
    ],
    bullets: [
      "Website: name, work email, phone, company, role, form and fit-check answers, plus technical data such as IP address and device.",
      "Account and workspace: your name, email address and a one-way hash of your password, plus the customers, leads, tasks, quotes, invoices and notes you or your team enter or import.",
      "AI Receptionist: caller numbers, call audio, transcripts and summaries, chat messages, and details callers provide.",
      "AI Business Automation: data from systems you connect (CRM, calendar, email, spreadsheets), limited to what the workflow needs, and workflow logs.",
      "AI Consultancy: information shared in diagnostic calls, the audit questionnaire and workshops, plus documents and system access you grant.",
      "Activity and audit records: what was done, by whom and when, so that every automated or AI action can be reviewed.",
      "Billing: billing contact and transaction details. Payments are handled by Stripe; we do not store full card numbers.",
    ],
  },
  {
    heading: "How we use data",
    body: [
      "To deliver, support and improve the services; respond to enquiries and run audits and engagements; bill and prevent fraud; protect our systems; and meet legal obligations. We send service updates and, where permitted, marketing you can opt out of. We do not sell personal data.",
    ],
  },
  {
    heading: "AI processing",
    body: [
      "Our services use AI models to transcribe speech, understand requests and generate responses. Callers and message senders are told they are dealing with an AI assistant, and requests needing human judgment can be handed to a person you nominate. We log interactions so you can review and correct them.",
    ],
  },
  {
    heading: "Health and patient information",
    body: [
      "Klaros is built so that sensitive information moves only with the person's permission. Personal details and any health-related information are stored only if the person agreed to that, and withdrawing agreement is recorded and respected.",
      "Klaros never sends a person's identifiable details to a clinic or other provider on its own. A coordinator records the person's own decision to share with one named provider, the provider and the information allowed are recorded, and anything not covered is not shared. Sharing stops if the decision is withdrawn.",
      "Klaros is not a healthcare provider and does not give medical advice.",
    ],
  },
  {
    heading: "Who we share data with",
    body: [
      "We do not sell personal data. We share it only with providers needed to run the services, each bound by confidentiality and data protection commitments and allowed to use it only for that purpose:",
    ],
    bullets: [
      "Hosting and infrastructure: Vercel (web app), Render (application servers) and our managed database provider.",
      "AI processing: OpenAI, for features such as drafting, summarizing, speech and the voice assistant, only when those features are used.",
      "Payments: Stripe, for subscriptions and invoices.",
      "Email and messaging: SendGrid for email and Twilio for voice and text, when enabled.",
      "Professional advisers or authorities when the law requires it.",
    ],
  },
  {
    heading: "Where data is stored and processed",
    body: [
      "By default, your data is stored and processed on standard cloud infrastructure and by OpenAI, in the United States. Where a provider we use processes data elsewhere, we rely on contractual safeguards and the transfer mechanisms allowed by applicable law. A sub-processor list is available on request.",
    ],
  },
  {
    heading: "Retention and call recording",
    body: [
      "We keep data only as long as needed for its purpose, the term of your agreement, or as the law requires. Workspace data is kept while the workspace is active; when a workspace is closed we delete or anonymize its data within a reasonable period, except where the law requires us to keep a record. Recordings, transcripts and messages follow the retention period configured for your account.",
      "Clients decide whether calls are recorded and are responsible for giving callers any notice and obtaining any consent required in their state or country; we can configure opening announcements to help. A person's personal data in a patient enquiry can be erased on request; a minimal, non-identifying history is kept so that consent and audit records stay intact.",
    ],
  },
  {
    heading: "Your rights",
    body: [
      "Depending on where you live, including under US state privacy laws such as California's, you may access, correct, delete or export your personal data, object to or restrict certain processing, and withdraw consent. Contact us through our contact page for data we hold as controller; if your data sits in a client's systems, we will refer your request to that client. We aim to respond within 30 days.",
    ],
  },
  {
    heading: "Cookies, children and security",
    body: [
      "Klaros uses browser storage only to keep you signed in and to remember interface preferences. We do not use advertising cookies. Our services are not directed to anyone under 18. We protect data with the measures described on our Security page.",
    ],
  },
  {
    heading: "Changes and contact",
    body: [
      "We will post updates here with a new date. Privacy requests and questions can be sent through our contact page. Klaros AI is operated by Clean Room LLC, doing business as Vertex Connect.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="December 2, 2026"
      intro="The short version: we collect only what each service needs, tell callers they are speaking with an AI, and never sell your data. By default your data is processed in the United States."
      sections={SECTIONS}
    />
  );
}
