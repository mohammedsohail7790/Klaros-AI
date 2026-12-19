import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The accent is MedLuxe's gold. Gold is a light colour, so anything written on a gold fill must be the dark ink
 * (text-accent-foreground), never white, and gold used as text goes through the darker gold. These checks keep that true.
 */
const ROOT = join(__dirname, "../..");
const css = readFileSync(join(ROOT, "app/globals.css"), "utf8");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "node_modules" || name === ".next" || name === "__tests__") return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx|ts)$/.test(name) ? [p] : [];
  });
}

/** Every quoted string in the source (class lists live in these). */
function literals(src: string): string[] {
  return [...src.matchAll(/(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)].map((m) => m[2]);
}

const SOLID_ACCENT = /(^|[\s:])bg-accent(?![-/\w])/;

describe("gold fills keep readable text", () => {
  const sources = [...files(join(ROOT, "app")), ...files(join(ROOT, "components"))].map((f) => [f, readFileSync(f, "utf8")] as const);

  it("no solid gold fill is paired with white text", () => {
    const bad = sources.flatMap(([f, src]) => literals(src).filter((l) => SOLID_ACCENT.test(l) && /(^|[\s:])text-white(?![-\w])/.test(l)).map((l) => `${f.replace(ROOT, "")}: ${l}`));
    expect(bad).toEqual([]);
  });

  it("no solid gold button darkens to the text-gold on hover (dark ink on dark gold is too faint)", () => {
    const bad = sources.flatMap(([f, src]) => literals(src).filter((l) => SOLID_ACCENT.test(l) && /hover:bg-accent-hover/.test(l)).map((l) => `${f.replace(ROOT, "")}: ${l}`));
    expect(bad).toEqual([]);
    expect(css).not.toMatch(/\.klaros-btn-primary[^}]*hover:bg-accent-hover/s);
  });
});

type RGB = [number, number, number];
const channel = (v: number) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const lum = ([r, g, b]: RGB) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const contrast = (a: RGB, b: RGB) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const blend = (top: RGB, bottom: RGB, alpha: number): RGB => top.map((v, i) => v * alpha + bottom[i] * (1 - alpha)) as RGB;

function token(block: string, name: string): RGB | null {
  const m = block.match(new RegExp(`--color-${name}:\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)`));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
const rootBlock = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
const darkBlock = css.slice(css.indexOf(".klaros-dark {"), css.indexOf("}", css.indexOf(".klaros-dark {")));
const need = (v: RGB | null, what: string): RGB => {
  if (!v) throw new Error(`missing token ${what}`);
  return v;
};

describe("the colour tokens give readable text on gold", () => {
  const ink = need(token(rootBlock, "accent-foreground"), "accent-foreground");
  const paper = need(token(rootBlock, "background"), "background");

  it("dark ink on the gold fill is at least 4.5:1, on the paper and in the dark band", () => {
    expect(contrast(ink, need(token(rootBlock, "accent"), "accent"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(ink, need(token(darkBlock, "accent"), "dark accent"))).toBeGreaterThanOrEqual(4.5);
  });

  it("dark ink on the gold button hover (gold at 85% over the page) is at least 4.5:1", () => {
    const hoverOnPaper = blend(need(token(rootBlock, "accent"), "accent"), paper, 0.85);
    const hoverOnDark = blend(need(token(darkBlock, "accent"), "dark accent"), need(token(darkBlock, "background"), "dark background"), 0.85);
    expect(contrast(ink, hoverOnPaper)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(ink, hoverOnDark)).toBeGreaterThanOrEqual(4.5);
  });

  it("gold used as text (the darker gold) is at least 4.5:1 on the paper", () => {
    expect(contrast(need(token(rootBlock, "accent-hover"), "accent-hover"), paper)).toBeGreaterThanOrEqual(4.5);
  });
});
