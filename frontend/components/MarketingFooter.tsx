import Link from "next/link";
import { ArrowRight, Mail } from "lucide-react";
import { Logo } from "@/components/Logo";
import { CONTACT_EMAIL, FOOTER_COLUMNS } from "@/components/marketing/nav-data";

/** A closing call to action, then the site map in columns, contact details and the legal line. Columns come from nav-data.ts. */
export default function MarketingFooter() {
  return (
    <footer aria-label="Site footer">
      <section className="bg-foreground px-6 py-16 text-background">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 md:flex-row md:items-center">
          <div className="max-w-xl">
            <h2 className="text-[28px] font-semibold leading-tight tracking-tight sm:text-[34px]">Not sure which system comes first?</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-background/70">
              Answer a few questions about your business. In three minutes you get a direct answer on where AI pays back first.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/fit-check" className="klaros-btn-primary inline-flex items-center gap-2">
              Take the 3-Minute Fit Check <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
            <Link href="/contact" className="inline-flex items-center justify-center rounded-full border border-background/30 px-5 py-2 text-sm font-medium text-background transition-colors hover:bg-background/10">
              Book a call
            </Link>
          </div>
        </div>
      </section>

      <div className="bg-surface-muted px-6 pb-10 pt-14">
        <div className="mx-auto grid max-w-6xl gap-12 xl:grid-cols-[1.1fr_3fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-[14px] leading-relaxed text-muted">
              End-to-end AI systems for US businesses: an AI receptionist, automation that connects your tools, and a fixed-price roadmap.
            </p>
            <a href={`mailto:${CONTACT_EMAIL}`} className="mt-5 inline-flex items-center gap-2 text-[14px] text-foreground hover:underline">
              <Mail aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
              {CONTACT_EMAIL}
            </a>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 xl:grid-cols-6">
            {FOOTER_COLUMNS.map((col) => (
              <div key={col.title}>
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{col.title}</h3>
                <ul className="mt-4 space-y-2.5">
                  {col.links.map((l) => (
                    <li key={l.href + l.label}>
                      <Link href={l.href} className="text-[14px] text-muted transition-colors hover:text-foreground">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mx-auto mt-12 flex max-w-6xl flex-col gap-1 border-t border-border/70 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Klaros AI – End-to-End AI Systems &amp; Implementation Agency. All rights reserved.</p>
          <p>Powered by Clean Room LLC (dba Vertex Connect)</p>
        </div>
      </div>
    </footer>
  );
}
