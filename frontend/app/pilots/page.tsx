"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import AppShell from "@/components/AppShell";
import { useAuth } from "@/lib/useAuth";
import { ApiError, PilotReport, PilotStatus, getPilotReport, getPilotsOverview, seedPilotDemo } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";

const LABELS: Record<PilotStatus, string> = { READY: "Ready", BLOCKED: "Blocked", NOT_READY: "Not ready", DEMO_ONLY: "Demo only" };
const DIMENSION_LABELS: Record<string, string> = {
  ENGINEERING_READY: "Engineering",
  BUSINESS_DATA_READY: "Business data",
  KNOWLEDGE_READY: "Knowledge",
  WORKFORCE_READY: "Workforce",
  INTEGRATION_READY: "Integrations",
  PRODUCTION_READY: "Production",
};
const TONE: Record<PilotStatus, string> = {
  READY: "border-success/30 text-success",
  BLOCKED: "border-danger/30 text-danger",
  NOT_READY: "border-border text-muted",
  DEMO_ONLY: "border-warning/30 text-warning",
};
const DOMAIN_ROUTE: Record<string, string> = { medical_tourism: "/medical-tourism/pilot", dropshipping: "/dropshipping/pilot" };

function Badge({ status, testId }: { status: PilotStatus; testId?: string }) {
  return (
    <span data-testid={testId} className={`rounded-full border px-2 py-0.5 text-xs font-medium ${TONE[status]}`}>
      {LABELS[status]}
    </span>
  );
}

function PilotCard({ report, seeding, onSeed }: { report: PilotReport; seeding: boolean; onSeed: () => void }) {
  const open = report.blockers.filter((b) => b.status !== "RESOLVED");
  return (
    <article className="space-y-5 rounded-md border border-border p-5" data-testid={`pilot-${report.key}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold">{report.title}</h2>
          <Badge status={report.status} testId={`status-${report.key}`} />
        </div>
        <div className="flex items-center gap-3 text-sm">
          {DOMAIN_ROUTE[report.key] ? (
            <Link href={DOMAIN_ROUTE[report.key]} className="underline">
              Open pilot setup
            </Link>
          ) : null}
          <button onClick={onSeed} disabled={seeding || !report.enabled || report.mode === "DEMO_SYNTHETIC"} className="klaros-btn-primary">
            {seeding ? "Creating..." : report.mode === "DEMO_SYNTHETIC" ? "Demo created" : "Create local demo"}
          </button>
        </div>
      </div>

      {!report.enabled ? <p className="text-sm text-muted">This module is not enabled for your business.</p> : null}
      {report.demo_label ? (
        <p className="rounded-md border border-warning/30 bg-warning/[0.06] p-3 text-sm" data-testid={`demo-${report.key}`}>
          {report.demo_label} Demo data never counts as real business data or verified knowledge.
        </p>
      ) : null}

      <div className="grid gap-3 md:grid-cols-3">
        {Object.entries(report.dimensions).map(([key, d]) => (
          <div key={key} className="rounded-md border border-border p-3" data-testid={`dim-${report.key}-${key}`}>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">{DIMENSION_LABELS[key] ?? key}</span>
              <Badge status={d.status} />
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted">
              {d.reasons.slice(0, 3).map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {report.chain.length ? (
        <div>
          <h3 className="mb-2 text-sm font-semibold">Business chain</h3>
          <ol className="flex flex-wrap gap-2 text-xs" data-testid={`chain-${report.key}`}>
            {report.chain.map((n) => (
              <li key={n.key} className={`rounded-md border px-2 py-1 ${TONE[n.status]}`} title={n.detail}>
                {n.label}
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      <div>
        <h3 className="mb-2 text-sm font-semibold">Production blockers ({open.length} open)</h3>
        <div className="klaros-table-wrap">
          <table className="klaros-table">
            <thead className="bg-surface text-muted">
              <tr>
                <th className="px-3 py-2">Blocker</th>
                <th className="px-3 py-2">Why</th>
                <th className="px-3 py-2">Owner</th>
                <th className="px-3 py-2">What is needed</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {report.blockers.map((b) => (
                <tr key={b.key} className="border-t border-border align-top" data-testid={`blocker-${report.key}-${b.key}`}>
                  <td className="px-3 py-2 font-medium">{b.blocker}</td>
                  <td className="px-3 py-2 text-muted">{b.why}</td>
                  <td className="px-3 py-2">{b.owner}</td>
                  <td className="px-3 py-2 text-muted">{b.what_is_needed}</td>
                  <td className="px-3 py-2">{b.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </article>
  );
}

export default function PilotsPage() {
  const { token, user, loading: authLoading } = useAuth();
  const [reports, setReports] = useState<PilotReport[]>([]);
  const [limitation, setLimitation] = useState("");
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const overview = await getPilotsOverview(token);
      setLimitation(overview.halla_limitation);
      setReports(await Promise.all(overview.pilots.map((p) => getPilotReport(token, p.key))));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to load the pilots.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function seed(key: string) {
    if (!token) return;
    setSeeding(key);
    setError(null);
    try {
      await seedPilotDemo(token, key);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create the demo.");
    } finally {
      setSeeding(null);
    }
  }

  return (
    <AppShell user={user}>
      <div className="space-y-8 px-8 py-8">
        <PageHeader
          title="Pilot control center"
          description="How far each business pilot has actually got. Passing tests and demo data never make a pilot production-ready."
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
        ) : (
          <>
            {limitation ? (
              <p className="rounded-md border border-border bg-surface p-3 text-sm text-muted" data-testid="halla-limitation">
                {limitation}
              </p>
            ) : null}
            {reports.map((r) => (
              <PilotCard key={r.key} report={r} seeding={seeding === r.key} onSeed={() => seed(r.key)} />
            ))}
          </>
        )}
      </div>
    </AppShell>
  );
}
