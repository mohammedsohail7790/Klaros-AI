import type { Metadata } from "next";
import LegalPage, { LegalSection } from "@/components/LegalPage";

export const metadata: Metadata = {
  alternates: { canonical: "/terms" },
  title: "Terms of Use",
  description: "The agreement that applies when you use Klaros AI: accounts, payment, acceptable use, your data, and how either side can end it.",
};

const SECTIONS: LegalSection[] = [
  {
    heading: "Who we are and what these terms cover",
    body: [
      "Klaros AI is the brand of Clean Room LLC, doing business as Vertex Connect, a company registered in the State of North Carolina, USA (\"Klaros AI\", \"we\", \"us\"). These Terms govern your use of this site and our services. By creating an account or using them, you agree to these Terms on behalf of yourself and your business, and confirm you are allowed to bind it.",
    ],
  },
  {
    heading: "Our services",
    body: [
      "Klaros AI offers:",
    ],
    bullets: [
      "Klaros platform: software that helps a business plan, set up and operate itself, including customer and lead management, consent records, tasks, finance tracking, a website builder, marketing tools and AI assistance. Features marked as planned or not connected are not part of the service until they are available.",
      "AI Receptionist: voice and chat agents that answer, qualify and route inbound inquiries.",
      "AI Business Automation: custom workflows and integrations across your CRM, calendar, messaging and internal tools.",
      "AI Consultancy: audits, roadmaps, fixed-scope implementation, ongoing partnership and team training.",
    ],
  },
  {
    heading: "Eligibility and accounts",
    body: [
      "The services are for businesses and professionals aged 18 or over. You confirm you have authority to bind your company. Give accurate information, keep your password private, and tell us promptly if you think your account was accessed without permission. You are responsible for your credentials and all activity under your account, including what people you invite do.",
    ],
  },
  {
    heading: "Service-specific terms",
    body: [
    ],
    bullets: [
      "AI Receptionist: the agent identifies itself as an AI assistant and must never be presented as human. It is not an emergency line; route emergencies to a person or emergency services. Call handling depends on telephony and messaging networks outside our control.",
      "AI Business Automation: we build to the scope agreed in writing. You authorize the connections listed in that scope and remain responsible for your own licenses with those providers. Changes by third-party platforms may require extra work or fees.",
      "AI Consultancy: each engagement has a written scope with deliverables, timeline and price. The Opportunity Audit is a paid diagnostic with no obligation to proceed. Implementation is fixed price and fixed timeline; scope changes are agreed in writing first. Klaros AI Partner is a monthly retainer. Team Training is delivered on agreed dates. Timelines depend on timely access and decisions from your team.",
    ],
  },
  {
    heading: "AI outputs and advice",
    body: [
      "AI systems can make mistakes. You are responsible for supervising how AI is used in your business and for reviewing anything drafted by AI before it is sent, published or relied on. Klaros is not a healthcare provider, does not give medical advice and must not be used for emergencies. Nothing we provide, including consultancy findings, is legal, medical, tax, financial or regulatory advice.",
    ],
  },
  {
    heading: "Your responsibilities",
    body: [
    ],
    bullets: [
      "Use the services lawfully, in line with the data protection, telecom, advertising and consumer laws that apply to you and your customers, including health-related rules where relevant.",
      "Give all notices and obtain all consents required, including for call recording and messaging, and honor withdrawal of that permission.",
      "Have the legal right and the person's permission to record, use and contact the people whose details you put into Klaros.",
      "Check any clinic, provider, price, claim or document before relying on or publishing it. Klaros records the checks you make; it does not certify a provider.",
      "Do not use the services for fraud, spam, impersonation, unlawful surveillance, deceptive messages or harmful content, do not attempt to access another workspace's data or disrupt the service, and do not reverse engineer or resell them.",
    ],
  },
  {
    heading: "Fees and payment",
    body: [
      "New workspaces start with a 14-day free trial. Displayed prices are in US dollars and exclude applicable sales tax, which is added at checkout where required. Payments are processed by Stripe. Subscriptions renew until cancelled; you can cancel anytime, effective at the end of the billing period, and we may change prices with advance notice before your next renewal. Refunds are handled as described here, including a 7-day refund on your first payment. Consultancy engagements are also subject to the payment terms in their written scope.",
    ],
  },
  {
    heading: "Ownership and your data",
    body: [
      "You keep all rights to your data and content, and you can export or delete it. You give us permission to host and process it only to provide the services, as described in our Privacy Policy. Once paid in full, you own the custom deliverables we create for you. We keep ownership of our pre-existing products, including the Klaros platform, AI Receptionist and AI Business Automation, and of our general methods and know-how, and license them to you as part of the services you buy.",
    ],
  },
  {
    heading: "Confidentiality, support and providers",
    body: [
      "Each party will protect the other's non-public business information and use it only for the services. Support is available 9am to 5pm Eastern Time, Monday to Friday. The services rely on third-party providers for telephony, messaging, speech, language models, payments and hosting; we are not responsible for their outages outside our reasonable control.",
    ],
  },
  {
    heading: "Disclaimers and liability",
    body: [
      "The services are provided \"as is\" and \"as available\". To the fullest extent permitted by law, we are not liable for indirect or consequential loss, including lost profits or leads, and our total liability for any claim is limited to the fees you paid for the relevant service in the 12 months before the claim. Nothing here limits liability that cannot be limited by law.",
    ],
  },
  {
    heading: "Suspension and termination",
    body: [
      "You may stop using the services at any time. We may suspend or end access for breach of these Terms, security or legal risk, or non-payment. After termination, your data is available for export on request for a reasonable period, then deleted as described in our Privacy Policy. Sections that by their nature should continue (for example data, liability and payment) survive ending.",
    ],
  },
  {
    heading: "Governing law",
    body: [
      "These Terms are governed by the laws of the State of North Carolina, USA. The parties will first try to resolve any dispute in good faith; unresolved disputes are subject to the courts of North Carolina unless a written agreement says otherwise.",
    ],
  },
  {
    heading: "Changes and contact",
    body: [
      "We may update these Terms; material changes are posted here with a new date. Continued use means you accept them. Questions can be sent through our contact page.",
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Use"
      updated="December 2, 2026"
      intro="The short version: these terms cover all Klaros AI services. Cancel anytime, with a 7-day refund on your first payment."
      sections={SECTIONS}
    />
  );
}
