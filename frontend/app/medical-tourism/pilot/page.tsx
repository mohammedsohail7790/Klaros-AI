"use client";

import { useCallback, useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import AppShell from "@/components/AppShell";
import { useAuth } from "@/lib/useAuth";
import {
  ApiError,
  MedicalTourismPilotBlueprint,
  MedicalTourismPilotReadiness,
  getPilotBlueprint,
  getPilotReadiness,
  seedPilotKnowledge,
} from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";

/** Honest labels for the knowledge states: a template is never presented as business fact. */
function knowledgeLabel(c: { exists: boolean; placeholder: boolean; verified: boolean }): string {
  if (!c.exists) return "Not created";
  if (c.verified) return "Verified business data";
  if (c.placeholder) return "Placeholder — needs verified data";
  return "Not marked as verified";
}

export default function MedicalTourismPilotPage() {
  const { token, user, loading: authLoading } = useAuth();
  const [readiness, setReadiness] = useState<MedicalTourismPilotReadiness | null>(null);
  const [blueprint, setBlueprint] = useState<MedicalTourismPilotBlueprint | null>(null);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [r, b] = await Promise.all([getPilotReadiness(token), getPilotBlueprint(token)]);
      setReadiness(r);
      setBlueprint(b);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to load the pilot setup.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function seed() {
    if (!token) return;
    setSeeding(true);
    setError(null);
    try {
      await seedPilotKnowledge(token);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create the knowledge templates.");
    } finally {
      setSeeding(false);
    }
  }

  return (
    <AppShell user={user}>
      <div className="space-y-8 px-8 py-8">
        <PageHeader
          title="Medical Tourism pilot setup"
          description="What is in place, what still needs real business data, and the AI workforce specification. Nothing here is presented as live unless it is."
          icon={ClipboardCheck}
        />

        {authLoading || loading ? (
          <Skeleton />
        ) : error ? (
          <div className="rounded-md border border-danger/25 bg-danger/[0.06] p-4 text-sm text-danger">
            {error}{" "}
            <button onClick={load} className="ml-2 underline">
              Retry
            </button>
          </div>
        ) : readiness && blueprint ? (
          <>
            {readiness.demo_mode ? (
              <p className="rounded-md border border-warning/30 bg-warning/[0.06] p-3 text-sm" data-testid="demo-banner">
                {readiness.demo_mode} Every record here is demo data.
              </p>
            ) : null}
            <section aria-labelledby="readiness">
              <h2 id="readiness" className="mb-2 text-lg font-semibold">
                Readiness
              </h2>
              <p className="mb-3 text-sm text-muted">
                {readiness.providers} active providers · {readiness.procedures} procedures · {readiness.patient_leads} patient enquiries
              </p>
              <ul className="list-disc space-y-1 pl-5 text-sm" data-testid="blockers">
                {readiness.blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
              <p className="mt-3 rounded-md border border-border bg-surface p-3 text-sm text-muted" data-testid="halla-gap">
                {readiness.halla_side_gap}
              </p>
            </section>

            <section aria-labelledby="knowledge">
              <div className="mb-2 flex items-center justify-between">
                <h2 id="knowledge" className="text-lg font-semibold">
                  Knowledge ({readiness.knowledge.verified} of {readiness.knowledge.total} verified)
                </h2>
                <button onClick={seed} disabled={seeding} className="klaros-btn-primary">
                  {seeding ? "Creating..." : "Create missing templates"}
                </button>
              </div>
              <div className="klaros-table-wrap">
                <table className="klaros-table">
                  <thead className="bg-surface text-muted">
                    <tr>
                      <th className="px-4 py-2">Category</th>
                      <th className="px-4 py-2">State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {readiness.knowledge.categories.map((c) => (
                      <tr key={c.key} className="border-t border-border">
                        <td className="px-4 py-2">{c.title}</td>
                        <td className="px-4 py-2 text-muted" data-testid={`knowledge-${c.key}`}>
                          {knowledgeLabel(c)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section aria-labelledby="workforce">
              <h2 id="workforce" className="mb-2 text-lg font-semibold">
                AI workforce (specification)
              </h2>
              <p className="mb-3 text-sm text-muted" data-testid="workforce-status">
                Status: {blueprint.ai_workforce.deployment_status === "SPECIFIED_NOT_DEPLOYED" ? "Specified — not deployed" : blueprint.ai_workforce.deployment_status}
              </p>
              <div className="grid gap-4 md:grid-cols-3">
                {blueprint.ai_workforce.agents.map((a) => (
                  <article key={a.key} className="rounded-md border border-border p-4">
                    <h3 className="font-medium">{a.name}</h3>
                    <p className="mt-1 text-sm text-muted">{a.purpose}</p>
                    <p className="mt-2 text-xs font-medium text-foreground">Never:</p>
                    <ul className="list-disc pl-5 text-xs text-muted">
                      {a.never.map((n) => (
                        <li key={n}>{n}</li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            </section>

            <section aria-labelledby="escalation">
              <h2 id="escalation" className="mb-2 text-lg font-semibold">
                Hand over to a person when
              </h2>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {blueprint.human_escalation.triggers.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
