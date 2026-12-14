import { SITE_URL } from "@/lib/site";

/** Structured data for search and AI bots: who Klaros is, plus what this page is. Rendered into the server HTML of each public marketing page. */
const ORGANIZATION = {
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: "Klaros AI",
  url: SITE_URL,
  email: "hello@meetklaros.com",
  description:
    "Klaros AI designs, builds and runs AI systems for US businesses: an AI receptionist, automation that connects your tools, and a fixed-price roadmap.",
  areaServed: "US",
};
const WEBSITE = {
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  url: SITE_URL,
  name: "Klaros AI",
  inLanguage: "en-US",
  publisher: { "@id": `${SITE_URL}/#organization` },
};

export interface JsonLdExtras {
  faq?: { q: string; a: string }[];
  article?: { headline: string; description: string };
  /** One page's own offering, e.g. the AI Receptionist or the Opportunity Audit. Pairs with `offers` for its priced line items. */
  service?: { name: string; description: string };
  offers?: { name: string; description: string; price?: string }[];
}

export function siteGraph(extras: JsonLdExtras = {}) {
  const graph: Record<string, unknown>[] = [ORGANIZATION, WEBSITE];
  if (extras.faq?.length) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: extras.faq.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    });
  }
  if (extras.article) {
    graph.push({
      "@type": "Article",
      headline: extras.article.headline,
      description: extras.article.description,
      inLanguage: "en-US",
      author: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    });
  }
  if (extras.service) {
    graph.push({
      "@type": "Service",
      name: extras.service.name,
      description: extras.service.description,
      provider: { "@id": `${SITE_URL}/#organization` },
      areaServed: "US",
      ...(extras.offers?.length
        ? {
            hasOfferCatalog: {
              "@type": "OfferCatalog",
              name: extras.service.name,
              itemListElement: extras.offers.map((o) => ({
                "@type": "Offer",
                itemOffered: { "@type": "Service", name: o.name, description: o.description },
                ...(o.price ? { price: o.price, priceCurrency: "USD" } : {}),
              })),
            },
          }
        : {}),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

export default function SiteJsonLd(props: JsonLdExtras) {
  // "<" is escaped so that page text can never close the script tag.
  const json = JSON.stringify(siteGraph(props)).replace(/</g, "\\u003c");
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
