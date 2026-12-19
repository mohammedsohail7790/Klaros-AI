import type { Metadata } from "next";
import Link from "next/link";
import MarketingHeader from "@/components/MarketingHeader";
import MarketingFooter from "@/components/MarketingFooter";
import RoiCalculator from "@/components/marketing/RoiCalculator";

export const metadata: Metadata = {
  alternates: { canonical: "/receptionist/roi" },
  title: "AI Receptionist ROI Calculator",
  description: "See how fast an AI receptionist pays for itself, from the calls you miss today.",
};

export default function RoiPage() {
  return (
    <main className="klaros-serif min-h-screen bg-background text-foreground">
      <MarketingHeader solid />
      <section className="klaros-dark bg-background px-6 pb-16 pt-32 text-foreground sm:pt-40">
        <div className="mx-auto max-w-4xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">ROI Calculator</p>
          <h1 className="mt-3 text-balance font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">Calculate Your Return</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-snug text-muted">See exactly how fast Klaros AI pays for itself.</p>
        </div>
      </section>
      <section className="px-6 py-16 sm:py-24">
        <div className="mx-auto max-w-5xl">
          <RoiCalculator />
          <div className="mt-12 text-center">
            <Link href="/contact" className="inline-flex items-center justify-center rounded-full bg-accent px-6 py-3 text-[15px] font-medium text-accent-foreground hover:bg-accent/85">
              Get My AI Receptionist
            </Link>
          </div>
        </div>
      </section>
      <MarketingFooter />
    </main>
  );
}
