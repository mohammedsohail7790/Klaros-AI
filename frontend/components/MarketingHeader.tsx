"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Menu, X } from "lucide-react";
import { Logo } from "@/components/Logo";
import { HEADER_NAV } from "@/components/marketing/nav-data";

/**
 * The public site's header. Menus come from nav-data.ts. A top-level item with pages under it opens a panel on hover or keyboard focus;
 * the top-level item itself stays a real link, so it works without the panel (and for search engines). On a phone it becomes a drawer with the same pages.
 */
export default function MarketingHeader({ solid = false }: { solid?: boolean } = {}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-[background-color,border-color,backdrop-filter] duration-500 ease-apple ${
        solid || scrolled || menuOpen ? "border-b border-border/70 bg-background/90 backdrop-blur-2xl backdrop-saturate-150" : "border-b border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 lg:h-16">
        <Logo />

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {HEADER_NAV.map((group) => (
            <div key={group.href} className="group relative">
              <Link
                href={group.href}
                className="inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-[14px] text-muted transition-colors duration-200 hover:text-foreground focus-visible:text-foreground"
              >
                {group.label}
                {group.items && <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 opacity-60 transition-transform duration-200 group-hover:rotate-180 group-focus-within:rotate-180" strokeWidth={2} />}
              </Link>
              {group.items && (
                <div className="invisible absolute left-1/2 top-full z-50 w-[22rem] -translate-x-1/2 pt-2 opacity-0 transition duration-200 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                  <ul className="rounded-2xl border border-border bg-background p-2 shadow-popover">
                    {group.items.map((item) => (
                      <li key={item.href}>
                        <Link href={item.href} className="block rounded-xl px-3.5 py-2.5 transition-colors duration-150 hover:bg-surface-muted focus-visible:bg-surface-muted">
                          <span className="block text-[14px] font-medium text-foreground">{item.label}</span>
                          {item.hint && <span className="mt-0.5 block text-[12.5px] text-muted-foreground">{item.hint}</span>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </nav>

        <div className="hidden items-center gap-4 lg:flex">
          <Link href="/login" className="text-[14px] text-muted transition-colors duration-200 hover:text-foreground">
            Sign in
          </Link>
          <Link href="/contact" className="klaros-btn-primary inline-flex items-center justify-center">Book a Call</Link>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          className="flex h-10 w-10 items-center justify-center rounded-full text-foreground lg:hidden"
        >
          {menuOpen ? <X className="h-5 w-5" strokeWidth={1.75} /> : <Menu className="h-5 w-5" strokeWidth={1.75} />}
        </button>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <motion.nav
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.28, 0.11, 0.32, 1] }}
            className="max-h-[calc(100vh-3.5rem)] overflow-y-auto lg:hidden"
            aria-label="Mobile"
          >
            <div className="px-5 pb-8 pt-2">
              {HEADER_NAV.map((group) => (
                <div key={group.href} className="border-b border-border/70 py-3">
                  <Link href={group.href} onClick={() => setMenuOpen(false)} className="block text-[20px] font-semibold tracking-tight text-foreground">
                    {group.label}
                  </Link>
                  {group.items && (
                    <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
                      {group.items.map((item) => (
                        <li key={item.href}>
                          <Link href={item.href} onClick={() => setMenuOpen(false)} className="block py-1.5 text-[14.5px] text-muted hover:text-foreground">
                            {item.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
              <Link href="/login" onClick={() => setMenuOpen(false)} className="block border-b border-border/70 py-3 text-[20px] font-semibold tracking-tight text-foreground">
                Sign in
              </Link>
              <Link href="/contact" onClick={() => setMenuOpen(false)} className="klaros-btn-primary mt-6 inline-flex w-full items-center justify-center">Book a Call</Link>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
