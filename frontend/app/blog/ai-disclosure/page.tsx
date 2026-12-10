import type { Metadata } from "next";
import ArticlePage, { type ArticleProps } from "@/components/marketing/ArticlePage";

export const metadata: Metadata = {
  alternates: { canonical: "/blog/ai-disclosure" },
  title: "AI Disclosure and Call Recording for Callers",
  description: "Practical guidance on greetings, consent and data for US businesses using an AI receptionist.",
};

export default function Page() {
  return <ArticlePage {...ARTICLE} />;
}

const ARTICLE: ArticleProps = {
  title: "AI Disclosure and Call Recording: What to Tell Callers",
  lead: "Practical guidance on greetings, consent and data for businesses using an AI receptionist.",
  meta: "Published December 2026 · 4 min read",
  notice: "This page is general information, not legal advice. Rules differ by state and sector. Please confirm your obligations with your legal adviser.",
  sections: [
    {
      callout: { label: "Quick answer:", text: "be transparent that callers are speaking to an AI, keep call recording off unless you have consent, and check where your data is stored. Klaros AI identifies itself as an AI receptionist by default." },
    },
    {
      heading: "Recording is the biggest risk",
      paragraphs: [
        "In the United States, recording rules differ by state. Some states allow recording with the consent of one party. Others, including California and Florida, require every party to consent. If you serve callers in several states, plan for the strictest rule.",
        "If you want recordings, announce it at the start of the call and get consent.",
      ],
    },
    {
      heading: "Personal and health data",
      paragraphs: [
        "Several states have their own privacy laws, and businesses that handle health information may be covered by federal health-privacy rules. If you run a clinic, ask before enabling recordings or transcripts.",
      ],
    },
    {
      heading: "A five-step checklist",
      numbered: [
        "Open with a clear greeting. Identify the AI and the business in the first sentence, in the caller's language.",
        "Keep recording off unless you need it. Record only for a clear purpose such as training or dispute handling, and only with consent.",
        "Collect only what you need. For a booking, name, number and request are usually enough. Avoid medical or financial detail on the call.",
        "Know where your data goes. Ask where call data is processed and stored, especially for health information.",
        "Route sensitive cases to people. Medical, legal and financial advice should always come from your licensed team, never from the AI.",
      ],
    },
  ],
  cta: { title: "Questions about your setup?", label: "Read our compliance page", href: "/receptionist/compliance" },
};
