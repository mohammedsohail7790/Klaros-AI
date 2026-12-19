import type { Metadata } from "next";
import LeadPage from "@/components/marketing/LeadPage";
import MiniAuditForm from "@/components/marketing/MiniAuditForm";

export const metadata: Metadata = {
  alternates: { canonical: "/mini-audit" },
  title: "Free Instant Mini-Audit",
  description: "Answer 3 quick questions and get an instant, free first take on where AI pays back first in your business.",
};

export default function MiniAuditPage() {
  return (
    <LeadPage
      eyebrow="Klaros AI · Free"
      title="Get an instant first take, free."
      lead="Answer 3 quick questions. No email, no account. For the full picture -- a prioritised roadmap with a fixed price for every line -- see the $1,500 Opportunity Audit."
      note="Want the real thing? Start the 3 minute Fit Check instead."
    >
      <MiniAuditForm />
    </LeadPage>
  );
}
