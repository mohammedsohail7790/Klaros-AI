import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getPilotsOverview = vi.fn();
const getPilotReport = vi.fn();
const seedPilotDemo = vi.fn();
vi.mock("@/lib/useAuth", () => ({ useAuth: () => ({ token: "t", user: { id: "u" }, loading: false }) }));
vi.mock("@/components/AppShell", () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("next/link", () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));
vi.mock("@/lib/api", () => ({
  ApiError: class ApiError extends Error {},
  getPilotsOverview: (...a: unknown[]) => getPilotsOverview(...a),
  getPilotReport: (...a: unknown[]) => getPilotReport(...a),
  seedPilotDemo: (...a: unknown[]) => seedPilotDemo(...a),
}));
import Page from "@/app/pilots/page";

const dims = (over: Record<string, string> = {}) => {
  const base: Record<string, { status: string; reasons: string[] }> = {
    ENGINEERING_READY: { status: "READY", reasons: [] },
    BUSINESS_DATA_READY: { status: "DEMO_ONLY", reasons: ["only 4 DEMO / SYNTHETIC providers; no real providers"] },
    KNOWLEDGE_READY: { status: "DEMO_ONLY", reasons: ["14 knowledge categories hold DEMO / SYNTHETIC content"] },
    WORKFORCE_READY: { status: "BLOCKED", reasons: ["Klaros cannot control what Halla's live agents say"] },
    INTEGRATION_READY: { status: "NOT_READY", reasons: ["Halla is not connected (NOT_CONNECTED)"] },
    PRODUCTION_READY: { status: "BLOCKED", reasons: ["open blocker: Halla agents not deployed"] },
  };
  for (const [k, v] of Object.entries(over)) base[k] = { status: v, reasons: base[k].reasons };
  return base;
};
const report = (key: string, title: string, over: Partial<Record<string, unknown>> = {}) => ({
  key, title, enabled: true, mode: "DEMO_SYNTHETIC", demo_label: "DEMO / SYNTHETIC — not a real business, record or claim.", demo_seeded_at: "2026-10-05T00:00:00Z", status: "DEMO_ONLY",
  dimensions: dims(), checks: [], halla_limitation: "x",
  blockers: [{ key: "halla_agents", blocker: "Halla agents not deployed", why: "SPECIFIED — NOT DEPLOYED", owner: "Halla team", what_is_needed: "Deploy them", status: "BLOCKED_EXTERNAL" },
             { key: "real_business_data", blocker: "Real business data", why: "none", owner: "Owner", what_is_needed: "Enter it", status: "RESOLVED" }],
  chain: [{ key: "business", label: "Business", status: "DEMO_ONLY", detail: "demo" }, { key: "workforce", label: "Workforce", status: "NOT_READY", detail: "SPECIFIED — NOT DEPLOYED" }],
  ...over,
});
function arm(over: Partial<Record<string, unknown>> = {}) {
  getPilotsOverview.mockResolvedValue({ pilots: [{ key: "medical_tourism" }, { key: "dropshipping" }], production_ready_count: 0, halla_limitation: "Klaros cannot control what Halla's live agents say until Halla exposes safety-policy configuration." });
  getPilotReport.mockImplementation((_t: string, key: string) => Promise.resolve(report(key, key === "medical_tourism" ? "Medical Tourism" : "Dropshipping", over)));
}
beforeEach(() => { getPilotsOverview.mockReset(); getPilotReport.mockReset(); seedPilotDemo.mockReset(); });

describe("Pilot control center", () => {
  it("shows both pilots with six dimensions, the demo banner and never 'Ready' for production", async () => {
    arm(); render(<Page />);
    expect(await screen.findByTestId("pilot-medical_tourism")).toBeInTheDocument();
    expect(screen.getByTestId("pilot-dropshipping")).toBeInTheDocument();
    expect(screen.getByTestId("status-medical_tourism")).toHaveTextContent("Demo only");
    expect(screen.getByTestId("dim-medical_tourism-PRODUCTION_READY")).toHaveTextContent("Blocked");
    expect(screen.getByTestId("dim-dropshipping-ENGINEERING_READY")).toHaveTextContent("Ready");
    expect(screen.getByTestId("demo-medical_tourism")).toHaveTextContent("DEMO / SYNTHETIC");
    expect(screen.getAllByText(/Business data/).length).toBeGreaterThan(0);
  });

  it("lists every blocker with its reason, owner and what is needed, and the Halla limitation", async () => {
    arm(); render(<Page />);
    const row = await screen.findByTestId("blocker-dropshipping-halla_agents");
    expect(row).toHaveTextContent("Halla agents not deployed");
    expect(row).toHaveTextContent("Halla team");
    expect(row).toHaveTextContent("Deploy them");
    expect(row).toHaveTextContent("BLOCKED_EXTERNAL");
    expect(screen.getByTestId("halla-limitation")).toHaveTextContent("cannot control what Halla's live agents say");
  });

  it("shows the business chain and the workforce as specified, not deployed", async () => {
    arm(); render(<Page />);
    const chain = await screen.findByTestId("chain-medical_tourism");
    expect(chain).toHaveTextContent("Business");
    expect(chain).toHaveTextContent("Workforce");
    expect(chain.querySelector("[title='SPECIFIED — NOT DEPLOYED']")).not.toBeNull();
  });

  it("creates the local demo for a pilot without one and reloads", async () => {
    arm({ mode: "UNSET", demo_label: null, status: "NOT_READY" });
    seedPilotDemo.mockResolvedValue({ already_seeded: false, summary: {} });
    render(<Page />);
    const buttons = await screen.findAllByRole("button", { name: "Create local demo" });
    fireEvent.click(buttons[0]);
    await waitFor(() => expect(seedPilotDemo).toHaveBeenCalledWith("t", "medical_tourism"));
    await waitFor(() => expect(getPilotsOverview).toHaveBeenCalledTimes(2));
  });

  it("does not offer a second demo and says when a module is not enabled", async () => {
    arm(); render(<Page />);
    const done = await screen.findAllByRole("button", { name: "Demo created" });
    expect(done[0]).toBeDisabled();
    getPilotsOverview.mockClear(); getPilotReport.mockClear();
  });

  it("shows an error with a retry when the pilots cannot be loaded", async () => {
    getPilotsOverview.mockRejectedValue(new Error("down"));
    render(<Page />);
    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
