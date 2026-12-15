"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import type { BuilderStage } from "@/lib/api";
import { cn } from "@/lib/cn";

/**
 * The journey strip shown at the top of every Business Builder screen:
 * Idea → Discovery → … → Operate. It only renders what the backend's
 * `stages` array says (done / current / todo) — completed stages link
 * back; stages not reached yet are not links, so a user can never jump
 * past a checkpoint from here.
 */
export function StageTracker({ stages, activeKey }: { stages: BuilderStage[]; activeKey?: string }) {
  const doneCount = stages.filter((s) => s.state === "done").length;
  return (
<<<<<<< Updated upstream
    <nav aria-label="Business journey" className="relative mb-10 -mx-5 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8">
      <div className="mb-2 flex items-center justify-between text-xs text-muted">
        <span className="font-medium text-foreground">Your journey</span>
        <span>{doneCount} of {stages.length} steps done</span>
      </div>
      <div className="mb-4 h-1 overflow-hidden rounded-full bg-border" aria-hidden="true">
        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(doneCount / Math.max(1, stages.length)) * 100}%` }} />
      </div>
=======
    <nav aria-label="Business journey" className="relative mb-6 -mx-4 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6">
>>>>>>> Stashed changes
      <ol className="flex min-w-max items-center gap-1 text-xs">
        {stages.map((s, i) => {
          const isActive = activeKey ? s.key === activeKey : s.state === "current";
          const body = (
            <span
              className={cn(
                "flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-all duration-300 ease-apple",
                s.state === "done" && "bg-surface-muted text-foreground hover:bg-border",
                s.state !== "done" && isActive && "bg-foreground text-background",
                s.state !== "done" && !isActive && "text-muted-foreground"
              )}
            >
              {s.state === "done" ? (
                <Check className="h-3.5 w-3.5 text-accent" strokeWidth={3} aria-hidden="true" />
              ) : (
                <span className={cn("flex h-4 w-4 items-center justify-center rounded-full text-xs", isActive ? "bg-white/25" : "bg-surface-muted")}>{i + 1}</span>
              )}
              {s.label}
            </span>
          );
          return (
            <li key={s.key} className="flex items-center gap-1" aria-current={isActive ? "step" : undefined}>
              {s.state === "done" || isActive ? (
                <Link href={s.route} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-xl">
                  {body}
                  <span className="sr-only">{s.state === "done" ? " (completed)" : " (current)"}</span>
                </Link>
              ) : (
                body
              )}
              {i < stages.length - 1 && <span className="h-px w-2 bg-border-strong/60" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
