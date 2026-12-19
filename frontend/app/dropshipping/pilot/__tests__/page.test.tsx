import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fns = {
  listDropshippingSuppliers: vi.fn(),
  listDropshippingProducts: vi.fn(),
  previewDropshippingDigest: vi.fn(),
};
vi.mock("@/lib/useAuth", () => ({ useAuth: () => ({ token: "t", user: { id: "u" }, loading: false }) }));
vi.mock("@/components/AppShell", () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/lib/api", () => ({
  ApiError: class ApiError extends Error {},
  listDropshippingSuppliers: (...a: unknown[]) => fns.listDropshippingSuppliers(...a),
  listDropshippingProducts: (...a: unknown[]) => fns.listDropshippingProducts(...a),
  previewDropshippingDigest: (...a: unknown[]) => fns.previewDropshippingDigest(...a),
}));
import Page from "@/app/dropshipping/pilot/page";

function arm() {
  fns.listDropshippingSuppliers.mockResolvedValue({
    suppliers: [
      {
        id: "s1",
        name: "Acme Supply",
        integration_type: "MANUAL",
        contact_email: null,
        contact_phone: null,
        notes: null,
        status: "ACTIVE",
        sync: { feed_url: null, markup_percent: null, stock_buffer: null, max_price_change_percent: null, sync_enabled: false, last_sync_at: null, last_sync_summary: null },
      },
    ],
  });
  fns.listDropshippingProducts.mockResolvedValue({
    products: [
      {
        id: "p1",
        slug: "backpack",
        name: "Backpack",
        description: null,
        category: null,
        image_url: null,
        is_non_perishable: true,
        status: "ACTIVE",
        skus: [{ id: "sk1", sku_code: "BP-1", supplier_id: "s1", supplier: "Acme Supply", supplier_sku: "BP-1", price: "29.00", supplier_cost: "15.00", margin: "14.00", currency: "USD", weight_grams: null, availability: "IN_STOCK", status: "ACTIVE" }],
        publish_problems: [],
      },
    ],
  });
  fns.previewDropshippingDigest.mockResolvedValue({
    subject: "Your dropshipping digest",
    body: "Nothing new today.",
    quiet_day: true,
    recipients: 1,
    already_sent_today: false,
  });
}
beforeEach(() => { Object.values(fns).forEach((f) => f.mockReset()); });

describe("Dropshipping pilot page", () => {
  it("lists suppliers and products once loaded", async () => {
    arm();
    render(<Page />);
    expect(await screen.findByText("Acme Supply")).toBeInTheDocument();
    expect(screen.getByText("Backpack")).toBeInTheDocument();
    expect(screen.getByText(/BP-1/)).toBeInTheDocument();
  });

  it("shows the owner digest preview", async () => {
    arm();
    render(<Page />);
    expect(await screen.findByText("Your dropshipping digest")).toBeInTheDocument();
    expect(screen.getByText(/Quiet day/)).toBeInTheDocument();
  });

  it("shows an error with a retry when the pilot cannot be loaded", async () => {
    arm();
    fns.listDropshippingSuppliers.mockRejectedValue(new Error("down"));
    render(<Page />);
    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
