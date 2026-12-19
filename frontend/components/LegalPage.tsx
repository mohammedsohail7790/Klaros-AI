import GradientBackdrop from "@/components/GradientBackdrop";
import MarketingHeader from "@/components/MarketingHeader";
import MarketingFooter from "@/components/MarketingFooter";
import SiteJsonLd from "@/components/marketing/SiteJsonLd";

export interface LegalSection {
  heading: string;
  body: string[];
  bullets?: string[];
  /** An optional two-column table shown after the body text (used by the Security page). */
  table?: { head: [string, string]; rows: [string, string][] };
}

/** One layout for every long-form legal/policy page, so they read the same and stay easy to update. */
export default function LegalPage({ title, updated, intro, sections }: { title: string; updated?: string; intro: string; sections: LegalSection[] }) {
  return (
    <main className="min-h-screen overflow-x-hidden">
      <SiteJsonLd />
      <GradientBackdrop />
      <MarketingHeader />
      <article className="mx-auto max-w-3xl px-6 pb-24 pt-16 sm:pt-20">
        <h1 className="text-4xl font-semibold tracking-tight text-foreground">{title}</h1>
        {updated && <p className="mt-2 text-sm text-muted-foreground">Last updated {updated}</p>}
        <p className="mt-6 text-base leading-relaxed text-muted">{intro}</p>
        <nav aria-label="On this page" className="mt-8 rounded-3xl bg-surface-muted p-4 text-sm">
          <ol className="list-decimal space-y-1 pl-5 text-muted">
            {sections.map((s, i) => (
              <li key={s.heading}>
                <a href={`#s${i + 1}`} className="hover:text-foreground">
                  {s.heading}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        {sections.map((s, i) => (
          <section key={s.heading} id={`s${i + 1}`} className="mt-10 scroll-mt-24">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">
              {i + 1}. {s.heading}
            </h2>
            {s.body.map((p) => (
              <p key={p} className="mt-3 text-base leading-relaxed text-muted">
                {p}
              </p>
            ))}
            {s.bullets && (
              <ul className="mt-3 list-disc space-y-1.5 pl-6 text-base leading-relaxed text-muted">
                {s.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            )}
            {s.table && (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border-strong">
                      <th scope="col" className="py-2 pr-4 font-semibold text-foreground">{s.table.head[0]}</th>
                      <th scope="col" className="py-2 font-semibold text-foreground">{s.table.head[1]}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.table.rows.map(([a, b]) => (
                      <tr key={a} className="border-b border-border align-top">
                        <th scope="row" className="py-3 pr-4 font-medium text-foreground">{a}</th>
                        <td className="py-3 leading-relaxed text-muted">{b}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ))}
      </article>
      <MarketingFooter />
    </main>
  );
}
