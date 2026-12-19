import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("next/headers", () => ({
  headers: async () => ({ get: () => "meetklaros.com" }),
}));
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { GET as llms } from "@/app/llms.txt/route";
import { siteGraph } from "@/components/marketing/SiteJsonLd";

const pageFile = (path: string) =>
  path === "/" ? "app/page.tsx" : `app/${path.slice(1)}/page.tsx`;

describe("Klaros search and AI-bot setup", () => {
  it("every sitemap page names itself as canonical and does not repeat the brand in its title", async () => {
    const urls = (await sitemap()).map((e) => new URL(e.url).pathname);
    expect(urls.length).toBeGreaterThan(40);
    for (const path of urls) {
      const layout = `app${path === "/" ? "" : path}/layout.tsx`;
      const src =
        readFileSync(pageFile(path), "utf8") +
        (path !== "/" && existsSync(layout)
          ? readFileSync(layout, "utf8")
          : "");
      expect(src, path).toContain(`canonical: "${path}"`);
      const title = /\btitle:\s*"([^"]*)"/.exec(src)?.[1] ?? "";
      expect(
        title.match(/Klaros AI/g)?.length ?? 0,
        `${path}: ${title}`,
      ).toBeLessThanOrEqual(1);
      expect(
        title.length + " · Klaros AI".length,
        `${path}: ${title}`,
      ).toBeLessThanOrEqual(75);
    }
  });

  it("robots.txt names the AI bots and keeps them out of the private pages", async () => {
    const rules = (await robots()).rules as {
      userAgent: string | string[];
      disallow: string[];
    }[];
    const bots = rules.find((r) => Array.isArray(r.userAgent));
    expect(bots?.userAgent).toEqual(
      expect.arrayContaining([
        "GPTBot",
        "ClaudeBot",
        "PerplexityBot",
        "OAI-SearchBot",
      ]),
    );
    expect(bots?.disallow).toEqual(
      expect.arrayContaining(["/audit", "/dashboard"]),
    );
  });

  it("llms.txt is plain text, in US dollars, and links only to the Klaros site", async () => {
    const res = llms();
    expect(res.headers.get("content-type")).toContain("text/plain");
    const body = await res.text();
    expect(body).toContain("hello@meetklaros.com");
    expect(body).not.toMatch(/halla|AED|dirham/i);
    for (const url of body.match(/\(https?:\/\/[^)]+\)/g) ?? [])
      expect(url).toContain("meetklaros.com");
  });

  it("structured data names the organization and adds FAQ or article data only when given", () => {
    const base = siteGraph()["@graph"].map((x) => x["@type"]);
    expect(base).toEqual(["Organization", "WebSite"]);
    const full = siteGraph({
      faq: [{ q: "Q?", a: "A." }],
      article: { headline: "H", description: "D" },
    })["@graph"].map((x) => x["@type"]);
    expect(full).toEqual(["Organization", "WebSite", "FAQPage", "Article"]);
  });
});
