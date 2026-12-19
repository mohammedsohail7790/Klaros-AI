"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  SUPPORT_EMAIL,
  badLinkText,
  checkLink,
  startPayment,
  type LinkInfo,
} from "@/lib/auditApi";
import { PublicFormError } from "@/lib/publicForms";

/** The payment page: shows the company and the audit fee from the private link, then sends the client to Stripe's hosted checkout. */
export default function AuditPay({ token }: { token: string }) {
  const [link, setLink] = useState<LinkInfo | null | "error">(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    checkLink(token)
      .then((info) => !cancelled && setLink(info))
      .catch(() => !cancelled && setLink("error"));
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      window.location.href = await startPayment(token);
    } catch (err) {
      setError(
        err instanceof PublicFormError
          ? err.message
          : `We could not start the payment. Please write to ${SUPPORT_EMAIL}.`,
      );
      setBusy(false);
    }
  }

  let body: React.ReactNode;
  if (link === null) body = <p role="status">Checking your link…</p>;
  else if (link === "error")
    body = (
      <p role="alert" className="text-danger">
        We could not check your link. Please try again.
      </p>
    );
  else if (!link.valid || link.kind !== "pay")
    body = (
      <p role="alert" className="text-danger">
        {badLinkText(link)}
      </p>
    );
  else if (!link.priceAvailable)
    body = (
      <p>
        {link.company}: your audit is ready. We will send you an invoice by
        email.
      </p>
    );
  else {
    body = (
      <>
        <p className="font-semibold text-foreground">{link.company}</p>
        <p className="my-2 text-2xl text-foreground">
          Opportunity Audit: {link.priceText}
        </p>
        <p className="text-sm">
          Please pay by{" "}
          {link.expiresAt
            ? new Date(link.expiresAt).toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })
            : "the date in your email"}{" "}
          to receive your audit. After that this order is closed.
        </p>
        <Button
          type="button"
          onClick={pay}
          disabled={busy}
          className="mt-5 w-full"
        >
          Pay securely
        </Button>
        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}
      </>
    );
  }

  return (
    <div className="klaros-card p-6 text-center text-muted">
      {body}
      <p className="mt-4 text-sm">
        What you get: a prioritised roadmap with payoff estimates and a fixed
        build price for every opportunity, valid for 30 days.
      </p>
      <p className="mt-4 text-xs text-muted-foreground">
        Card payment is handled by Stripe. If you confirm your project within 30
        days of receiving the audit, the audit fee is credited toward the
        implementation. Once we deliver your audit, the fee cannot be refunded.
        Questions? Write to {SUPPORT_EMAIL}.
      </p>
    </div>
  );
}
