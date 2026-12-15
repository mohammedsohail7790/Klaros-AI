import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getPilotReadiness = vi.fn();
const getPilotBlueprint = vi.fn();
const seedPilotKnowledge = vi.fn();
vi.mock("@/lib/useAuth", () => ({ useAuth: () => ({ token: "t", user: { id: "u" }, loading: false }) }));
vi.mock("@/components/AppShell", () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/lib/api", () => ({
  ApiError: class ApiError extends Error {},
  getPilotReadiness: (...a: unknown[]) => getPilotReadiness(...a),
  getPilotBlueprint: (...a: unknown[]) => getPilotBlueprint(...a),
  seedPilotKnowledge: (...a: unknown[]) => seedPilotKnowledge(...a),
}));
import Page from "@/app/medical-tourism/pilot/page";

const readiness = {
  providers: 1, procedures: 2, patient_leads: 3, workforce_status: "SPECIFIED_NOT_DEPLOYED", ready_for_live_patients: false,
  blockers: ["13 of 14 knowledge categories are not yet verified business data.", "The AI workforce is specified but not deployed (a Halla-side action)."],
  halla_side_gap: "Klaros enforces its safety rules on the text it receives and stores. It does not control what Halla's voice agents say.",
  knowledge: {
    total: 2, seeded: 2, verified: 1, placeholders: 1,
    categories: [
      { key: "SERVICES", title: "Services", path: "p/s", exists: true, provenance: "VERIFIED_BUSINESS", placeholder: false, verified: true },
      { key: "PRICING_POLICY", title: "Pricing policy", path: "p/p", exists: true, provenance: null, placeholder: true, verified: false },
    ],
  },
};
const blueprint = {
  version: "v1",
  ai_workforce: { deployment_status: "SPECIFIED_NOT_DEPLOYED", halla_side_gap: "x", agents: [{ key: "a", name: "AI Receptionist / Intake", purpose: "Handles the first enquiry.", responsibilities: [], never: ["diagnose"], hands_over_when: [], knowledge_categories: [], deployment_status: "SPECIFIED_NOT_DEPLOYED" }] },
  human_escalation: { triggers: ["Any emergency or urgent medical situation"] },
  customer_journey: [], qualification_criteria: { qualified_threshold: 60, required_for_qualified: [] }, kpis: [],
};

beforeEach(() => { getPilotReadiness.mockReset(); getPilotBlueprint.mockReset(); seedPilotKnowledge.mockReset(); });

describe("Medical Tourism pilot setup", () => {
  it("shows a demo banner when the pilot holds demo data", async () => {
    getPilotReadiness.mockResolvedValue({ ...readiness, demo_mode: "DEMO / SYNTHETIC — not a real business, record or claim." }); getPilotBlueprint.mockResolvedValue(blueprint);
    render(<Page />);
    expect(await screen.findByTestId("demo-banner")).toHaveTextContent("DEMO / SYNTHETIC");
  });

  it("never calls the workforce live, and names the Halla-side gap", async () => {
    getPilotReadiness.mockResolvedValue(readiness); getPilotBlueprint.mockResolvedValue(blueprint);
    render(<Page />);
    expect(await screen.findByTestId("workforce-status")).toHaveTextContent("Specified — not deployed");
    expect(screen.getByTestId("halla-gap")).toHaveTextContent("does not control what Halla's voice agents say");
    expect(document.body.textContent).not.toMatch(/\blive\b.*agents are live/i);
    expect(screen.getByText("AI Receptionist / Intake")).toBeInTheDocument();
  });

  it("labels a placeholder as needing verified data, never as fact", async () => {
    getPilotReadiness.mockResolvedValue(readiness); getPilotBlueprint.mockResolvedValue(blueprint);
    render(<Page />);
    expect(await screen.findByTestId("knowledge-PRICING_POLICY")).toHaveTextContent("Placeholder — needs verified data");
    expect(screen.getByTestId("knowledge-SERVICES")).toHaveTextContent("Verified business data");
    expect(screen.getByTestId("blockers")).toHaveTextContent("not yet verified business data");
  });

  it("creates the missing templates and reloads", async () => {
    getPilotReadiness.mockResolvedValue(readiness); getPilotBlueprint.mockResolvedValue(blueprint);
    seedPilotKnowledge.mockResolvedValue({ created: ["x"], existing: [] });
    render(<Page />);
    fireEvent.click(await screen.findByRole("button", { name: "Create missing templates" }));
    await waitFor(() => expect(seedPilotKnowledge).toHaveBeenCalledWith("t"));
    await waitFor(() => expect(getPilotReadiness).toHaveBeenCalledTimes(2));
  });

  it("shows an error with a retry when the setup cannot be loaded", async () => {
    getPilotReadiness.mockRejectedValue(new Error("down")); getPilotBlueprint.mockResolvedValue(blueprint);
    render(<Page />);
    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
