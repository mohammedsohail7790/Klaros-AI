"use client";

import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";

/** Reads the private link's token (?t=...) from the address and hands it to the page. */
export default function AuditLink({
  children,
}: {
  children: (token: string) => ReactNode;
}) {
  const token = useSearchParams().get("t") ?? "";
  return <>{children(token)}</>;
}
