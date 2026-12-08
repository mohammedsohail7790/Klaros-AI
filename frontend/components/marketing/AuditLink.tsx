"use client";

import { useSearchParams } from "next/navigation";
import AuditPay from "@/components/marketing/AuditPay";
import AuditQuestionnaire from "@/components/marketing/AuditQuestionnaire";

/** Reads the private link's token (?t=...) from the address and hands it to the page it belongs to. */
export default function AuditLink({ view }: { view: "form" | "pay" }) {
  const token = useSearchParams().get("t") ?? "";
  return view === "pay" ? (
    <AuditPay token={token} />
  ) : (
    <AuditQuestionnaire token={token} />
  );
}
