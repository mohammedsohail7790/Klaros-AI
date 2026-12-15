import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fns = {
  getDropshippingOverview: vi.fn(),
  listDropshippingProducts: vi.fn(),
  listDropshippingEnquiries: vi.fn(),
  listDropshippingOrders: vi.fn(),
  listDropshippingReturns: vi.fn(),
  getDropshippingReviewQueue: vi.fn(),
  seedDropshippingKnowledge: vi.fn(),
};
vi.mock("@/lib/useAuth", () => ({ useAuth: () => ({ token: "t", user: { id: "u" }, loading: false }) }));
vi.mock("@/components/AppShell", () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/lib/api", () => ({
  ApiError: class ApiError extends Error {},
  getDropshippingOverview: (...a: unknown[]) => fns.getDropshippingOverview(...a),
  listDropshippingProducts: (...a: unknown[]) => fns.listDropshippingProducts(...a),
  listDropshippingEnquiries: (...a: unknown[]) => fns.listDropshippingEnquiries(...a),
  listDropshippingOrders: (...a: unknown[]) => fns.listDropshippingOrders(...a),
  listDropshippingReturns: (...a: unknown[]) => fns.listDropshippingReturns(...a),
  getDropshippingReviewQueue: (...a: unknown[]) => fns.getDropshippingReviewQueue(...a),
  seedDropshippingKnowledge: (...a: unknown[]) => fns.seedDropshippingKnowledge(...a),
}));
import Page from "@/app/dropshipping/pilot/page";

const overview = {
  dashboard: {
    metrics: [
      { key: "ds_total_enquiries", label: "Total enquiries", value: 3, quality: "REAL" },
      { key: "ds_revenue", label: "Recorded revenue", value: null, quality: "UNAVAILABLE", note: "No paid orders recorded." },
    ],
    funnel: [{ stage: "NEW", label: "New", count: 2 }, { stage: "HUMAN_REVIEW", label: "Human review", count: 1 }],
    breakdowns: [], follow_up: {}, attention: [],
    mocked: { orders: 1, label: "MOCKED DATA", note: "Simulated demo orders. Excluded from every figure above." },
    data_quality: {},
  },
  readiness: {
    products: 1, ready_for_live_customers: false, workforce_label: "SPECIFIED — NOT DEPLOYED", halla_side_gap: "x",
    blockers: ["17 of 17 knowledge categories are not yet verified business data."],
    knowledge: { total: 2, seeded: 2, verified: 1, placeholders: 1, categories: [
      { key: "RETURNS", title: "Returns", path: "p", exists: true, provenance: "VERIFIED_BUSINESS", placeholder: false, verified: true },
      { key: "PRICING", title: "Pricing", path: "q", exists: true, provenance: null, placeholder: true, verified: false },
    ] },
  },
  workforce: { status: "SPECIFIED_NOT_DEPLOYED", label: "SPECIFIED — NOT DEPLOYED", halla_side_gap: "Klaros does not control what Halla's voice agents say.", agents: [{ key: "a", name: "Sales / Product Assistant", purpose: "Answers product questions.", never: ["invent a price"], deployment_status: "SPECIFIED_NOT_DEPLOYED" }] },
};

function arm() {
  fns.getDropshippingOverview.mockResolvedValue(overview);
  fns.listDropshippingProducts.mockResolvedValue({ products: [{ id: "1", sku: "BP-1", name: "Backpack", category: null, status: "ACTIVE", currency: null, selling_price: null, margin_pct: null, availability_status: "UNKNOWN", stock_quantity: null, delivery_window: null, return_eligible: null, data_gaps: ["selling_price", "stock"] }], total: 1 });
  fns.listDropshippingEnquiries.mockResolvedValue({ enquiries: [], total: 0 });
  fns.listDropshippingOrders.mockResolvedValue({ orders: [
    { id: "o1", order_number: "DS-REAL0001", status: "CONFIRMED", payment_status: "PAID", fulfillment_status: "PROCESSING", total: "85.00", currency: "USD", data_origin: "REAL", fulfillment_adapter: "MANUAL", ship_to_country: "CA" },
    { id: "o2", order_number: "DS-MOCK0001", status: "PENDING", payment_status: "UNPAID", fulfillment_status: "PENDING", total: "10.00", currency: "USD", data_origin: "MOCKED", fulfillment_adapter: "MOCK", ship_to_country: "CA" },
  ], total: 2 });
  fns.listDropshippingReturns.mockResolvedValue({ returns: [], total: 0 });
  fns.getDropshippingReviewQueue.mockResolvedValue({ enquiries: [{ lead_id: "l1", name: "Casey", safety_category: "CHARGEBACK", stage: "HUMAN_REVIEW" }], returns: [], failed_orders: [] });
}
beforeEach(() => { Object.values(fns).forEach((f) => f.mockReset()); });

