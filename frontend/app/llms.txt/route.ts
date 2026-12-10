import { SITE_URL } from "@/lib/site";

/** A plain-text guide to the site for AI assistants: what Klaros is and where the main pages are. */
const BODY = `# Klaros AI

> Klaros AI designs, builds and runs AI systems for US businesses: an AI receptionist that answers every call, automation that connects your tools and CRM, and a fixed-price roadmap (the Opportunity Audit) that sets the order. Prices are in US dollars. Service is for businesses in the United States, in English.

Contact: hello@meetklaros.com

## Services
- [AI Receptionist](${SITE_URL}/receptionist): answers calls 24/7, books appointments, captures leads, routes emergencies
- [AI Automation](${SITE_URL}/automation): connects your workflows, CRM and accounting tools
- [AI Consultancy](${SITE_URL}/consultancy): a roadmap with payoff estimates and a fixed build price
- [Opportunity Audit](${SITE_URL}/opportunity-audit): the paid audit that comes before a build ($1,500, credited toward a project)

## Receptionist
- [Features](${SITE_URL}/receptionist/features)
- [How it works](${SITE_URL}/receptionist/how-it-works)
- [Integrations](${SITE_URL}/receptionist/integrations)
- [Call forwarding](${SITE_URL}/receptionist/forwarding)
- [Compliance](${SITE_URL}/receptionist/compliance)
- [ROI calculator](${SITE_URL}/receptionist/roi)
- [FAQ](${SITE_URL}/receptionist/faq)
- [AI vs a human receptionist](${SITE_URL}/receptionist/ai-vs-human)

## Company
- [About](${SITE_URL}/about)
- [Security](${SITE_URL}/security)
- [Privacy Policy](${SITE_URL}/privacy)
- [Terms of Use](${SITE_URL}/terms)
- [Blog](${SITE_URL}/blog)
- [Sitemap](${SITE_URL}/sitemap.xml)
`;

export function GET() {
  return new Response(BODY, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
