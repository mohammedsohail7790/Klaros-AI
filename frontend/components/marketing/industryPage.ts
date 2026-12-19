import type { ServicePageProps } from "@/components/marketing/ServicePage";

export interface IndustrySpec {
  title: string;
  lead: string;
  overviewTitle: string;
  overviewIntro: string;
  overview: { title: string; body: string }[];
  exampleTitle: string;
  exampleIntro: string;
  exampleLabel: string;
  lines: { who: "caller" | "agent" | "event"; text: string }[];
  builtTitle: string;
  features: { title: string; body: string }[];
  closingTitle: string;
}

/** One shape for every industry page: hero, overview, an example call, what it is built for, and a call to action. */
export function industryPage(s: IndustrySpec): ServicePageProps {
  return {
    eyebrow: "Industry Solution",
    title: s.title,
    lead: s.lead,
    ctas: [
      { label: "Book a Call", href: "/contact" },
      { label: "All industries", href: "/industries" },
    ],
    blocks: [
      { kind: "cards", eyebrow: "01 · Overview", title: s.overviewTitle, intro: s.overviewIntro, columns: 3, items: s.overview },
      { kind: "example", eyebrow: "02 · Example call", title: s.exampleTitle, intro: s.exampleIntro, lines: s.lines },
      { kind: "cards", eyebrow: "03 · Built for this industry", title: s.builtTitle, columns: 2, items: s.features },
    ],
    closing: {
      title: s.closingTitle,
      body: "Talk to us and see where your calls are lost.",
      cta: { label: "Book a Call", href: "/contact" },
      secondary: { label: "View pricing", href: "/#pricing" },
    },
  };
}