describe("Dropshipping pilot page", () => {
  it("shows the demo banner only when the tenant holds demo data", async () => {
    arm(); render(<Page />);
    await screen.findByTestId("workforce-status");
    expect(screen.queryByTestId("demo-banner")).toBeNull();
  });

  it("shows a demo banner when the overview says the pilot is a demo", async () => {
    arm(); fns.getDropshippingOverview.mockResolvedValue({ ...overview, demo_mode: "DEMO / SYNTHETIC — not a real business, record or claim." });
    render(<Page />);
    expect(await screen.findByTestId("demo-banner")).toHaveTextContent("DEMO / SYNTHETIC");
  });

  it("labels every figure REAL or UNAVAILABLE and never shows an unavailable figure as zero", async () => {
    arm(); render(<Page />);
    expect(await screen.findByTestId("metric-ds_total_enquiries")).toHaveTextContent("REAL");
    const revenue = screen.getByTestId("metric-ds_revenue");
    expect(revenue).toHaveTextContent("Unavailable");
    expect(revenue).toHaveTextContent("UNAVAILABLE");
    expect(revenue).toHaveTextContent("No paid orders recorded.");
    expect(revenue).not.toHaveTextContent(/\b0\b/);
  });

  it("keeps mocked orders visibly labelled and apart from real ones", async () => {
    arm(); render(<Page />);
    expect(await screen.findByTestId("origin-DS-MOCK0001")).toHaveTextContent("MOCKED DATA");
    expect(screen.getByTestId("origin-DS-REAL0001")).toHaveTextContent("REAL");
    expect(screen.getByTestId("mocked-note")).toHaveTextContent("MOCKED DATA: 1 simulated order(s)");
  });

  it("shows unknown product facts as unknown, the funnel, and the human-review queue", async () => {
    arm(); render(<Page />);
    expect(await screen.findByText("Unknown")).toBeInTheDocument();
    expect(screen.getByText("selling_price, stock")).toBeInTheDocument();
    expect(screen.getByTestId("funnel")).toHaveTextContent("Human review");
    expect(screen.getByTestId("review-summary")).toHaveTextContent("1 enquiries awaiting human review");
    expect(screen.getByText(/Casey — CHARGEBACK/)).toBeInTheDocument();
  });

  it("never calls the workforce live and labels placeholders as needing verified data", async () => {
    arm(); render(<Page />);
    expect(await screen.findByTestId("workforce-status")).toHaveTextContent("SPECIFIED — NOT DEPLOYED");
    expect(screen.getByTestId("halla-gap")).toHaveTextContent("does not control what Halla's voice agents say");
    expect(screen.getByTestId("knowledge-PRICING")).toHaveTextContent("Placeholder — needs verified data");
    expect(screen.getByTestId("knowledge-RETURNS")).toHaveTextContent("Verified business data");
  });

  it("creates the missing templates and reloads", async () => {
    arm(); fns.seedDropshippingKnowledge.mockResolvedValue({ created: ["x"], existing: [] });
    render(<Page />);
    fireEvent.click(await screen.findByRole("button", { name: "Create missing templates" }));
    await waitFor(() => expect(fns.seedDropshippingKnowledge).toHaveBeenCalledWith("t"));
    await waitFor(() => expect(fns.getDropshippingOverview).toHaveBeenCalledTimes(2));
  });

  it("shows an error with a retry when the pilot cannot be loaded", async () => {
    arm(); fns.getDropshippingOverview.mockRejectedValue(new Error("down"));
    render(<Page />);
    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
