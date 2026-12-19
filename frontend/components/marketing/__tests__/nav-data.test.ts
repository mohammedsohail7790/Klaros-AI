import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FOOTER_COLUMNS, HEADER_NAV } from "@/components/marketing/nav-data";

const appDir = path.resolve(__dirname, "../../../app");
const hasPage = (href: string) => {
  const p = href.split(/[#?]/)[0].replace(/^\//, "");
  return existsSync(path.join(appDir, p, "page.tsx"));
};

describe("header and footer links", () => {
  const all = [...HEADER_NAV.flatMap((g) => [{ href: g.href }, ...(g.items ?? [])]), ...FOOTER_COLUMNS.flatMap((c) => c.links)];
  it("each one points at a page that exists", () => {
    expect(all.map((l) => l.href).filter((h) => !hasPage(h))).toEqual([]);
  });
  it("never mentions Halla", () => {
    expect(JSON.stringify([HEADER_NAV, FOOTER_COLUMNS])).not.toMatch(/halla/i);
  });
});
