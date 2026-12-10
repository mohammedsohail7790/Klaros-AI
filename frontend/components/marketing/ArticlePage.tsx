import Link from "next/link";
import MarketingHeader from "@/components/MarketingHeader";
import MarketingFooter from "@/components/MarketingFooter";
import SiteJsonLd from "@/components/marketing/SiteJsonLd";

export interface ArticleSection {
  heading?: string;
  paragraphs?: string[];
  bullets?: string[];
  numbered?: string[];
  callout?: { label: string; text: string };
}

export interface ArticleProps {
  title: string;
  lead: string;
  meta: string;
  notice?: string;
  sections: ArticleSection[];
  cta?: { title: string; label: string; href: string };
}

/** A plain reading layout for blog posts: dark hero, then one comfortable column. */
export default function ArticlePage({
  title,
  lead,
  meta,
  notice,
  sections,
  cta,
}: ArticleProps) {
  return (
    <main className="klaros-serif min-h-screen bg-background text-foreground">
      <SiteJsonLd article={{ headline: title, description: lead }} />
      <MarketingHeader solid />
      <header className="klaros-dark bg-background px-6 pb-14 pt-32 text-foreground sm:pt-40">
        <div className="mx-auto max-w-3xl">
          <Link
            href="/blog"
            className="text-sm font-semibold uppercase tracking-[0.14em] text-accent hover:underline"
          >
            Blog
          </Link>
          <h1 className="mt-3 text-balance font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
            {title}
          </h1>
          <p className="mt-5 text-lg leading-snug text-muted">{lead}</p>
          <p className="mt-4 text-sm text-muted-foreground">{meta}</p>
        </div>
      </header>
      <article className="px-6 py-14 sm:py-20">
        <div className="mx-auto max-w-3xl space-y-8">
          {notice && (
            <p className="rounded-2xl bg-accent-soft px-5 py-4 text-[15px] leading-relaxed text-accent-hover">
              {notice}
            </p>
          )}
          {sections.map((s, i) => (
            <section key={i} className="space-y-4">
              {s.heading && (
                <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                  {s.heading}
                </h2>
              )}
              {s.paragraphs?.map((p, j) => (
                <p
                  key={j}
                  className="text-[17px] leading-relaxed text-foreground"
                >
                  {p}
                </p>
              ))}
              {s.bullets && (
                <ul className="list-disc space-y-2 pl-6 text-[17px] leading-relaxed">
                  {s.bullets.map((b, j) => (
                    <li key={j}>{b}</li>
                  ))}
                </ul>
              )}
              {s.numbered && (
                <ol className="list-decimal space-y-2 pl-6 text-[17px] leading-relaxed">
                  {s.numbered.map((b, j) => (
                    <li key={j}>{b}</li>
                  ))}
                </ol>
              )}
              {s.callout && (
                <p className="rounded-2xl bg-surface p-5 text-[16px] leading-relaxed shadow-card">
                  <span className="font-semibold">{s.callout.label} </span>
                  {s.callout.text}
                </p>
              )}
            </section>
          ))}
          <div className="border-t border-border-strong pt-10 text-center">
            <h2 className="font-display text-2xl font-semibold tracking-tight">
              {cta?.title ?? "Ready to try it?"}
            </h2>
            <Link
              href={cta?.href ?? "/contact"}
              className="mt-5 inline-flex items-center justify-center rounded-full bg-accent px-6 py-3 text-[15px] font-medium text-accent-foreground hover:bg-accent/85"
            >
              {cta?.label ?? "Get My AI Receptionist"}
            </Link>
            <p className="mt-6">
              <Link
                href="/blog"
                className="text-[15px] font-medium text-accent hover:underline"
              >
                ← Back to the blog
              </Link>
            </p>
          </div>
        </div>
      </article>
      <MarketingFooter />
    </main>
  );
}
