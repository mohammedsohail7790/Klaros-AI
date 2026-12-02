import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  title: "AI Consultancy | Klaros AI",
  description: "An implementation partner for small businesses, building connected systems for operations, client acquisition, and brand visibility.",
};

export default function ConsultancyPage() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  "eyebrow": "Klaros AI Consultancy",
  "title": "We Don't Sell AI. We Install It.",
  "lead": "An implementation partner for small businesses — building connected systems for operations, client acquisition, and brand visibility. One direct point of contact, backed by a full AI engineering team.",
  "ctas": [
    {
      "label": "Book a Diagnostic Call",
      "href": "/contact"
    },
    {
      "label": "See the AI Receptionist",
      "href": "/receptionist"
    }
  ],
  "chips": [
    "No slide decks",
    "Production in weeks",
    "Outcome-obsessed"
  ],
  "blocks": [
    {
      "kind": "stats",
      "items": [
        {
          "value": "20",
          "label": "hrs/week reclaimed"
        },
        {
          "value": "3",
          "label": "systems connected"
        }
      ]
    },
    {
      "kind": "cards",
      "columns": 2,
      "eyebrow": "Why it matters",
      "title": "Most small businesses are running on manual work they don't have to do",
      "items": [
        {
          "title": "The gap",
          "body": "Every hour spent on repeat admin, unanswered leads, or a dormant social page is an hour that isn't going toward the work that actually grows the business. That's the gap the consultancy closes — with systems that stay running after we leave."
        }
      ]
    },
    {
      "kind": "cards",
      "eyebrow": "What We Build",
      "title": "Three systems. One connected operating layer.",
      "intro": "Each engagement is scoped around your business, but most of our work falls into three connected areas.",
      "items": [
        {
          "tag": "Efficiency",
          "title": "Operations Automation",
          "body": "We find the manual, repeatable work eating your team's time and hand it to AI — including your call handling with Klaros AI. Workflow & process automation · Document & data handling · AI receptionist & scheduling · Internal reporting & dashboards",
          "href": "/automation",
          "linkLabel": "Explore Operations"
        },
        {
          "tag": "Revenue",
          "title": "Client Acquisition & Growth",
          "body": "We build systems that find, qualify, and follow up with new customers — automatically, within seconds. AI lead generation & qualification · Instant lead follow-up systems · Sales outreach automation · CRM & pipeline integration"
        },
        {
          "tag": "Visibility",
          "title": "AI-Powered Brand & Social",
          "body": "We use AI to keep your business consistently visible, without it becoming another job on your plate. AI-assisted content & posting · Social media growth systems · Review & reputation management · On-brand messaging at scale"
        }
      ]
    },
    {
      "kind": "steps",
      "eyebrow": "How We Work",
      "title": "Every engagement starts the same way",
      "intro": "Map the real workflow. Build production systems. Measure outcomes — not activity.",
      "items": [
        {
          "title": "Diagnostic call",
          "body": "We trace where time and revenue leak — no jargon, no 40-slide deck. You leave with a clear priority list."
        },
        {
          "title": "Map, then build",
          "body": "Our AI engineer maps your actual operations and builds a working system in production — not a demo environment."
        },
        {
          "title": "One owner, full team",
          "body": "You work directly with one point of contact from scoping to delivery. A dedicated AI team builds behind the scenes."
        },
        {
          "title": "Measure & tune",
          "body": "Success is hours saved, leads generated, and revenue booked. If a system isn't delivering, we fix it or kill it."
        }
      ]
    },
    {
      "kind": "table",
      "eyebrow": "Why Klaros AI Consultancy",
      "title": "The alternative to slide decks and disconnected tools",
      "head": [
        "What you need",
        "Klaros AI Consultancy",
        "Doing it yourself",
        "Traditional agency"
      ],
      "rows": [
        [
          "Connected systems, not one-off tools",
          "One layer across ops, sales & social",
          "Disconnected apps, manual glue work",
          "Often siloed by department"
        ],
        [
          "Time to see it working",
          "Weeks, in production",
          "Ongoing trial and error",
          "Months of discovery phases"
        ],
        [
          "Who you talk to",
          "One direct point of contact, backed by a full AI team",
          "You, on top of everything else",
          "Account manager, junior team"
        ],
        [
          "Ongoing cost if it doesn't work",
          "No retainers for systems that don't deliver",
          "Your time, indefinitely",
          "Often locked into contracts"
        ]
      ]
    }
  ],
  "closing": {
    "title": "Let's map out where AI can move the needle in your business",
    "body": "Book a diagnostic call. No slide deck, no jargon — just a clear look at where you're losing time and revenue, and what we'd build first.",
    "cta": {
      "label": "Book Your Diagnostic Call",
      "href": "/contact"
    },
    "secondary": {
      "label": "See the AI Receptionist",
      "href": "/receptionist"
    }
  }
};
