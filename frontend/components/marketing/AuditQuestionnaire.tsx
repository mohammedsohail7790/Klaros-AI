"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Input";
import { AUDIT_SECTIONS, REQUIRED_IDS } from "@/lib/auditQuestions";
import {
  SUPPORT_EMAIL,
  badLinkText,
  checkLink,
  getDraft,
  saveDraft,
  submitAnswers,
  type LinkInfo,
} from "@/lib/auditApi";
import { PublicFormError } from "@/lib/publicForms";

type Answers = Record<string, string>;
type SavedWhere = "" | "device" | "server";

const storageKey = (token: string) => `klaros-audit-${token.slice(-24)}`;

function readLocal(key: string): { savedAt: number; fields: Answers } | null {
  try {
    const s = JSON.parse(localStorage.getItem(key) || "null");
    if (s && typeof s === "object" && s.fields && typeof s.fields === "object")
      return { savedAt: Number(s.savedAt) || 0, fields: s.fields };
  } catch {
    /* no saved answers */
  }
  return null;
}

/** The audit questionnaire. Answers are kept in this browser as you type, and a copy goes to our server (after a pause) so you can carry on from another device. */
export default function AuditQuestionnaire({ token }: { token: string }) {
  const [link, setLink] = useState<LinkInfo | null | "error">(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [saved, setSaved] = useState<SavedWhere>("");
  const [missing, setMissing] = useState<string[]>([]);
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(
    null,
  );
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const key = storageKey(token);
  const savedAt = useRef(0);
  const serverReady = useRef(false);
  const syncOn = useRef(!!token);
  const dirty = useRef(false);
  const submitted = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<Answers>({});
  latest.current = answers;

  const writeLocal = useCallback(() => {
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ savedAt: savedAt.current, fields: latest.current }),
      );
      return true;
    } catch {
      return false;
    }
  }, [key]);

  const push = useCallback(
    async (leaving: boolean) => {
      if (!syncOn.current || submitted.current || !serverReady.current) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      dirty.current = false;
      const result = await saveDraft(
        token,
        { savedAt: savedAt.current, fields: latest.current },
        leaving,
      );
      if (result === "ok") setSaved("server");
      else {
        if (result === "stop") syncOn.current = false;
        dirty.current = true;
        setSaved("device");
      }
    },
    [token],
  );

  // On open: check the link, then use whichever copy of the answers is newer (this browser's or ours).
  useEffect(() => {
    let cancelled = false;
    const local = readLocal(key);
    if (local) {
      savedAt.current = local.savedAt;
      setAnswers(local.fields);
    }
    checkLink(token)
      .then((info) => !cancelled && setLink(info))
      .catch(() => !cancelled && setLink("error"));
    if (token) {
      getDraft(token)
        .then((remote) => {
          if (cancelled) return;
          if (remote && remote.savedAt > savedAt.current) {
            savedAt.current = remote.savedAt;
            setAnswers(remote.fields);
            try {
              localStorage.setItem(key, JSON.stringify(remote));
            } catch {
              /* ignore */
            }
            setSaved("server");
          } else if (Object.keys(latest.current).length) dirty.current = true;
        })
        .finally(() => {
          serverReady.current = true;
          if (dirty.current) void push(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [token, key, push]);

  // Send what is pending when the page is hidden or closed.
  useEffect(() => {
    const leave = () => {
      if (dirty.current && !submitted.current) void push(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") leave();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", leave);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [push]);

  function change(id: string, value: string) {
    if (submitted.current) return;
    const next = { ...latest.current, [id]: value };
    if (!value) delete next[id];
    latest.current = next;
    setAnswers(next);
    setMissing((m) => m.filter((x) => x !== id));
    savedAt.current = Date.now();
    if (writeLocal()) setSaved("device");
    dirty.current = true;
    if (syncOn.current) {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void push(false), 2000);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed: Answers = {};
    for (const [k, v] of Object.entries(answers))
      if (v.trim()) trimmed[k] = v.trim();
    const lacking = REQUIRED_IDS.filter((id) => !trimmed[id]);
    if (lacking.length) {
      setMissing([...lacking]);
      setStatus({
        text: "Please tell us about your company, and describe how the process is handled today.",
        ok: false,
      });
      document
        .querySelector(`[data-q="${lacking[0]}"]`)
        ?.scrollIntoView({ block: "center" });
      return;
    }
    setMissing([]);
    setStatus(null);
    setSending(true);
    try {
      await submitAnswers(token, trimmed);
      submitted.current = true;
      if (timer.current) clearTimeout(timer.current);
      try {
        localStorage.removeItem(key);
      } catch {
        /* ignore */
      }
      setSaved("");
      setDone(true);
    } catch (err) {
      setStatus({
        text:
          err instanceof PublicFormError
            ? err.message
            : `Something went wrong. Please email ${SUPPORT_EMAIL} directly.`,
        ok: false,
      });
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div role="status" className="klaros-card p-6 text-sm text-muted">
        <p className="text-foreground">Thank you. We have your answers.</p>
        <p className="mt-1">
          We will prepare your audit and email you when it is ready.
        </p>
      </div>
    );
  }

  if (link === null)
    return (
      <p role="status" className="klaros-card p-6 text-sm text-muted">
        Checking your link…
      </p>
    );
  if (link === "error")
    return (
      <p role="alert" className="klaros-card p-6 text-sm text-danger">
        We could not check your link. Please try again.
      </p>
    );
  if (!link.valid || link.kind !== "form2")
    return (
      <p role="alert" className="klaros-card p-6 text-sm text-danger">
        {badLinkText(link)}
      </p>
    );

  return (
    <form onSubmit={submit} noValidate className="klaros-card space-y-8 p-6">
      <div role="status" className="space-y-2 text-sm text-muted">
        <p className="text-foreground">
          Prepared for {link.company}. This link is valid until{" "}
          {link.expiresAt
            ? new Date(link.expiresAt).toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })
            : "the date in your email"}
          .
        </p>
        <p>
          Answer what you can and leave the rest blank; &quot;not sure&quot; is
          a fine answer. Please do not type passwords, card numbers or ID
          numbers. We treat everything you send as confidential. If you would
          like an NDA signed before you send it, write to {SUPPORT_EMAIL} first.
        </p>
        <p>
          After you send your answers, we conduct the audit. If we need more
          detail to complete it, we will ask you for a short virtual meeting.
          You do not need to prepare anything.
        </p>
        <p>
          <span aria-hidden="true">*</span> Required. Everything else is
          optional.
        </p>
      </div>

      {AUDIT_SECTIONS.map((s) => (
        <fieldset key={s.id} className="space-y-4">
          <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-foreground">
            {s.title}
          </legend>
          {s.questions.map((qn) => {
            const required = (REQUIRED_IDS as readonly string[]).includes(
              qn.id,
            );
            const flagged = missing.includes(qn.id);
            return (
              <div
                key={qn.id}
                data-q={qn.id}
                className={
                  flagged
                    ? "rounded-lg outline outline-2 outline-offset-4 outline-danger"
                    : undefined
                }
              >
                <Field label={`${qn.label}${required ? " *" : ""}`}>
                  {qn.type === "textarea" ? (
                    <textarea
                      className="klaros-input min-h-[96px]"
                      rows={3}
                      maxLength={4000}
                      aria-required={required}
                      value={answers[qn.id] ?? ""}
                      onChange={(e) => change(qn.id, e.target.value)}
                    />
                  ) : (
                    <input
                      className="klaros-input"
                      type="text"
                      maxLength={4000}
                      aria-required={required}
                      value={answers[qn.id] ?? ""}
                      onChange={(e) => change(qn.id, e.target.value)}
                    />
                  )}
                </Field>
                {qn.hint && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {qn.hint}
                  </p>
                )}
              </div>
            );
          })}
        </fieldset>
      ))}

      <Button type="submit" disabled={sending} className="w-full">
        {sending ? "Sending..." : "Send my answers"}
      </Button>
      <p
        role="status"
        aria-live="polite"
        className="min-h-[1.2em] text-xs text-muted-foreground"
      >
        {saved === "server"
          ? "Your answers are saved"
          : saved === "device"
            ? "Saved on this device"
            : ""}
      </p>
      {status && (
        <p
          role="alert"
          className={`text-sm ${status.ok ? "text-foreground" : "text-danger"}`}
        >
          {status.text}
        </p>
      )}
    </form>
  );
}
