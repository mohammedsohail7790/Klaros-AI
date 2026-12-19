import Link from "next/link";
import { ArrowRight, Check, Plus } from "lucide-react";
import MarketingHeader from "@/components/MarketingHeader";
import MarketingFooter from "@/components/MarketingFooter";
import SiteJsonLd from "@/components/marketing/SiteJsonLd";
import { HeroIdeaForm } from "@/components/marketing/HeroIdeaForm";
import { Reveal } from "@/components/marketing/motion";

export interface ServiceCta {
  label: string;
  href: string;
}

export type ServiceBlock =
  | {
      kind: "cards";
      id?: string;
      eyebrow?: string;
      title: string;
      intro?: string;
      columns?: 2 | 3;
      items: {
        title: string;
        body: string;
        tag?: string;
        href?: string;
        linkLabel?: string;
      }[];
    }
  | {
      kind: "steps";
      id?: string;
      eyebrow?: string;
      title: string;
      intro?: string;
      items: { title: string; body: string }[];
    }
  | {
      kind: "list";
      id?: string;
      eyebrow?: string;
      title: string;
      intro?: string;
      items: string[];
      note?: string;
    }
  | {
      kind: "example";
      id?: string;
      eyebrow?: string;
      title: string;
      intro?: string;
      lines: { who: "caller" | "agent" | "event"; text: string }[];
    }
  | {
      kind: "faq";
      id?: string;
      title: string;
      items: { q: string; a: string }[];
    }
  | { kind: "stats"; id?: string; items: { value: string; label: string }[] }
  | { kind: "ticks"; id?: string; items: string[] }
  | {
      kind: "pricing";
      id?: string;
      eyebrow?: string;
      title: string;
      intro?: string;
      plans: {
        name: string;
        price: string;
        detail: string;
        features: string[];
        badge?: string;
        cta: ServiceCta;
      }[];
    }
  | {
      kind: "table";
      id?: string;
      eyebrow?: string;
      title: string;
      intro?: string;
      head: string[];
      rows: string[][];
    }
  | {
      kind: "quotes";
      id?: string;
      eyebrow?: string;
      title: string;
      items: { quote: string; name: string; role: string }[];
    }
  | {
      kind: "gallery";
      id?: string;
      eyebrow?: string;
      title: string;
      intro?: string;
      items: { src: string; alt: string; caption?: string }[];
      /** A link under the gallery, e.g. to download the full sample PDF. */
      downloadCta?: ServiceCta;
    };

export interface ServicePageProps {
  eyebrow: string;
  title: string;
  lead: string;
  chips?: string[];
  ctas: ServiceCta[];
  /** Home page only: a self-serve second path ("What are you building?") under the Book a Call CTAs. */
  showIdeaForm?: boolean;
  /** An "at a glance" ledger shown beside the hero text on desktop (stacked below it on mobile). */
  heroAside?: { label: string; value: string }[];
  blocks: ServiceBlock[];
  /** This page's own offering for structured data, e.g. the AI Receptionist or the Opportunity Audit. Omit on pages that aren't a specific service (home still gets Organization/WebSite/FAQ). */
  service?: { name: string; description: string; offers?: { name: string; description: string; price?: string }[] };
  closing: {
    title: string;
    body: string;
    cta: ServiceCta;
    secondary?: ServiceCta;
  };
}

const buttonPrimary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-accent px-6 py-3 text-[15px] font-medium text-accent-foreground transition-all duration-200 ease-out hover:bg-accent/85 active:scale-[0.98]";
const buttonSecondary =
  "inline-flex items-center justify-center gap-2 rounded-full border border-border-strong px-6 py-3 text-[15px] font-medium text-foreground transition-colors hover:bg-surface-muted";

function Heading({
  eyebrow,
  title,
  intro,
}: {
  eyebrow?: string;
  title: string;
  intro?: string;
}) {
  return (
    <Reveal className="max-w-3xl">
      {eyebrow && (
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">
          {eyebrow}
        </p>
      )}
      <h2 className="mt-2 text-balance font-display text-3xl font-semibold leading-[1.1] tracking-tight sm:text-4xl">
        {title}
      </h2>
      {intro && <p className="mt-4 text-lg leading-snug text-muted">{intro}</p>}
    </Reveal>
  );
}

