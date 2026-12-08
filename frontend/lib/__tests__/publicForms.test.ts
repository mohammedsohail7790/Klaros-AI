import { afterEach, describe, expect, it, vi } from "vitest";
import { consultBody, fitCheckBody, PublicFormError, sendPublicForm } from "@/lib/publicForms";

const ANSWERS = {
  name: " Jordan Smith ",
  email: "jordan@business.com",
  role: "Owner or founder",
  decides: "I decide together with others",
  company: "Smith & Co.",
  size: "51 to 150",
  office: "More than 50",
  departments: ["Sales", "Finance and accounts"],
  industry: "Retail or e-commerce",
  location: "Austin, TX",
  accounting: "QuickBooks",
  erp: "None",
  bottlenecks: ["Quotes and invoices", "Scheduling"],
  problem: "Invoices are typed by hand.",
  hours: "Invoices 10, scheduling 5",
  data: ["In spreadsheets or Google Sheets", "On paper or in manual files"],
  privacy: "No, standard cloud is fine",
  start: "In 1 to 3 months",
  budget: "$1,500 to $5,000",
};

describe("fitCheckBody", () => {
  it("maps the page's answers to the gateway's fixed values", () => {
    const b = fitCheckBody(ANSWERS);
    expect(b).toMatchObject({
      name: "Jordan Smith",
      role: "owner",
      decider: "shared",
      size: "51-150",
      office: "51+",
      country: "United States",
      city: "Austin, TX",
      pain: "Quotes and invoices, Scheduling",
      painHours: "Invoices 10, scheduling 5",
      dataLocation: "spreadsheets,paper",
      compliance: "cloud-ok",
      start: "1-3-months",
      budget: "1500-5000",
      consent: true,
    });
  });

  it("leaves out empty optional answers and never sends an empty required pain", () => {
    const b = fitCheckBody({ ...ANSWERS, bottlenecks: [], office: "", phone: "" }) as Record<string, unknown>;
    expect(b.pain).toBe("Not specified");
    expect("office" in b).toBe(false);
    expect("phone" in b).toBe(false);
  });
});

describe("consultBody", () => {
  it("maps the book-a-call answers", () => {
    expect(consultBody({ name: "A", email: "a@b.co", company: "Co", priority: "AI Receptionist", problem: "Missed calls", phone: "" })).toEqual({
      name: "A",
      email: "a@b.co",
      business: "Co",
      priority: "AI Receptionist",
      notes: "Missed calls",
    });
  });
});

describe("sendPublicForm", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const reply = (status: number, body: unknown) => vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body }));

  it("posts JSON to the route and resolves on success", async () => {
    reply(200, { ok: true });
    await expect(sendPublicForm("fit-check", { a: 1 })).resolves.toBeUndefined();
    const [url, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(String(url)).toMatch(/\/api\/v1\/public\/fit-check$/);
    expect(JSON.parse(init.body)).toEqual({ a: 1 });
  });

  it("gives plain messages for rate limits, bad email, server and network errors", async () => {
    reply(429, { error: "x" });
    await expect(sendPublicForm("fit-check", {})).rejects.toThrow(/too many/i);
    reply(400, { error: "Validation failed", errors: [{ field: "email", message: "bad" }] });
    await expect(sendPublicForm("consult-request", {})).rejects.toThrow(/valid email/i);
    reply(503, { error: "Email delivery is not configured. Please email hello@meetklaros.com directly." });
    await expect(sendPublicForm("fit-check", {})).rejects.toThrow(/hello@meetklaros\.com/);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));
    await expect(sendPublicForm("fit-check", {})).rejects.toBeInstanceOf(PublicFormError);
  });
});
