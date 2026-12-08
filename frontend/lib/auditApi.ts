import { PublicFormError, publicFormsUrl } from "@/lib/publicForms";

/**
 * The paid Opportunity Audit talks to the public-forms gateway. Both pages open from a private signed link we email (?t=...): the questionnaire and the payment page.
 * Nothing about the client is stored in the browser except their half-filled answers.
 */

export const SUPPORT_EMAIL = "hello@meetklaros.com";

export const auditConfigured = (): boolean => publicFormsUrl !== "";
const base = (): string => `${publicFormsUrl}/api/v1/public/audit`;

export type LinkInfo = {
  valid: boolean;
  expired?: boolean;
  kind?: string;
  company?: string;
  expiresAt?: string;
  priceAvailable?: boolean;
  priceText?: string | null;
  windowDays?: number;
  error?: string;
};

export type Draft = { savedAt: number; fields: Record<string, string> };

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Is this link good, and what is it for? The server can be asleep for the first request, so a failed check is retried a few times before giving up. */
export async function checkLink(
  token: string,
  wait: (ms: number) => Promise<void> = sleep,
): Promise<LinkInfo> {
  if (!token) return { valid: false };
  let lastError: unknown = new Error("unreachable");
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(`${base()}/link?t=${encodeURIComponent(token)}`, {
        cache: "no-store",
      });
      if (res.status >= 500 || res.status === 304) throw new Error("retry");
      return (await res.json().catch(() => ({ valid: false }))) as LinkInfo;
    } catch (err) {
      lastError = err;
      if (attempt < 4) await wait(1500 * (attempt + 1));
    }
  }
  throw lastError;
}

/** The copy of the half-filled questionnaire kept on our side, so the client can carry on from another device. Null when there is none or it is unavailable. */
export async function getDraft(token: string): Promise<Draft | null> {
  try {
    const res = await fetch(`${base()}/draft?t=${encodeURIComponent(token)}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: { data?: { savedAt?: number; fields?: unknown } };
    };
    const d = json?.data?.data;
    if (d && d.fields && typeof d.fields === "object")
      return {
        savedAt: Number(d.savedAt) || 0,
        fields: d.fields as Record<string, string>,
      };
  } catch {
    /* offline or asleep: keep working here */
  }
  return null;
}

/** "ok": saved. "stop": the server will never accept this (bad or expired link, too large), so stop trying. "retry": try again later. */
export async function saveDraft(
  token: string,
  draft: Draft,
  leaving = false,
): Promise<"ok" | "stop" | "retry"> {
  try {
    const res = await fetch(`${base()}/draft`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ t: token, data: draft }),
      keepalive: leaving,
    });
    if (res.ok) return "ok";
    return res.status === 400 || res.status === 410 || res.status === 413
      ? "stop"
      : "retry";
  } catch {
    return "retry";
  }
}

async function failure(
  res: Response,
  fallback: string,
): Promise<PublicFormError> {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (res.status === 429)
    return new PublicFormError(
      "Too many attempts. Please wait a few minutes and try again.",
    );
  return new PublicFormError(data.error || fallback);
}

export async function submitAnswers(
  token: string,
  answers: Record<string, string>,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${base()}/form2`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, answers }),
    });
  } catch {
    throw new PublicFormError(
      `We couldn't reach Klaros. Check your connection and try again, or email ${SUPPORT_EMAIL}.`,
    );
  }
  if (!res.ok)
    throw await failure(
      res,
      `Something went wrong. Please email ${SUPPORT_EMAIL} directly.`,
    );
}

/** Starts the Stripe Checkout session and returns the address to send the client to. */
export async function startPayment(token: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${base()}/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
  } catch {
    throw new PublicFormError(
      `We couldn't reach Klaros. Check your connection and try again, or email ${SUPPORT_EMAIL}.`,
    );
  }
  if (!res.ok)
    throw await failure(
      res,
      `We could not start the payment. Please write to ${SUPPORT_EMAIL}.`,
    );
  const data = (await res.json().catch(() => ({}))) as { url?: string };
  if (!data.url)
    throw new PublicFormError(
      `We could not start the payment. Please write to ${SUPPORT_EMAIL}.`,
    );
  return data.url;
}

/** What to tell someone whose link did not check out. */
export function badLinkText(info: LinkInfo | null): string {
  return info?.expired
    ? `This link has expired. Please email ${SUPPORT_EMAIL} and we will help.`
    : `This link is not valid. Please open the whole link from our email, or write to ${SUPPORT_EMAIL}.`;
}
