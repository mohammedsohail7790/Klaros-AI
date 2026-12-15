"use client";

import { useCallback, useEffect, useState } from "react";
import { ShoppingBag } from "lucide-react";
import AppShell from "@/components/AppShell";
import { useAuth } from "@/lib/useAuth";
import {
  ApiError,
  DropshippingEnquiry,
  DropshippingMetric,
  DropshippingOrder,
  DropshippingOverview,
  DropshippingProduct,
  DropshippingReturn,
  DropshippingReviewQueue,
  getDropshippingOverview,
  getDropshippingReviewQueue,
  listDropshippingEnquiries,
  listDropshippingOrders,
  listDropshippingProducts,
  listDropshippingReturns,
  seedDropshippingKnowledge,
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

/** Every figure carries its data-quality label; an unavailable figure shows its reason, never a zero. */
function MetricCard({ m }: { m: DropshippingMetric }) {
  return (
    <div className="rounded-md border border-border p-3" data-testid={`metric-${m.key}`}>
      <div className="text-xs text-muted">{m.label}</div>
      <div className="text-xl font-semibold">{m.quality === "UNAVAILABLE" || m.value === null ? "Unavailable" : String(m.value)}</div>
      <div className="mt-1 text-[11px] uppercase tracking-wide text-muted">{m.quality}</div>
      {m.note ? <div className="mt-1 text-xs text-muted">{m.note}</div> : null}
    </div>
  );
}

function Table({ head, children, empty }: { head: string[]; children: React.ReactNode; empty: boolean }) {
  return (
    <div className="klaros-table-wrap">
      <table className="klaros-table">
        <thead className="bg-surface text-muted">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-4 py-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {children}
          {empty ? (
            <tr>
              <td className="px-4 py-3 text-muted" colSpan={head.length}>
                Nothing recorded yet.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

export default function DropshippingPilotPage() {
  const { token, user, loading: authLoading } = useAuth();
  const [overview, setOverview] = useState<DropshippingOverview | null>(null);
  const [products, setProducts] = useState<DropshippingProduct[]>([]);
  const [enquiries, setEnquiries] = useState<DropshippingEnquiry[]>([]);
  const [orders, setOrders] = useState<DropshippingOrder[]>([]);
  const [returns, setReturns] = useState<DropshippingReturn[]>([]);
  const [queue, setQueue] = useState<DropshippingReviewQueue | null>(null);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [o, p, e, ord, r, q] = await Promise.all([
        getDropshippingOverview(token),
        listDropshippingProducts(token),
        listDropshippingEnquiries(token),
        listDropshippingOrders(token),
        listDropshippingReturns(token),
        getDropshippingReviewQueue(token),
      ]);
      setOverview(o);
      setProducts(p.products);
      setEnquiries(e.enquiries);
      setOrders(ord.orders);
      setReturns(r.returns);
      setQueue(q);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to load the Dropshipping pilot.");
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
      await seedDropshippingKnowledge(token);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create the knowledge templates.");
    } finally {
      setSeeding(false);
    }
  }

  const fulfillment = orders.filter((o) => ["CONFIRMED", "PROCESSING", "SHIPPED", "FAILED"].includes(o.fulfillment_status));

  return (
    <AppShell user={user}>
      <div className="space-y-8 px-8 py-8">
        <PageHeader
          title="Dropshipping pilot"
          description="Catalogue, enquiries, orders, fulfillment and returns recorded in Klaros. Payment, shipping and refund data is entered by staff; no payment provider, supplier or carrier is connected."
          icon={ShoppingBag}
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
        ) : overview ? (
          <>
            {overview.demo_mode ? (
              <p className="rounded-md border border-warning/30 bg-warning/[0.06] p-3 text-sm" data-testid="demo-banner">
                {overview.demo_mode} Every record here is demo data.
              </p>
            ) : null}
            <section aria-labelledby="kpis">
              <h2 id="kpis" className="mb-2 text-lg font-semibold">
                Key figures
              </h2>
              <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-4">
                {overview.dashboard.metrics.map((m) => (
                  <MetricCard key={m.key} m={m} />
                ))}
              </div>
              <p className="mt-3 text-sm text-muted" data-testid="mocked-note">
                {overview.dashboard.mocked.label}: {overview.dashboard.mocked.orders} simulated order(s). {overview.dashboard.mocked.note}
              </p>
            </section>

            <section aria-labelledby="funnel">
              <h2 id="funnel" className="mb-2 text-lg font-semibold">
                Stage funnel
              </h2>
              <ul className="grid gap-2 md:grid-cols-3" data-testid="funnel">
                {overview.dashboard.funnel.map((f) => (
                  <li key={f.stage} className="flex justify-between rounded-md border border-border px-3 py-2 text-sm">
                    <span>{f.label}</span>
                    <span className="font-medium">{f.count}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="review">
              <h2 id="review" className="mb-2 text-lg font-semibold">
                Needs a person
              </h2>
              <p className="text-sm text-muted" data-testid="review-summary">
                {queue?.enquiries.length ?? 0} enquiries awaiting human review · {queue?.returns.length ?? 0} returns awaiting a decision · {queue?.failed_orders.length ?? 0} failed fulfillments
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {(queue?.enquiries ?? []).map((e) => (
                  <li key={e.lead_id}>
                    {e.name ?? "Customer"} — {e.safety_category ?? "review required"}
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="products">
              <h2 id="products" className="mb-2 text-lg font-semibold">
                Products
              </h2>
              <Table head={["SKU", "Name", "Status", "Price", "Availability", "Gaps"]} empty={products.length === 0}>
                {products.map((p) => (
                  <tr key={p.id} className="border-t border-border">
                    <td className="px-4 py-2">{p.sku}</td>
                    <td className="px-4 py-2">{p.name}</td>
                    <td className="px-4 py-2">{p.status}</td>
                    <td className="px-4 py-2">{p.selling_price ? `${p.selling_price} ${p.currency ?? ""}` : "Unknown"}</td>
                    <td className="px-4 py-2">{p.availability_status}</td>
                    <td className="px-4 py-2 text-muted">{p.data_gaps.length ? p.data_gaps.join(", ") : "—"}</td>
                  </tr>
                ))}
              </Table>
            </section>

            <section aria-labelledby="enquiries">
              <h2 id="enquiries" className="mb-2 text-lg font-semibold">
                Enquiries
              </h2>
              <Table head={["Customer", "Product", "Qty", "Destination", "Stage"]} empty={enquiries.length === 0}>
                {enquiries.map((e) => (
                  <tr key={e.id} className="border-t border-border">
                    <td className="px-4 py-2">{e.name ?? "—"}</td>
                    <td className="px-4 py-2">{e.product_name ?? "—"}</td>
                    <td className="px-4 py-2">{e.quantity ?? "—"}</td>
                    <td className="px-4 py-2">{e.shipping_country ?? "—"}</td>
                    <td className="px-4 py-2">{e.pilot?.stage_label ?? e.pilot?.stage ?? "—"}</td>
                  </tr>
                ))}
              </Table>
            </section>

            <section aria-labelledby="orders">
              <h2 id="orders" className="mb-2 text-lg font-semibold">
                Orders
              </h2>
              <Table head={["Order", "Status", "Payment (recorded)", "Fulfillment", "Total", "Data"]} empty={orders.length === 0}>
                {orders.map((o) => (
                  <tr key={o.id} className="border-t border-border">
                    <td className="px-4 py-2">{o.order_number}</td>
                    <td className="px-4 py-2">{o.status}</td>
                    <td className="px-4 py-2">{o.payment_status}</td>
                    <td className="px-4 py-2">{o.fulfillment_status}</td>
                    <td className="px-4 py-2">{o.total ? `${o.total} ${o.currency ?? ""}` : "—"}</td>
                    <td className="px-4 py-2" data-testid={`origin-${o.order_number}`}>
                      {o.data_origin === "MOCKED" ? "MOCKED DATA" : "REAL"}
                    </td>
                  </tr>
                ))}
              </Table>
            </section>

            <section aria-labelledby="fulfillment">
              <h2 id="fulfillment" className="mb-2 text-lg font-semibold">
                Fulfillment queue
              </h2>
              <Table head={["Order", "Fulfillment", "Adapter"]} empty={fulfillment.length === 0}>
                {fulfillment.map((o) => (
                  <tr key={o.id} className="border-t border-border">
                    <td className="px-4 py-2">{o.order_number}</td>
                    <td className="px-4 py-2">{o.fulfillment_status}</td>
                    <td className="px-4 py-2">{o.fulfillment_adapter}</td>
                  </tr>
                ))}
              </Table>
            </section>

            <section aria-labelledby="returns">
              <h2 id="returns" className="mb-2 text-lg font-semibold">
                Returns and refunds (records only — no refund is issued by Klaros)
              </h2>
              <Table head={["Reason", "Status", "Eligibility", "Refund (recorded)"]} empty={returns.length === 0}>
                {returns.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="px-4 py-2">{r.reason_code}</td>
                    <td className="px-4 py-2">{r.status}</td>
                    <td className="px-4 py-2">{r.eligibility}</td>
                    <td className="px-4 py-2">{r.refund_status}</td>
                  </tr>
                ))}
              </Table>
            </section>

            <section aria-labelledby="knowledge">
              <div className="mb-2 flex items-center justify-between">
                <h2 id="knowledge" className="text-lg font-semibold">
                  Knowledge ({overview.readiness.knowledge.verified} of {overview.readiness.knowledge.total} verified)
                </h2>
                <button onClick={seed} disabled={seeding} className="klaros-btn-primary">
                  {seeding ? "Creating..." : "Create missing templates"}
                </button>
              </div>
              <Table head={["Category", "State"]} empty={false}>
                {overview.readiness.knowledge.categories.map((c) => (
                  <tr key={c.key} className="border-t border-border">
                    <td className="px-4 py-2">{c.title}</td>
                    <td className="px-4 py-2 text-muted" data-testid={`knowledge-${c.key}`}>
                      {knowledgeLabel(c)}
                    </td>
                  </tr>
                ))}
              </Table>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm" data-testid="blockers">
                {overview.readiness.blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="workforce">
              <h2 id="workforce" className="mb-2 text-lg font-semibold">
                AI workforce (specification)
              </h2>
              <p className="mb-3 text-sm text-muted" data-testid="workforce-status">
                Status: {overview.workforce.label}
              </p>
              <p className="mb-3 rounded-md border border-border bg-surface p-3 text-sm text-muted" data-testid="halla-gap">
                {overview.workforce.halla_side_gap}
              </p>
              <div className="grid gap-4 md:grid-cols-3">
                {overview.workforce.agents.map((a) => (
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
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
