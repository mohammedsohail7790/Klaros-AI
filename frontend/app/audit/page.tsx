import type { Metadata } from "next";
import { Suspense } from "react";
import LeadPage from "@/components/marketing/LeadPage";
import AuditQuestionnaire from "@/components/marketing/AuditQuestionnaire";
import AuditLink from "@/components/marketing/AuditLink";
import { auditConfigured, SUPPORT_EMAIL } from "@/lib/auditApi";

export const metadata: Metadata = {
  title: "Opportunity Audit questionnaire | Klaros AI",
  description:
    "The details we need to study your business. Opened from the private link in our email.",
  robots: { index: false, follow: false },
};

export default function AuditPage() {
  return (
    <LeadPage
      eyebrow="Klaros AI · Consultancy"
      title="Opportunity Audit questionnaire"
      lead="The details we need to study your business. It takes about 20 minutes. Your answers are saved on this device as you type, so you can close the page and come back."
    >
      {auditConfigured() ? (
        <Suspense fallback={null}>
          <AuditLink>
            {(token) => <AuditQuestionnaire token={token} />}
          </AuditLink>
        </Suspense>
      ) : (
        <p className="klaros-card p-6 text-sm text-muted">
          This page is not available yet. Please write to {SUPPORT_EMAIL}.
        </p>
      )}
    </LeadPage>
  );
}
