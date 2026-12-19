import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/automation" },
  title: "Operations Automation",
  description: "We map your operations and hand the repeatable parts to AI. A dedicated AI engineer builds a connected stack around your bottlenecks.",
};

export default function AutomationPage() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  "eyebrow": "Operations Automation",
  "title": "Your Team Shouldn't Run on Copy-Paste",
  "lead": "Every hour spent re-typing the same data into three different tools is an hour your team isn't spending on customers. We map your operations and hand the repeatable parts to AI.",
  "service": {
    "name": "Klaros AI Automation",
    "description": "Workflow and CRM automation for US small and mid-sized businesses: a dedicated AI engineer connects your tools so every record is entered once.",
    "offers": [
      { "name": "Automation build", "description": "A workflow built on our proven core, customised to how you run, connected to your tools and handed over.", "price": "3000" }
    ]
  },
  "ctas": [
    {
      "label": "Book a Call",
      "href": "/consult-signup"
    },
    {
      "label": "See the AI Receptionist",
      "href": "/receptionist"
    }
  ],
  "heroAside": [
    { "label": "Who is it for", "value": "Owner-led service businesses with 10+ staff" },
    { "label": "What it does", "value": "One workflow, built around how you work" },
    { "label": "What it connects", "value": "Your CRM, invoicing, scheduling and reporting tools" },
    { "label": "What you keep", "value": "The workflow, documented and handed over" }
  ],
  "blocks": [
    {
      "kind": "stats",
      "items": [
        {
          "value": "10–20 hrs",
          "label": "lost weekly to manual admin"
        },
        {
          "value": "3–4 tools",
          "label": "re-entering the same job data"
        },
        {
          "value": "Weeks",
          "label": "not months, to go live"
        }
      ]
    },
    {
      "kind": "cards",
      "eyebrow": "The Pain Points",
      "title": "What we hear on almost every first call",
      "items": [
        {
          "title": "Death by a thousand small tasks",
          "body": "Data gets typed into the CRM, then the invoicing tool, then a spreadsheet for reporting — the same information, three times, by hand. Nobody has time left for the work that actually grows the business."
        },
        {
          "title": "Nothing talks to each other",
          "body": "Your scheduling app, your accounting software, and your CRM all hold pieces of the same story, but none of them share it. Someone has to manually reconcile them — usually you."
        },
        {
          "title": "Slow, error-prone processes",
          "body": "Manual handoffs mean missed steps: a job that never got invoiced, a follow-up that never got scheduled. Every error costs real money and a bit of trust."
        },
        {
          "title": "Paperwork that never ends",
          "body": "Intake forms, contracts, receipts — someone still has to read them, extract the details, and file them correctly. It rarely happens the same day it should."
        },
        {
          "title": "No real visibility",
          "body": "You can't see where time or money is actually going until the end of the month — by which point it's too late to fix what went wrong."
        },
        {
          "title": "Growth means more headcount",
          "body": "Right now, the only way to handle more volume is to hire more admin staff — which caps how fast you can grow without eating your margins."
        }
      ]
    },
    {
      "kind": "cards",
      "eyebrow": "How Klaros AI Helps",
      "title": "A dedicated AI engineer, not a generic app",
      "intro": "We don't hand you a subscription and wish you luck. An AI engineer maps how your operations actually run, then builds a connected AI stack around the specific bottlenecks — and stays on to maintain and improve it.",
      "items": [
        {
          "title": "Process mapping first",
          "body": "Before any automation gets built, our AI Engineer sits with your team to trace exactly how a job, a client, or a task moves through your business today — including the workarounds nobody talks about."
        },
        {
          "title": "Connected workflow automation",
          "body": "Your tools get wired together so information is captured once and flows everywhere it needs to — CRM, invoicing, scheduling, and reporting stay in sync automatically."
        },
        {
          "title": "Document & data processing",
          "body": "AI reads intake forms, contracts, and receipts, extracts what matters, and files it correctly — same day, every time, without anyone re-typing a thing."
        },
        {
          "title": "AI receptionist & scheduling",
          "body": "Klaros AI answers, books, and reschedules calls around the clock, feeding straight into the same connected system — no separate tool to manage."
        },
        {
          "title": "Live reporting & dashboards",
          "body": "Instead of finding out at month-end, you get a real-time view of where time, jobs, and money are actually moving through the business."
        },
        {
          "title": "Ongoing tuning",
          "body": "Our AI Engineer keeps refining the stack as your business changes — new tools, new volume, new edge cases — instead of leaving you with something that breaks quietly six months in."
        }
      ]
    },
    {
      "kind": "cards",
      "columns": 2,
      "eyebrow": "Two ways to automate",
      "title": "Start with what is ready, or build what is yours",
      "intro": "Most businesses need one of two things. The diagnostic call tells us which, so you never pay for more than you need.",
      "items": [
        {
          "tag": "01",
          "title": "Ready-made automation",
          "body": "Automations we have already built, about 80% ready out of the box. We add roughly 20% of light customisation for your tools and your way of working. The quickest way to start."
        },
        {
          "tag": "02",
          "title": "Custom AI automation",
          "body": "A larger build designed around your own processes and systems, when nothing off the shelf fits. Our AI engineer maps your operations first, then builds it."
        }
      ]
    },
    {
      "kind": "cards",
      "columns": 2,
      "eyebrow": "In Practice",
      "title": "A connected workflow, built once",
      "items": [
        {
          "title": "HVAC company",
          "body": "An HVAC company was re-entering the same job details three separate times — once in their CRM, once in their invoicing tool, once in a spreadsheet for weekly reporting. We built a connected workflow that captures the job once and pushes it everywhere automatically, saving the office manager roughly 12 hours a week — time now spent following up with customers instead of paperwork."
        }
      ]
    },
    {
      "kind": "table",
      "id": "pricing",
      "eyebrow": "Pricing",
      "title": "Fixed price. Fixed timeline. In writing.",
      "intro": "The exact price is set before any work begins, so there's no second negotiation once the build starts.",
      "head": ["Service", "What you get", "Timeline", "Price"],
      "rows": [
        ["Automation build", "A workflow built on our proven core, customised to how you run, connected to your tools and handed over.", "About 10 days and up", "$3,000 to $20,000 per build, by scope"],
        ["Klaros Partner", "Ongoing maintenance and small automations as your tools and volume change, with priority response.", "Monthly · cancel anytime", "From $1,500 per month"]
      ]
    },
    {
      "kind": "faq",
      "title": "Questions owners ask before they start.",
      "items": [
        { "q": "How is the price set?", "a": "On the diagnostic call we scope the workflow you need. The fixed price for your build is confirmed in writing before any work starts." },
        { "q": "How long does a build take?", "a": "About 10 days for a ready-made automation, longer for a custom build around your own systems. You get a timeline up front, not an open-ended estimate." },
        { "q": "What if we already use several tools?", "a": "That's the usual case. We connect your existing CRM, invoicing, scheduling and reporting tools rather than asking you to replace them." },
        { "q": "Do you maintain it afterwards?", "a": "Yes, through the Klaros Partner plan: ongoing tuning, small automations and priority support as your business changes." },
        { "q": "What do I need to prepare?", "a": "Nothing beyond a short call about how your operations run today. We map the process; you don't need to document it yourself." }
      ]
    }
  ],
  "closing": {
    "title": "Let's map out where your operations are leaking time",
    "body": "Book a diagnostic call. We'll look at your actual workflows and tell you what we'd automate first.",
    "cta": {
      "label": "Book a Call",
      "href": "/consult-signup"
    },
    "secondary": {
      "label": "See the AI Receptionist",
      "href": "/receptionist"
    }
  }
};
