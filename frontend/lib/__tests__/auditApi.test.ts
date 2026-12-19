import { afterEach, describe, expect, it, vi } from "vitest";
import {
  badLinkText,
  checkLink,
  getDraft,
  saveDraft,
  startPayment,
  submitAnswers,
} from "@/lib/auditApi";
import {
  AUDIT_QUESTION_IDS,
  AUDIT_SECTIONS,
  REQUIRED_IDS,
} from "@/lib/auditQuestions";

const reply = (status: number, body: unknown) =>
  vi
    .fn()
    .mockResolvedValue({ ok: status < 400, status, json: async () => body });
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the question list", () => {
  it("has the gateway's 22 questions with unique ids, and the two required ones exist", () => {
    expect(AUDIT_QUESTION_IDS).toHaveLength(22);
    expect(new Set(AUDIT_QUESTION_IDS).size).toBe(22);
    expect(AUDIT_SECTIONS.map((s) => s.title.slice(0, 1))).toEqual([
      "A",
      "B",
      "C",
      "D",
      "E",
      "F",
    ]);
    for (const id of REQUIRED_IDS) expect(AUDIT_QUESTION_IDS).toContain(id);
  });

  it("uses dollars and US rules, not dirhams or Gulf rules", () => {
    const text = JSON.stringify(AUDIT_SECTIONS);
    expect(text).toMatch(/\$3k/);
    expect(text).not.toMatch(/AED|UAE|KSA|GDPR|Halla/i);
  });
});

describe("checkLink", () => {
  it("returns the server's answer", async () => {
    vi.stubGlobal(
      "fetch",
      reply(200, { valid: true, kind: "form2", company: "Acme" }),
    );
    expect(await checkLink("tok", async () => {})).toMatchObject({
      valid: true,
      company: "Acme",
    });
  });

  it("is invalid without a token and makes no request", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await checkLink("")).toEqual({ valid: false });
    expect(f).not.toHaveBeenCalled();
  });

  it("retries while the server is asleep, then gives up", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce({ status: 502, json: async () => ({}) })
      .mockResolvedValueOnce({ status: 503, json: async () => ({}) })
      .mockResolvedValue({ status: 200, json: async () => ({ valid: true }) });
    vi.stubGlobal("fetch", f);
    expect(await checkLink("tok", async () => {})).toEqual({ valid: true });
    expect(f).toHaveBeenCalledTimes(3);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));
    await expect(checkLink("tok", async () => {})).rejects.toBeInstanceOf(
      TypeError,
    );
  });

  it("explains an expired or bad link in plain words", () => {
    expect(badLinkText({ valid: false, expired: true })).toMatch(/expired/);
    expect(badLinkText({ valid: false })).toMatch(/not valid/);
    expect(badLinkText({ valid: false })).toContain("hello@meetklaros.com");
  });
});

describe("drafts", () => {
  it("reads a saved draft", async () => {
    vi.stubGlobal(
      "fetch",
      reply(200, {
        success: true,
        data: { data: { savedAt: 5, fields: { a_company: "Acme" } } },
      }),
    );
    expect(await getDraft("tok")).toEqual({
      savedAt: 5,
      fields: { a_company: "Acme" },
    });
  });

  it("treats a missing or unavailable draft as none", async () => {
    vi.stubGlobal("fetch", reply(503, {}));
    expect(await getDraft("tok")).toBeNull();
    vi.stubGlobal("fetch", reply(200, { success: true, data: null }));
    expect(await getDraft("tok")).toBeNull();
  });

  it("says when to stop trying to save", async () => {
    const d = { savedAt: 1, fields: {} };
    vi.stubGlobal("fetch", reply(200, {}));
    expect(await saveDraft("t", d)).toBe("ok");
    for (const status of [400, 410, 413]) {
      vi.stubGlobal("fetch", reply(status, {}));
      expect(await saveDraft("t", d)).toBe("stop");
    }
    vi.stubGlobal("fetch", reply(503, {}));
    expect(await saveDraft("t", d)).toBe("retry");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));
    expect(await saveDraft("t", d)).toBe("retry");
  });
});

describe("submitAnswers and startPayment", () => {
  it("posts the token and answers", async () => {
    const f = reply(200, { ok: true });
    vi.stubGlobal("fetch", f);
    await submitAnswers("tok", { a_company: "Acme" });
    expect(String(f.mock.calls[0][0])).toMatch(
      /\/api\/v1\/public\/audit\/form2$/,
    );
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({
      token: "tok",
      answers: { a_company: "Acme" },
    });
  });

  it("shows the server's message, or a plain one for rate limits and network errors", async () => {
    vi.stubGlobal(
      "fetch",
      reply(400, { error: "Please tell us about your company." }),
    );
    await expect(submitAnswers("t", {})).rejects.toThrow(
      "Please tell us about your company.",
    );
    vi.stubGlobal("fetch", reply(429, {}));
    await expect(submitAnswers("t", {})).rejects.toThrow(/too many/i);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));
    await expect(submitAnswers("t", {})).rejects.toThrow(/couldn't reach/i);
  });

  it("returns the checkout address, and fails clearly without one", async () => {
    vi.stubGlobal(
      "fetch",
      reply(200, { url: "https://checkout.stripe.com/c/pay/x" }),
    );
    expect(await startPayment("t")).toBe("https://checkout.stripe.com/c/pay/x");
    vi.stubGlobal("fetch", reply(200, {}));
    await expect(startPayment("t")).rejects.toThrow(
      /could not start the payment/,
    );
    vi.stubGlobal(
      "fetch",
      reply(503, { error: "Online payment is not set up yet." }),
    );
    await expect(startPayment("t")).rejects.toThrow(
      "Online payment is not set up yet.",
    );
  });
});
