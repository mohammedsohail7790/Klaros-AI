import type { Metadata } from "next";
import ServicePage, { type ServicePageProps } from "@/components/marketing/ServicePage";

export const metadata: Metadata = {
  alternates: { canonical: "/receptionist" },
  title: "AI Receptionist",
  description: "Klaros AI answers every call 24/7, books appointments, captures leads, and routes emergencies, automatically.",
};

export default function ReceptionistPage() {
  return <ServicePage {...PAGE} />;
}

const PAGE: ServicePageProps = {
  "eyebrow": "14-Day Free Trial — No Credit Card Required",
  "title": "Your Business Deserves an AI That Never Sleeps",
  "lead": "Klaros AI answers every call 24/7, books appointments, captures leads, and routes emergencies — automatically. Starting at $39/month. One call can pay for 6 months.",
  "chips": [
    "Free 14-day trial",
    "No credit card",
    "Live in 15 minutes",
    "Cancel anytime"
  ],
  "service": {
    "name": "Klaros AI Receptionist",
    "description": "A 24/7 AI voice agent that answers every call in English and Spanish, books appointments, captures leads and routes urgent cases to your team.",
    "offers": [
      { "name": "Essential", "description": "250 minutes included, $0.20/min overage.", "price": "39" },
      { "name": "Professional", "description": "750 minutes included, $0.15/min overage, 3 phone numbers.", "price": "149" }
    ]
  },
  "ctas": [
    {
      "label": "Get My AI Receptionist",
      "href": "/contact"
    },
    {
      "label": "See How It Works",
      "href": "#features"
    }
  ],
  "blocks": [
    {
      "kind": "stats",
      "items": [
        {
          "value": "24/7",
          "label": "Always Answering"
        },
        {
          "value": "$39",
          "label": "Starting / Month"
        },
        {
          "value": "27",
          "label": "Industries Served"
        },
        {
          "value": "15min",
          "label": "Setup Time"
        }
      ]
    },
    {
      "kind": "ticks",
      "items": [
        "1 emergency call covers months of service",
        "100% AI — zero live agents",
        "Go live in under 15 minutes",
        "English + Spanish on every plan",
        "Spam calls never charged",
        "Books appointments automatically",
        "Connects to 5,000+ apps",
        "Call recording off by default — your choice"
      ]
    },
    {
      "kind": "cards",
      "eyebrow": "The ROI Is Obvious",
      "title": "One Call Can Pay for 6+ Months of Service",
      "intro": "Every missed call is money walking to your competitor. Klaros AI ensures every call is answered, every lead captured, every appointment booked — while you're doing the actual work.",
      "items": [
        {
          "title": "Plumbing Emergency",
          "body": "Average emergency job: $800–$2,400. Essential plan costs $39/month. One call = 20+ months covered."
        },
        {
          "title": "Real Estate Consultation",
          "body": "One home sale: $10,000+ commission. A single missed showing request can cost you everything."
        },
        {
          "title": "Law Firm Intake",
          "body": "Average case: $3,000–$25,000. Professional plan at $149/month pays for itself in hours."
        }
      ]
    },
    {
      "kind": "example",
      "title": "What a call looks like",
      "lines": [
        {
          "who": "event",
          "text": "Incoming Call — (555) 847-2931"
        },
        {
          "who": "caller",
          "text": "My pipe just burst — water's flooding everywhere!"
        },
        {
          "who": "agent",
          "text": "I'm Klaros AI, your AI receptionist. Is water actively flooding right now?"
        },
        {
          "who": "caller",
          "text": "Yes! The basement!"
        },
        {
          "who": "agent",
          "text": "Marking as emergency — alerting your on-call tech now. Confirming 1402 Oak Street?"
        },
        {
          "who": "event",
          "text": "Emergency dispatched → Technician en route"
        }
      ]
    },
    {
      "kind": "cards",
      "id": "features",
      "eyebrow": "Core Features",
      "title": "Everything a Great Receptionist Does — Without the Payroll",
      "intro": "All core features on every plan. No add-ons. No surprises.",
      "items": [
        {
          "title": "24/7 Answering Service",
          "body": "Instant answer every time — no hold music, no voicemail. 365 days a year including holidays."
        },
        {
          "title": "Appointment Scheduling",
          "body": "Books, reschedules, and cancels automatically. Syncs with Google Calendar, Calendly, Outlook."
        },
        {
          "title": "Lead Capture & Qualification",
          "body": "Custom questions, instant scoring. Only talk to the calls worth your time."
        },
        {
          "title": "Message Taking",
          "body": "Full transcript + summary to email and SMS within seconds of every call ending."
        },
        {
          "title": "Smart Call Routing",
          "body": "Emergency? Instant SMS to your on-call team. Routine? Logged and handled automatically."
        },
        {
          "title": "Spam Blocking",
          "body": "Drops spam in seconds. You never pay for robocalls or solicitors. Zero tolerance."
        },
        {
          "title": "Bilingual (EN + ES)",
          "body": "English and Spanish on every plan. Auto-detects caller language. Never lose a customer."
        },
        {
          "title": "After Hours Rules",
          "body": "Custom greetings and routing for after-hours, weekends, and holidays. You set the rules."
        },
        {
          "title": "5,000+ Integrations",
          "body": "Native HubSpot, Salesforce, Calendly, Google Calendar. Plus Zapier for everything else."
        }
      ]
    },
    {
      "kind": "list",
      "eyebrow": "Works With Your Stack",
      "title": "Connect to Every Tool You Already Use",
      "intro": "Forward calls in minutes from any carrier. Sync with your CRM, calendar, and job management software automatically.",
      "items": [
        "RingCentral",
        "Nextiva",
        "Vonage",
        "Google Voice",
        "Verizon",
        "AT&T",
        "T-Mobile",
        "Grasshopper",
        "HubSpot",
        "Salesforce",
        "Google Calendar",
        "Calendly",
        "Outlook",
        "Pipedrive",
        "Zoho CRM",
        "Zapier",
        "ServiceTitan",
        "Housecall Pro",
        "Jobber",
        "Acuity",
        "Setmore",
        "Clio",
        "MyCase",
        "Buildium",
        "AppFolio",
        "Follow Up Boss"
      ]
    },
    {
      "kind": "cards",
      "columns": 2,
      "eyebrow": "Customize Your AI Agent",
      "title": "Give Your Receptionist a Name, a Voice, and Your Rules",
      "intro": "Name your agent, pick its tone, write its greeting, and set exactly what it should and shouldn't say — all from your dashboard, no developer required. Changes go live on the next call.",
      "items": [
        {
          "title": "Then, it lands in your inbox",
          "body": "No need to check the dashboard after every call. Klaros AI emails you the details — who called, what they needed, and what got booked — automatically."
        }
      ]
    },
    {
      "kind": "pricing",
      "id": "pricing",
      "eyebrow": "Simple Pricing",
      "title": "Transparent. No Surprises. No Hidden Fees.",
      "intro": "Start free for 14 days. No credit card required. Save 20% annually.",
      "plans": [
        {
          "name": "Essential",
          "price": "$39/mo",
          "detail": "250 min included · $0.20/min overage",
          "features": [
            "24/7 AI Receptionist",
            "Bilingual EN + ES",
            "Appointment Booking",
            "Email Summaries",
            "Spam Blocking",
            "CRM Integration",
            "Custom AI Voice"
          ],
          "cta": {
            "label": "Start Free Trial",
            "href": "/contact"
          }
        },
        {
          "name": "Professional",
          "price": "$149/mo",
          "detail": "750 min included · $0.15/min overage",
          "badge": "Most Popular",
          "features": [
            "Everything in Essential",
            "CRM Integration (HubSpot, Salesforce)",
            "Native Calendar Sync",
            "Custom AI Voice Training",
            "3 Phone Numbers"
          ],
          "cta": {
            "label": "Start Free Trial",
            "href": "/contact"
          }
        }
      ]
    },
    {
      "kind": "cards",
      "eyebrow": "27 Industries",
      "title": "Built Specifically for Your Industry",
      "intro": "Pre-configured intake flows, industry-specific questions, smart routing. Ready in minutes.",
      "items": [
        {
          "title": "Agencies",
          "body": "Client intake, project inquiries"
        },
        {
          "title": "Beauty Salons",
          "body": "Stylist booking, reschedules"
        },
        {
          "title": "Education",
          "body": "Enrollment, class scheduling"
        },
        {
          "title": "Electricians",
          "body": "Emergency triage, service booking"
        },
        {
          "title": "Finance & Accounting",
          "body": "Client intake, appointment booking"
        },
        {
          "title": "Floor Installers",
          "body": "Estimate booking, project scheduling"
        },
        {
          "title": "Home Cleaning",
          "body": "Recurring bookings, quotes"
        },
        {
          "title": "Home Inspectors",
          "body": "Deadline-aware scheduling"
        },
        {
          "title": "Home Services",
          "body": "General service call routing"
        },
        {
          "title": "HVAC",
          "body": "Emergency dispatch, seasonal routing"
        },
        {
          "title": "Insurance Agents",
          "body": "Quote intake, claims escalation"
        },
        {
          "title": "Landscapers",
          "body": "Seasonal routing, estimate booking"
        },
        {
          "title": "Legal Firms",
          "body": "Consultation booking, intake"
        },
        {
          "title": "Locksmiths",
          "body": "Lockout dispatch, key services"
        },
        {
          "title": "Massage Therapists",
          "body": "Session booking, new client intake"
        },
        {
          "title": "Mortgage Brokers",
          "body": "Timeline-based lead priority"
        },
        {
          "title": "Movers",
          "body": "Local/long-distance, estimate booking"
        },
        {
          "title": "Nail Salons",
          "body": "Group bookings, walk-in waits"
        },
        {
          "title": "Pest Control",
          "body": "Emergency removal, recurring plans"
        },
        {
          "title": "Plumbing",
          "body": "24/7 emergencies, job dispatch"
        },
        {
          "title": "Pool Services",
          "body": "Maintenance scheduling, emergency repairs"
        },
        {
          "title": "Realtors",
          "body": "Showing requests, lead qualification"
        },
        {
          "title": "Retail & E-commerce",
          "body": "Order status, customer support"
        },
        {
          "title": "Roofers",
          "body": "Storm damage, inspection scheduling"
        },
        {
          "title": "Staffing & Hiring",
          "body": "Candidate screening, scheduling"
        },
        {
          "title": "Transportation & Logistics",
          "body": "Dispatch, shipment tracking"
        },
        {
          "title": "Veterinary",
          "body": "Urgent triage, appointment booking"
        }
      ]
    },
    {
      "kind": "quotes",
      "eyebrow": "Customer Stories",
      "title": "Real Businesses. Real Results.",
      "items": [
        {
          "quote": "Recovered $4,200 in emergency plumbing jobs in the first month. Klaros AI paid for itself in week one. My customers don't even know they're talking to AI.",
          "name": "Mike Thompson",
          "role": "Mike's Plumbing — Austin, TX"
        },
        {
          "quote": "We were missing 40% of calls while in court. Now every potential client gets a professional response at 2am. Closed 3 new cases in the first month from after-hours calls alone.",
          "name": "Sarah Chen",
          "role": "Chen & Associates Law — Houston, TX"
        },
        {
          "quote": "Books 30 new clients a month that I would have missed. Saves 15 hours a week and costs a fraction of a part-time employee. Best investment I've made for my salon.",
          "name": "Jessica Reyes",
          "role": "Luxe Salon — Miami, FL"
        }
      ]
    },
    {
      "kind": "gallery",
      "eyebrow": "See it live",
      "title": "Real screens from the Klaros AI dashboard.",
      "intro": "Every call the AI receptionist takes becomes a lead here automatically, and every booking lands straight on your calendar.",
      "items": [
        { "src": "/screenshots/dashboard/overview.png", "alt": "Klaros AI leads dashboard with calls automatically turned into leads" },
        { "src": "/screenshots/dashboard/calendar.png", "alt": "Klaros AI calendar showing appointments booked by the AI receptionist" }
      ]
    },
    {
      "kind": "faq",
      "title": "Frequently Asked Questions",
      "items": [
        {
          "q": "What is Klaros AI and how does it work?",
          "a": "Klaros AI is a 100% automated AI receptionist. When a customer calls your number, our AI answers instantly. It listens, understands natural speech, asks qualifying questions, schedules appointments, answers FAQs, and takes messages. No live agents. No humans."
        },
        {
          "q": "Do you use live agents?",
          "a": "No. Zero live agents. Every call is handled entirely by our AI. If a call requires a human, the AI takes a detailed message and immediately notifies you via SMS or email."
        },
        {
          "q": "Do I have to tell callers they're speaking with AI?",
          "a": "Yes, for commercial use in most US jurisdictions. Klaros AI handles this automatically. Our AI says: \"Hi, you've reached [Your Business]. I'm Klaros AI, an AI receptionist. How can I help you today?\" AI disclosure can be optionally disabled — but only after signing an indemnity form accepting full legal responsibility."
        },
        {
          "q": "Do you offer a free trial?",
          "a": "Yes. 14-day free trial on Essential and Professional. No credit card required. Try free. If you don't love it, cancel. You never pay a cent."
        },
        {
          "q": "Is there a setup fee?",
          "a": "No. Setup is free. You can be live in under 15 minutes."
        },
        {
          "q": "Do I pay for spam calls?",
          "a": "No. Our AI detects and drops spam within seconds. You are never charged for spam or robocalls."
        },
        {
          "q": "Do you offer call recording?",
          "a": "Yes, but it's off by default. If you'd like it enabled, we can turn it on for your account — the AI will inform callers and only records with their consent. Recordings are encrypted and automatically deleted after 30 days."
        },
        {
          "q": "Can I cancel anytime?",
          "a": "Yes. Monthly plans: 7 days' notice. Annual plans: non-refundable after 14 days, but you can cancel future renewal."
        }
      ]
    }
  ],
  "closing": {
    "title": "Your Competitors Are Answering. Are You?",
    "body": "Set up in 15 minutes. 14-day free trial. No credit card. No risk. One call can pay for months.",
    "cta": {
      "label": "Get My AI Receptionist",
      "href": "/contact"
    },
    "secondary": {
      "label": "View Pricing",
      "href": "#pricing"
    }
  }
};
