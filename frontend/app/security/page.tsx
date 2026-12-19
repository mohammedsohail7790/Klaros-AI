import type { Metadata } from "next";
import LegalPage, { LegalSection } from "@/components/LegalPage";

export const metadata: Metadata = {
  alternates: { canonical: "/security" },
  title: "Security",
  description: "How Klaros AI protects your data: encryption, access control, workspace separation, logging and incident response.",
};

const SECTIONS: LegalSection[] = [
  {
    heading: "Our commitment",
    body: [
      "We handle business conversations, customer records and internal workflows across all Klaros AI services. Our approach is simple: collect only what a service needs, limit who and what can access it, and keep a record of what happened. We state our data location plainly so you can assess it against your own obligations.",
    ],
  },
  {
    heading: "Data protection at a glance",
    body: [
    ],
    table: {
      head: ["Safeguard", "How Klaros AI protects you"],
      rows: [
        ["Encryption", "Data is encrypted in transit with TLS and at rest on our hosting infrastructure. Passwords are stored as one-way hashes, never as the password itself."],
        ["Access control", "Only authorised team members who need it can reach client data, with strong authentication. Access is limited by role and sign-in sessions can be revoked."],
        ["Workspace separation", "Each workspace's data is separated from every other workspace's at the database level."],
        ["Least privilege", "Integrations and credentials are scoped to the minimum a workflow requires."],
        ["Data location", "By default, everything runs on standard cloud infrastructure and OpenAI, in the United States."],
        ["Logging", "Workflow runs and system activity are logged, and actions taken by people and by AI are recorded in an audit log, so issues can be traced and reviewed."],
        ["Vendors", "Providers are selected for their security practices and bound by contractual commitments."],
        ["Incident response", "If we confirm an incident affecting your data, we notify you without undue delay and work with you on next steps."],
      ],
    },
  },
  {
    heading: "By service",
    body: [
    ],
    bullets: [
      "AI Receptionist: every call or message starts with AI disclosure; conversations stay within the scope you configure, with handoff to a human; recordings and transcripts follow your retention period.",
      "AI Business Automation: connections use scoped credentials stored securely; workflows read and write only the fields they are built for; you can revoke access any time and we disable the related workflows.",
      "AI Consultancy: we request only the documents and access needed, remove access when the engagement ends, and treat what you share as confidential.",
    ],
  },
  {
    heading: "AI-specific safeguards",
    body: [
      "Agents are designed to stay within approved topics and do not make commitments you have not configured, such as pricing or approvals. Interaction logs let you review conversations and refine behavior.",
    ],
  },
  {
    heading: "Reporting a vulnerability",
    body: [
      "If you believe you have found a security issue, tell us through our contact page with enough detail to reproduce it, and allow reasonable time for a fix before public disclosure. We will acknowledge your report and keep you informed.",
    ],
  },
];

export default function SecurityPage() {
  return (
    <LegalPage
      title="Security"
      intro="Practical safeguards for the Klaros platform, AI Receptionist, Automation and Consultancy."
      sections={SECTIONS}
    />
  );
}
