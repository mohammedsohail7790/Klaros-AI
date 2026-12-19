"use client";

import { useCallback, useEffect, useState } from "react";
import { ShoppingBag } from "lucide-react";
import AppShell from "@/components/AppShell";
import { useAuth } from "@/lib/useAuth";
import {
  ApiError,
  DropshippingProduct,
  DropshippingSupplier,
  listDropshippingProducts,
  listDropshippingSuppliers,
  previewDropshippingDigest,
} from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";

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
  const [suppliers, setSuppliers] = useState<DropshippingSupplier[]>([]);
  const [products, setProducts] = useState<DropshippingProduct[]>([]);
  const [digestPreview, setDigestPreview] = useState<Awaited<ReturnType<typeof previewDropshippingDigest>> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [s, p, d] = await Promise.all([listDropshippingSuppliers(token), listDropshippingProducts(token), previewDropshippingDigest(token)]);
      setSuppliers(s.suppliers);
      setProducts(p.products);
      setDigestPreview(d);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to load the Dropshipping store.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AppShell user={user}>
      <div className="space-y-8 px-8 py-8">
        <PageHeader
          title="Dropshipping store"
          description="Suppliers and the product catalogue recorded in Klaros. Order, enquiry and return tracking for this vertical is not built yet — this page covers only what is real today."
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
        ) : (
          <>
            <section aria-labelledby="suppliers">
              <h2 id="suppliers" className="mb-2 text-lg font-semibold">
                Suppliers
              </h2>
              <Table head={["Name", "Type", "Status", "Sync"]} empty={suppliers.length === 0}>
                {suppliers.map((s) => (
                  <tr key={s.id} className="border-t border-border">
                    <td className="px-4 py-2">{s.name}</td>
                    <td className="px-4 py-2">{s.integration_type}</td>
                    <td className="px-4 py-2">{s.status}</td>
                    <td className="px-4 py-2 text-muted">{s.sync.sync_enabled ? s.sync.last_sync_summary ?? "Enabled, not yet run" : "Not enabled"}</td>
                  </tr>
                ))}
              </Table>
            </section>

            <section aria-labelledby="products">
              <h2 id="products" className="mb-2 text-lg font-semibold">
                Products
              </h2>
              <Table head={["Name", "Status", "SKUs", "Publish problems"]} empty={products.length === 0}>
                {products.map((p) => (
                  <tr key={p.id} className="border-t border-border align-top">
                    <td className="px-4 py-2">{p.name}</td>
                    <td className="px-4 py-2">{p.status}</td>
                    <td className="px-4 py-2 text-muted">
                      {p.skus.length === 0
                        ? "None"
                        : p.skus.map((sku) => `${sku.sku_code} (${sku.price} ${sku.currency})`).join(", ")}
                    </td>
                    <td className="px-4 py-2 text-muted">{p.publish_problems.length ? p.publish_problems.join("; ") : "—"}</td>
                  </tr>
                ))}
              </Table>
            </section>

            <section aria-labelledby="digest">
              <h2 id="digest" className="mb-2 text-lg font-semibold">
                Owner digest (preview — nothing is sent)
              </h2>
              {digestPreview ? (
                <div className="rounded-md border border-border p-4 text-sm">
                  <p className="font-medium">{digestPreview.subject}</p>
                  <p className="mt-2 whitespace-pre-wrap text-muted">{digestPreview.body}</p>
                  <p className="mt-3 text-xs text-muted">
                    {digestPreview.recipients} recipient(s) · {digestPreview.quiet_day ? "Quiet day — would not send" : "Would send today"}
                    {digestPreview.already_sent_today ? " · already sent today" : ""}
                  </p>
                </div>
              ) : null}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
