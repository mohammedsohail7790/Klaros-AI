import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { SITE_URL } from "@/lib/site";
import { listAllStoreProducts } from "@/lib/storeApi";
import { STORE_URL } from "@/lib/storeConfig";
import { isStoreHost, productUrl } from "@/lib/storeSeo";

/**
 * On the store's own host: the welcome page, the shop and one page per product on sale (a closed shop lists only its two fixed pages, and an unreachable one never makes the
 * sitemap error). Every other host gets the Klaros marketing sitemap below, unchanged.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (isStoreHost((await headers()).get("host"))) {
    const fixed: MetadataRoute.Sitemap = [{ url: `${STORE_URL}/`, changeFrequency: "weekly", priority: 1 }, { url: `${STORE_URL}/store`, changeFrequency: "daily", priority: 0.9 }];
    try {
      const products = await listAllStoreProducts();
      return [...fixed, ...products.map((p) => ({ url: productUrl(p.slug), changeFrequency: "daily" as const, priority: 0.7 }))];
    } catch {
      return fixed;
    }
  }
  return marketingSitemap();
}

function marketingSitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-10-12");
  return [
    { url: `${SITE_URL}/`, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/receptionist`, lastModified: new Date("2026-12-02"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/receptionist/features`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/receptionist/how-it-works`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/receptionist/compliance`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/receptionist/integrations`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/receptionist/forwarding`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/receptionist/roi`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/receptionist/faq`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/receptionist/ai-vs-human`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/solutions`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/solutions/answering`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/solutions/scheduling`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/solutions/messages`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/solutions/leads`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/solutions/routing`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/solutions/multilingual`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/solutions/afterhours`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/solutions/screening`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/industries`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/industries/clinics`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/industries/legal`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/industries/insurance`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/industries/realtors`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/industries/education`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/industries/hospitality`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/industries/automotive`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/industries/hvac`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/industries/medical-tourism`, lastModified: new Date("2026-12-19"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/industries/dropshipping`, lastModified: new Date("2026-12-19"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/opportunity-audit`, lastModified: new Date("2026-12-07"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/fit-check`, lastModified: new Date("2026-12-07"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/mini-audit`, lastModified: new Date("2026-12-19"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/consult-signup`, lastModified: new Date("2026-12-07"), changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/blog`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/blog/emergency-calls`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/blog/ai-disclosure`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/blog/crm-integrations`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/blog/per-minute-pricing`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/compare/smith-ai`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/compare/ruby`, lastModified: new Date("2026-12-06"), changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/automation`, lastModified: new Date("2026-12-02"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/consultancy`, lastModified: new Date("2026-12-02"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/about`, lastModified: new Date("2026-12-02"), changeFrequency: "yearly", priority: 0.5 },
    { url: `${SITE_URL}/contact`, lastModified, changeFrequency: "yearly", priority: 0.5 },
    { url: `${SITE_URL}/security`, lastModified: new Date("2026-12-02"), changeFrequency: "yearly", priority: 0.4 },
    { url: `${SITE_URL}/privacy`, lastModified, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/terms`, lastModified, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/data-deletion`, lastModified, changeFrequency: "yearly", priority: 0.2 },
  ];
}
