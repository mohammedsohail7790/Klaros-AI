import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function MarketingFooter() {
  return (
    <footer className="bg-surface-muted px-6 py-14">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 sm:flex-row">
        <div>
          <Logo />
          <p className="mt-3 text-xs text-muted-foreground">
            © {new Date().getFullYear()} Klaros AI – End-to-End AI Systems &amp; Implementation Agency. All rights reserved.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Powered by Clean Room LLC (dba Vertex Connect)</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] text-muted">
          <Link href="/receptionist" className="transition-colors hover:text-foreground">
            Receptionist
          </Link>
          <Link href="/receptionist/features" className="transition-colors hover:text-foreground">
            Features
          </Link>
          <Link href="/solutions" className="transition-colors hover:text-foreground">
            Solutions
          </Link>
          <Link href="/industries" className="transition-colors hover:text-foreground">
            Industries
          </Link>
          <Link href="/blog" className="transition-colors hover:text-foreground">
            Blog
          </Link>
          <Link href="/receptionist/faq" className="transition-colors hover:text-foreground">
            FAQ
          </Link>
          <Link href="/automation" className="transition-colors hover:text-foreground">
            Automation
          </Link>
          <Link href="/consultancy" className="transition-colors hover:text-foreground">
            Consultancy
          </Link>
          <Link href="/opportunity-audit" className="transition-colors hover:text-foreground">
            Opportunity Audit
          </Link>
          <Link href="/#pricing" className="transition-colors hover:text-foreground">
            Pricing
          </Link>
          <Link href="/about" className="transition-colors hover:text-foreground">
            About
          </Link>
          <Link href="/contact" className="transition-colors hover:text-foreground">
            Contact
          </Link>
          <Link href="/security" className="transition-colors hover:text-foreground">
            Security
          </Link>
          <Link href="/privacy" className="transition-colors hover:text-foreground">
            Privacy
          </Link>
          <Link href="/terms" className="transition-colors hover:text-foreground">
            Terms of Use
          </Link>
          <Link href="/login" className="transition-colors hover:text-foreground">
            Sign in
          </Link>
        </nav>
      </div>
    </footer>
  );
}
