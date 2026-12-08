import type { Metadata } from "next";
import { Suspense } from "react";
import LeadPage from "@/components/marketing/LeadPage";
import AuditPay from "@/components/marketing/AuditPay";
import AuditLink from "@/components/marketing/AuditLink";
import { auditConfigured, SUPPORT_EMAIL } from "@/lib/auditApi";

export const metadata: Metadata = {
  title: "Your audit is ready | Klaros AI",
  description:
    "Pay the audit fee and we send you the full audit. Opened from the private link in our email.",
  robots: { index: false, follow: false },
};

export default function AuditPayPage() {
  return (
    <LeadPage
      eyebrow="Klaros AI · Consultancy"
      title="Your audit is ready"
      lead="Pay the audit fee and we send you the full audit."
    >
      {auditConfigured() ? (
        <Suspense fallback={null}>
          <AuditLink>{(token) => <AuditPay token={token} />}</AuditLink>
        </Suspense>
      ) : (
        <p className="klaros-card p-6 text-sm text-muted">
          This page is not available yet. Please write to {SUPPORT_EMAIL}.
        </p>
      )}
    </LeadPage>
  );
}
