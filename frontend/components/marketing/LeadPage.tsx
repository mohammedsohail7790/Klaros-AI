import type { ReactNode } from "react";
import GradientBackdrop from "@/components/GradientBackdrop";
import MarketingHeader from "@/components/MarketingHeader";
import MarketingFooter from "@/components/MarketingFooter";
import SiteJsonLd from "@/components/marketing/SiteJsonLd";

/** Shell for a page that is mostly one form: heading, short lead, the form, and a small note under it. */
export default function LeadPage({
  eyebrow,
  title,
  lead,
  children,
  note,
}: {
  eyebrow: string;
  title: string;
  lead: string;
  children: ReactNode;
  note?: ReactNode;
}) {
  return (
    <main className="min-h-screen overflow-x-hidden">
      <SiteJsonLd />
      <GradientBackdrop />
      <MarketingHeader />
      <section className="mx-auto max-w-2xl px-6 pb-24 pt-16 sm:pt-24">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          {eyebrow}
        </p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-foreground">
          {title}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted">{lead}</p>
        <div className="mt-8">{children}</div>
        {note && <p className="mt-6 text-center text-sm text-muted">{note}</p>}
      </section>
      <MarketingFooter />
    </main>
  );
}