function Block({ block }: { block: ServiceBlock }) {
  switch (block.kind) {
    case "cards": {
      const cols =
        block.columns === 2
          ? "sm:grid-cols-2"
          : "sm:grid-cols-2 lg:grid-cols-3";
      return (
        <>
          <Heading
            eyebrow={block.eyebrow}
            title={block.title}
            intro={block.intro}
          />
          <ul className={`mt-10 grid gap-4 ${cols}`}>
            {block.items.map((c) => (
              <li
                key={c.title}
                className="flex h-full flex-col rounded-3xl bg-surface p-6 shadow-card sm:p-7"
              >
                {c.tag && (
                  <span className="mb-3 w-fit rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-hover">
                    {c.tag}
                  </span>
                )}
                <h3 className="font-display text-xl font-semibold leading-tight tracking-tight sm:text-2xl">
                  {c.title}
                </h3>
                <p className="mt-3 text-[16px] leading-relaxed text-muted">
                  {c.body}
                </p>
                {c.href && (
                  <Link
                    href={c.href}
                    className="mt-auto inline-flex items-center gap-1 pt-5 text-[15px] font-medium text-accent hover:underline"
                  >
                    {c.linkLabel ?? "Learn more"}{" "}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </>
      );
    }
    case "steps":
      return (
        <>
          <Heading
            eyebrow={block.eyebrow}
            title={block.title}
            intro={block.intro}
          />
          <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {block.items.map((s, i) => (
              <li key={s.title} className="border-t border-border-strong pt-5">
                <span className="font-display text-3xl font-semibold tabular-nums text-muted-foreground">
                  0{i + 1}
                </span>
                <h3 className="mt-2 font-display text-xl font-semibold tracking-tight">
                  {s.title}
                </h3>
                <p className="mt-2 text-[16px] leading-relaxed text-muted">
                  {s.body}
                </p>
              </li>
            ))}
          </ol>
        </>
      );
    case "list":
      return (
        <>
          <Heading
            eyebrow={block.eyebrow}
            title={block.title}
            intro={block.intro}
          />
          <ul className="mt-10 grid gap-x-10 gap-y-3 sm:grid-cols-2">
            {block.items.map((item) => (
              <li
                key={item}
                className="flex items-start gap-3 text-[17px] leading-snug text-foreground"
              >
                <Check
                  className="mt-1 h-4 w-4 shrink-0 text-accent"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
                {item}
              </li>
            ))}
          </ul>
          {block.note && (
            <p className="mt-8 max-w-2xl text-[16px] leading-relaxed text-muted-foreground">
              {block.note}
            </p>
          )}
        </>
      );
    case "example":
      return (
        <>
          <Heading
            eyebrow={block.eyebrow}
            title={block.title}
            intro={block.intro}
          />
          <div className="mt-10 max-w-2xl rounded-3xl bg-surface p-6 shadow-card sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Example call
            </p>
            <ul className="mt-4 space-y-3">
              {block.lines.map((l, i) =>
                l.who === "event" ? (
                  <li
                    key={i}
                    className="rounded-2xl bg-accent-soft px-4 py-2 text-sm font-medium text-accent-hover"
                  >
                    {l.text}
                  </li>
                ) : (
                  <li
                    key={i}
                    className={l.who === "caller" ? "pr-10" : "pl-10"}
                  >
                    <span className="block text-xs font-semibold text-muted-foreground">
                      {l.who === "caller" ? "Caller" : "Klaros AI"}
                    </span>
                    <span className="mt-0.5 block text-[16px] leading-snug text-foreground">
                      {l.text}
                    </span>
                  </li>
                ),
              )}
            </ul>
          </div>
        </>
      );
    case "stats":
      return (
        <ul className="grid gap-6 text-center sm:grid-cols-2 lg:grid-cols-4">
          {block.items.map((x) => (
            <li key={x.label}>
              <span className="block font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                {x.value}
              </span>
              <span className="mt-1 block text-[15px] text-muted">
                {x.label}
              </span>
            </li>
          ))}
        </ul>
      );
    case "ticks":
      return (
        <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-[15px] text-muted">
          {block.items.map((t) => (
            <li key={t} className="flex items-center gap-1.5">
              <Check
                className="h-4 w-4 text-accent"
                strokeWidth={2.25}
                aria-hidden="true"
              />
              {t}
            </li>
          ))}
        </ul>
      );
    case "pricing":
      return (
        <>
          <Heading
            eyebrow={block.eyebrow}
            title={block.title}
            intro={block.intro}
          />
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {block.plans.map((p) => (
              <div
                key={p.name}
                className="flex flex-col rounded-3xl bg-surface p-7 shadow-card"
              >
                {p.badge && (
                  <span className="mb-3 w-fit rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-hover">
                    {p.badge}
                  </span>
                )}
                <h3 className="font-display text-2xl font-semibold tracking-tight">
                  {p.name}
                </h3>
                <p className="mt-2 font-display text-4xl font-semibold tracking-tight">
                  {p.price}
                </p>
                <p className="mt-1 text-[15px] text-muted">{p.detail}</p>
                <ul className="mt-5 space-y-2">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-[16px]">
                      <Check
                        className="mt-1 h-4 w-4 shrink-0 text-accent"
                        strokeWidth={2.25}
                        aria-hidden="true"
                      />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link
                  href={p.cta.href}
                  className={`${buttonPrimary} mt-7 w-full`}
                >
                  {p.cta.label}
                </Link>
              </div>
            ))}
          </div>
        </>
      );
    case "table":
      return (
        <>
          <Heading
            eyebrow={block.eyebrow}
            title={block.title}
            intro={block.intro}
          />
          {/* Below sm: one card per row, every column stacked and labelled -- fits the screen with no
              side-to-side scroll (the table below needs min-w-[640px] to stay readable, which is exactly
              what forced horizontal scrolling on mobile). sm and up: the real table, unchanged. */}
          <div className="mt-10 space-y-3 sm:hidden">
            {block.rows.map((r) => (
              <div key={r[0]} className="rounded-3xl bg-surface p-5 shadow-card">
                <p className="font-display text-lg font-semibold text-foreground">{r[0]}</p>
                {r.slice(1).map((c, i) => (
                  <div key={i} className="mt-3 border-t border-border pt-3 first:mt-3 first:border-0 first:pt-0">
                    <p className={`text-xs font-semibold uppercase tracking-wide ${i === 0 ? "text-accent-hover" : "text-muted-foreground"}`}>
                      {block.head[i + 1]}
                    </p>
                    <p className="mt-1 text-[15px] text-muted">{c}</p>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="mt-10 hidden overflow-x-auto rounded-3xl bg-surface p-2 shadow-card sm:block">
            <table className="w-full min-w-[640px] border-collapse text-left text-[15px]">
              <thead>
                <tr>
                  {block.head.map((h, i) => (
                    <th
                      key={h}
                      scope="col"
                      className={`px-4 py-3 font-semibold ${i === 1 ? "text-accent-hover" : "text-muted-foreground"}`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((r) => (
                  <tr key={r[0]} className="border-t border-border">
                    {r.map((c, i) => (
                      <td
                        key={i}
                        className={`px-4 py-3 align-top ${i === 0 ? "font-medium text-foreground" : "text-muted"}`}
                      >
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );
    case "quotes":
      return (
        <>
          <Heading eyebrow={block.eyebrow} title={block.title} />
          <ul className="mt-10 grid gap-4 md:grid-cols-3">
            {block.items.map((q) => (
              <li
                key={q.name}
                className="flex flex-col rounded-3xl bg-surface p-6 shadow-card"
              >
                <p className="text-[16px] leading-relaxed text-foreground">
                  &ldquo;{q.quote}&rdquo;
                </p>
                <p className="mt-auto pt-5 text-sm font-semibold">{q.name}</p>
                <p className="text-sm text-muted">{q.role}</p>
              </li>
            ))}
          </ul>
        </>
      );
    case "gallery":
      return (
        <>
          <Heading
            eyebrow={block.eyebrow}
            title={block.title}
            intro={block.intro}
          />
          <ul className="mt-10 grid gap-4 sm:grid-cols-2">
            {block.items.map((item) => (
              <li
                key={item.src}
                className="overflow-hidden rounded-2xl border border-border-strong bg-surface shadow-card"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.src}
                  alt={item.alt}
                  loading="lazy"
                  className="block h-auto w-full"
                />
                {item.caption && (
                  <p className="px-4 py-3 text-sm text-muted">
                    {item.caption}
                  </p>
                )}
              </li>
            ))}
          </ul>
          {block.downloadCta && (
            <Link
              href={block.downloadCta.href}
              className="mt-6 inline-flex items-center gap-1 text-[15px] font-medium text-accent hover:underline"
            >
              {block.downloadCta.label}{" "}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </>
      );
    case "faq":
      return (
        <div className="mx-auto max-w-3xl">
          <Reveal>
            <h2 className="text-balance text-center font-display text-3xl font-semibold leading-[1.1] tracking-tight sm:text-4xl">
              {block.title}
            </h2>
          </Reveal>
          <div className="mt-10 divide-y divide-border border-y border-border">
            {block.items.map((item) => (
              <details key={item.q} className="group py-1">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-lg font-semibold tracking-tight text-foreground focus:outline-none">
                  {item.q}
                  <Plus
                    className="h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-500 ease-apple group-open:rotate-45"
                    aria-hidden="true"
                  />
                </summary>
                <p className="pb-6 pr-10 text-[17px] leading-relaxed text-muted">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      );
  }
}

/** One layout for the service pages (receptionist, automation, consultancy): hero, content blocks, and a closing call to action. */
export default function ServicePage({
  eyebrow,
  title,
  lead,
  chips,
  ctas,
  showIdeaForm,
  heroAside,
  blocks,
  service,
  closing,
}: ServicePageProps) {
  // Halla's rhythm: dark hero, then light and dark bands in turn. The closing band takes whichever shade the last block did not.
  const closingDark = (blocks.length - 1) % 2 === 0;
  return (
    <main className="klaros-serif min-h-screen overflow-x-hidden">
      <SiteJsonLd
        faq={blocks.flatMap((b) => (b.kind === "faq" ? b.items : []))}
        service={service ? { name: service.name, description: service.description } : undefined}
        offers={service?.offers}
      />
      <MarketingHeader solid />
      <section className="klaros-dark bg-background px-6 pb-16 pt-16 text-foreground sm:pb-24 sm:pt-24">
        <div
          className={`mx-auto max-w-5xl ${heroAside ? "md:grid md:grid-cols-[7fr_5fr] md:items-end md:gap-14" : ""}`}
        >
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">
              {eyebrow}
            </p>
            <h1 className="mt-3 max-w-4xl text-balance font-display text-4xl font-semibold leading-[1.05] tracking-[-0.025em] text-foreground sm:text-5xl lg:text-6xl">
              {title}
            </h1>
            <p className="mt-6 max-w-2xl text-balance text-lg leading-snug text-muted sm:text-xl">
              {lead}
            </p>
            {chips && chips.length > 0 && (
              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[15px] text-muted">
                {chips.map((c) => (
                  <li key={c} className="flex items-center gap-1.5">
                    <Check
                      className="h-4 w-4 text-accent"
                      strokeWidth={2.25}
                      aria-hidden="true"
                    />
                    {c}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-9 flex flex-wrap items-center gap-3">
              {ctas.map((c, i) => (
                <Link
                  key={c.href + c.label}
                  href={c.href}
                  className={i === 0 ? buttonPrimary : buttonSecondary}
                >
                  {c.label}
                  {i === 0 && (
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  )}
                </Link>
              ))}
            </div>
            {showIdeaForm && <HeroIdeaForm />}
          </div>
          {heroAside && (
            <aside aria-label="At a glance" className="mt-10 md:mt-0">
              <dl className="border-t border-border">
                {heroAside.map((row) => (
                  <div key={row.label} className="border-b border-border py-5">
                    <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-accent">
                      {row.label}
                    </dt>
                    <dd className="mt-2 text-[17px] leading-snug text-foreground">
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </aside>
          )}
        </div>
      </section>
      {blocks.map((b, i) => (
        <section
          key={b.id ?? `${b.kind}-${i}`}
          id={b.id}
          className={`scroll-mt-16 bg-background px-6 py-16 text-foreground sm:py-24 ${i % 2 === 0 ? "" : "klaros-dark"}`}
        >
          <div className={b.kind === "faq" ? "" : "mx-auto max-w-5xl"}>
            <Block block={b} />
          </div>
        </section>
      ))}
      <section
        className={`bg-background px-6 py-24 text-center text-foreground sm:py-32 ${closingDark ? "klaros-dark" : ""}`}
      >
        <Reveal>
          <h2 className="mx-auto max-w-3xl text-balance font-display text-3xl font-semibold leading-[1.1] tracking-tight sm:text-4xl">
            {closing.title}
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-lg leading-snug text-muted">
            {closing.body}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link href={closing.cta.href} className={buttonPrimary}>
              {closing.cta.label}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            {closing.secondary && (
              <Link href={closing.secondary.href} className={buttonSecondary}>
                {closing.secondary.label}
              </Link>
            )}
          </div>
        </Reveal>
      </section>
      <MarketingFooter />
    </main>
  );
}
