import type { Metadata } from "next";
import LeadPage from "@/components/marketing/LeadPage";
import { SUPPORT_EMAIL } from "@/lib/auditApi";

export const metadata: Metadata = {
  title: "Thank you, payment received | Klaros AI",
  robots: { index: false, follow: false },
};

export default function AuditPaidPage() {
  return (
    <LeadPage
      eyebrow="Klaros AI · Consultancy"
      title="Thank you, payment received"
      lead={`We will send your audit to the email address you gave us. If you do not see it within one business day, write to ${SUPPORT_EMAIL}.`}
    >
      <p className="klaros-card p-6 text-sm text-muted">
        Nothing more is needed from you right now.
      </p>
    </LeadPage>
  );
}
