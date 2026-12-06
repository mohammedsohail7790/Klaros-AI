import type { ServicePageProps } from "@/components/marketing/ServicePage";

export interface SolutionSpec {
  title: string;
  lead: string;
  intro: string;
  capabilities: string[];
  example: { title: string; lines: { who: "caller" | "agent" | "event"; text: string }[] };
  extra?: { title: string; items: { title: string; body: string }[] };
}

/** One shape for every solution page: hero, what it does, an example call, and a closing call to action. */
export function solutionPage(s: SolutionSpec): ServicePageProps {
  return {
    eyebrow: "AI Receptionist · Solution",
    title: s.title,
    lead: s.lead,
    ctas: [
      { label: "Get My AI Receptionist", href: "/contact" },
      { label: "All solutions", href: "/solutions" },
    ],
    blocks: [
      { kind: "list", eyebrow: "01 · Key capabilities", title: "What it does.", intro: s.intro, items: s.capabilities },
      { kind: "example", eyebrow: "02 · Example call", title: s.example.title, lines: s.example.lines },
      ...(s.extra ? [{ kind: "cards" as const, eyebrow: "03 · Good to know", title: s.extra.title, columns: 2 as const, items: s.extra.items }] : []),
    ],
    closing: {
      title: "Ready to try it?",
      body: "Free for 14 days. No credit card.",
      cta: { label: "Get My AI Receptionist", href: "/contact" },
      secondary: { label: "Calculate my ROI", href: "/receptionist/roi" },
    },
  };
}
