/**
 * The lead pages (fit check, book a call) talk to the public-forms gateway: a separate small service with its own database, e-mail and payments.
 * Set NEXT_PUBLIC_PUBLIC_FORMS_URL to its address (no trailing slash). While it is unset the forms keep using the contact endpoint, so nothing breaks
 * before the gateway address is known.
 */

export const publicFormsUrl = (process.env.NEXT_PUBLIC_PUBLIC_FORMS_URL ?? "").replace(/\/+$/, "");

export class PublicFormError extends Error {}

type Values = Record<string, string | string[]>;

const str = (v: Values, k: string) => (typeof v[k] === "string" ? (v[k] as string).trim() : "");
const list = (v: Values, k: string) => (Array.isArray(v[k]) ? (v[k] as string[]) : []);
const pick = (map: Record<string, string>, answer: string): string | undefined => map[answer];
const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max) : s);
const optional = (obj: Record<string, unknown>) => Object.fromEntries(Object.entries(obj).filter(([, x]) => x !== undefined && x !== ""));

const ROLE = { "Owner or founder": "owner", Manager: "manager", Other: "other" };
const DECIDER = { Yes: "yes", "I decide together with others": "shared", "No, I am gathering information": "no" };
const SIZE = { "1 to 5": "1-5", "6 to 15": "6-15", "16 to 50": "16-50", "51 to 150": "51-150", "More than 150": "150+" };
const OFFICE = { "1 to 5": "1-5", "6 to 15": "6-15", "16 to 50": "16-50", "More than 50": "51+" };
const START = { "This month": "this-month", "In 1 to 3 months": "1-3-months", Later: "later", "Just exploring": "exploring" };
const BUDGET = {
  "Under $1,500": "under-1500",
  "$1,500 to $5,000": "1500-5000",
  "$5,000 to $20,000": "5000-20000",
  "Over $20,000": "over-20000",
  "Not sure yet": "unsure",
};
const DATA = {
  "In business software (CRM, ERP or shop)": "structured",
  "In spreadsheets or Google Sheets": "spreadsheets",
  "In emails and digital documents": "documents",
  "On paper or in manual files": "paper",
  "Not sure, it is all over the place": "unsure",
};
const COMPLIANCE = { "No, standard cloud is fine": "cloud-ok", "Yes, I have specific requirements": "local-hosting", "Not sure": "unsure" };

/** The answers on the fit-check page, in the shape the gateway's fit-check route expects. */
export function fitCheckBody(v: Values) {
  const data = list(v, "data").map((a) => DATA[a as keyof typeof DATA]).filter(Boolean).join(",");
  return optional({
    name: str(v, "name"),
    email: str(v, "email"),
    phone: str(v, "phone"),
    role: pick(ROLE, str(v, "role")),
    decider: pick(DECIDER, str(v, "decides")),
    company: str(v, "company"),
    website: str(v, "website"),
    size: pick(SIZE, str(v, "size")),
    office: pick(OFFICE, str(v, "office")),
    departments: clip(list(v, "departments").join(", "), 400),
    industry: str(v, "industry"),
    country: "United States",
    city: clip(str(v, "location"), 100),
    years: str(v, "years"),
    accounting: str(v, "accounting"),
    erp: str(v, "erp"),
    crm: str(v, "crm"),
    channels: clip(list(v, "channels").join(", "), 300),
    tools: clip(list(v, "tools").join(", "), 300),
    pain: clip(list(v, "bottlenecks").join(", "), 300) || "Not specified",
    problem: str(v, "problem"),
    painHours: clip(str(v, "hours"), 700),
    dataLocation: data,
    compliance: pick(COMPLIANCE, str(v, "privacy")),
    tried: str(v, "tried"),
    start: pick(START, str(v, "start")),
    budget: pick(BUDGET, str(v, "budget")),
    heard: str(v, "heard"),
    consent: true,
  });
}

/** The answers on the book-a-call page, in the shape the gateway's consult-request route expects. */
export function consultBody(v: Values) {
  return optional({
    name: str(v, "name"),
    email: str(v, "email"),
    phone: str(v, "phone"),
    business: str(v, "company"),
    priority: str(v, "priority"),
    notes: str(v, "problem"),
  });
}

export type PublicFormKind = "fit-check" | "consult-request";

export function publicFormBody(kind: PublicFormKind, v: Values) {
  return kind === "fit-check" ? fitCheckBody(v) : consultBody(v);
}

export async function sendPublicForm(kind: PublicFormKind, body: Record<string, unknown>): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${publicFormsUrl}/api/v1/public/${kind}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new PublicFormError("We couldn't reach Klaros. Check your connection and try again.");
  }
  if (res.ok) return;
  const data = (await res.json().catch(() => ({}))) as { error?: string; errors?: Array<{ field?: string; message?: string }> };
  if (res.status === 429) throw new PublicFormError("Too many attempts. Please wait a few minutes and try again.");
  if (res.status >= 500) throw new PublicFormError(data.error ?? "Klaros is having trouble right now. Please try again in a moment.");
  if (data.errors?.some((e) => e.field === "email")) throw new PublicFormError("Enter a valid email address, for example name@company.com.");
  throw new PublicFormError(data.error && data.error !== "Validation failed" ? data.error : "Some answers were not accepted. Please check the form and try again.");
}
