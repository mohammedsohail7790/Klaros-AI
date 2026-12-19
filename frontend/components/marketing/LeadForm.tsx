"use client";

import { useState } from "react";
import { sendContactMessage } from "@/lib/api";
import { friendlyAuthError } from "@/lib/authErrors";
import { PublicFormError, publicFormBody, publicFormsUrl, sendPublicForm, type PublicFormKind } from "@/lib/publicForms";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";

export type LeadField =
  | { kind: "text" | "email" | "tel" | "textarea"; key: string; label: string; required?: boolean; placeholder?: string; hint?: string }
  | { kind: "select"; key: string; label: string; options: string[]; required?: boolean; hint?: string }
  | { kind: "multi"; key: string; label: string; options: string[]; hint?: string };

export type LeadSection = { title: string; fields: LeadField[] };

type Props = {
  /** Shown at the top of the message the team receives, so they can tell the forms apart. */
  subject: string;
  sections: LeadSection[];
  submitLabel: string;
  consent: string;
  successTitle: string;
  successBody: string;
  /** Which public-forms gateway route receives the answers. Used when NEXT_PUBLIC_PUBLIC_FORMS_URL is set; otherwise the contact endpoint is used. */
  gateway?: PublicFormKind;
};

const MAX = 4000;

/** Idea #9: tie the pricing the lead just saw on-site to the one real signal they just gave us about
 * their own budget — the "budget" field fit-check/consult-signup already collect. No audit score to
 * personalize against yet (the Opportunity Audit is still human-delivered, see lib/auditApi.ts), so
 * this maps their own stated range to Klaros' own published prices (app/page.tsx's pricing table),
 * never a number we made up for them. Returns null (renders nothing extra) for every other lead form
 * and for "Not sure yet" or a blank answer. */
function pricingNoteForBudget(budget: string): string | null {
  switch (budget) {
    case "Under $1,500":
      return "Most businesses in this range start with a conversation, not the paid audit — book a call and we'll tell you honestly whether it's worth $1,500 yet.";
    case "$1,500 to $5,000":
      return "That comfortably covers the $1,500 Opportunity Audit, which is usually the right first step at this budget.";
    case "$5,000 to $20,000":
      return "That covers the $1,500 Opportunity Audit plus a first automation build (typically $3,000–$20,000 depending on scope).";
    case "Over $20,000":
      return "At that budget, most owners run the Opportunity Audit first, then build out several automations from the resulting roadmap.";
    default:
      return null;
  }
}

/** A multi-question form for the lead pages. With a gateway route and address configured it sends the structured answers there;
 * otherwise it uses the same public contact endpoint as /contact, with the answers written into the message, one "Question: answer" line each. */
export default function LeadForm({ subject, sections, submitLabel, consent, successTitle, successBody, gateway }: Props) {
  const [values, setValues] = useState<Record<string, string | string[]>>({});
  const [agreed, setAgreed] = useState(false);
  const [trap, setTrap] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const all = sections.flatMap((s) => s.fields);
  const set = (k: string, v: string | string[]) => setValues((p) => ({ ...p, [k]: v }));
  const str = (k: string) => (typeof values[k] === "string" ? (values[k] as string) : "");
  const list = (k: string) => (Array.isArray(values[k]) ? (values[k] as string[]) : []);
  const ready =
    agreed &&
    all.every((f) => !("required" in f && f.required) || str(f.key).trim() !== "") &&
    str("email").trim() !== "";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (gateway && publicFormsUrl) {
      setLoading(true);
      try {
        await sendPublicForm(gateway, publicFormBody(gateway, values));
        setSent(true);
      } catch (err) {
        setError(err instanceof PublicFormError ? err.message : friendlyAuthError(err));
      } finally {
        setLoading(false);
      }
      return;
    }
    const lines = all
      .map((f) => {
        const v = f.kind === "multi" ? list(f.key).join(", ") : str(f.key).trim();
        return v ? `${f.label}: ${v}` : null;
      })
      .filter(Boolean);
    const message = `${subject}\n\n${lines.join("\n")}`;
    if (message.length > MAX) {
      setError("That is a little too long to send. Please shorten the free-text answers and try again.");
      return;
    }
    setLoading(true);
    try {
      await sendContactMessage({ name: str("name").trim(), email: str("email").trim(), message, website: trap || undefined });
      setSent(true);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    const pricingNote = pricingNoteForBudget(str("budget"));
    return (
      <div role="status" className="klaros-card p-6 text-sm text-muted">
        <p className="text-foreground">{successTitle}</p>
        <p className="mt-1">{successBody.replace("{email}", str("email").trim())}</p>
        {pricingNote && (
          <p className="mt-4 rounded-2xl bg-accent-soft p-4 text-foreground">
            Based on what you told us: {pricingNote}
          </p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="klaros-card space-y-8 p-6">
      {sections.map((s) => (
        <fieldset key={s.title} className="space-y-4">
          {s.title && <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-foreground">{s.title}</legend>}
          {s.fields.map((f) => {
            const hint = f.hint ? <p className="text-xs text-muted-foreground">{f.hint}</p> : null;
            if (f.kind === "multi") {
              return (
                <div key={f.key} role="group" aria-label={f.label} className="space-y-2">
                  <p className="klaros-label">{f.label}</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {f.options.map((o) => (
                      <label key={o} className="flex items-center gap-2 text-sm text-foreground">
                        <input
                          type="checkbox"
                          checked={list(f.key).includes(o)}
                          onChange={(e) => set(f.key, e.target.checked ? [...list(f.key), o] : list(f.key).filter((x) => x !== o))}
                        />
                        {o}
                      </label>
                    ))}
                  </div>
                  {hint}
                </div>
              );
            }
            return (
              <div key={f.key} className="space-y-1">
                <Field label={f.label + ("required" in f && f.required ? "" : " (optional)")}>
                  {f.kind === "select" ? (
                    <select className="klaros-input" required={f.required} value={str(f.key)} onChange={(e) => set(f.key, e.target.value)}>
                      <option value="">Choose…</option>
                      {f.options.map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  ) : f.kind === "textarea" ? (
                    <textarea className="klaros-input min-h-[110px]" rows={4} required={f.required} placeholder={f.placeholder} value={str(f.key)} onChange={(e) => set(f.key, e.target.value)} />
                  ) : (
                    <Input type={f.kind} required={f.required} placeholder={f.placeholder} value={str(f.key)} onChange={(e) => set(f.key, e.target.value)} />
                  )}
                </Field>
                {hint}
              </div>
            );
          })}
        </fieldset>
      ))}
      {/* Honeypot: hidden from people and from assistive tech; a bot that fills it is ignored server-side. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
        </label>
      </div>
      <label className="flex items-start gap-2 text-sm text-muted">
        <input type="checkbox" className="mt-1" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>
          {consent} <a href="/privacy" className="underline">Privacy notice</a>
        </span>
      </label>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button type="submit" disabled={loading || !ready} className="w-full">
        {loading ? "Sending..." : submitLabel}
      </Button>
      <p className="text-xs text-muted-foreground">Please don&apos;t type passwords, card numbers or ID numbers in these boxes.</p>
    </form>
  );
}
