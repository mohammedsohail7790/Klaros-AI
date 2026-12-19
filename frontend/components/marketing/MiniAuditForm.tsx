"use client";

import { useState } from "react";
import { runMiniAudit, type MiniAuditResult } from "@/lib/api";
import { friendlyAuthError } from "@/lib/authErrors";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";

const TEAM_SIZES = ["1 to 5", "6 to 15", "16 to 50", "51 to 150", "More than 150"];

/** The free instant mini-audit: 3 quick questions, an answer in seconds. Distinct from the paid,
 * human-delivered Opportunity Audit -- `result.mode` is always shown, never hidden, so a visitor
 * never mistakes this quick AI take for the real thing. */
export default function MiniAuditForm() {
  const [industry, setIndustry] = useState("");
  const [teamSize, setTeamSize] = useState(TEAM_SIZES[0]);
  const [bottleneck, setBottleneck] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MiniAuditResult | null>(null);

  const ready = industry.trim() !== "" && bottleneck.trim().length >= 10;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setError(null);
    setLoading(true);
    try {
      const r = await runMiniAudit({ industry: industry.trim(), team_size: teamSize, bottleneck: bottleneck.trim() });
      setResult(r);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  if (result) {
    return (
      <div className="klaros-card space-y-5 p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">
          {result.mode === "ai" ? "AI-generated, just now" : "Instant take (no AI provider was available for this one)"}
        </p>
        {result.findings.map((f) => (
          <div key={f.title}>
            <p className="font-semibold text-foreground">{f.title}</p>
            <p className="mt-1 text-sm text-muted">{f.body}</p>
          </div>
        ))}
        <p className="rounded-2xl bg-accent-soft p-4 text-sm text-foreground">{result.closing}</p>
        <Button type="button" variant="secondary" onClick={() => setResult(null)}>
          Run it again
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="klaros-card space-y-5 p-6">
      <Field label="What does your business do?">
        <Input value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="e.g. Real estate brokerage" required />
      </Field>
      <Field label="How many people work there?">
        <select
          value={teamSize}
          onChange={(e) => setTeamSize(e.target.value)}
          className="klaros-input"
        >
          {TEAM_SIZES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </Field>
      <Field label="In a sentence, what's slowing you down most?">
        <textarea
          value={bottleneck}
          onChange={(e) => setBottleneck(e.target.value)}
          rows={3}
          className="klaros-input"
          placeholder="e.g. We answer calls by hand and miss a lot after hours."
          required
        />
      </Field>
      {error && <p className="text-sm text-danger">{error}</p>}
      <Button type="submit" disabled={!ready || loading} className="w-full">
        {loading ? "Thinking…" : "Get my free take"}
      </Button>
      <p className="text-center text-xs text-muted">
        No email required. This is a quick automated first look, not the full paid Opportunity Audit.
      </p>
    </form>
  );
}
