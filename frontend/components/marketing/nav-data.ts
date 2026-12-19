/** One source for the public site's header menus and footer columns, so the two never drift apart. */
export interface NavLink {
  label: string;
  href: string;
  /** One line shown under the label in the header's drop-down panel. */
  hint?: string;
}

export interface NavGroup {
  /** The top-level link in the header. */
  label: string;
  href: string;
  /** Pages shown in the drop-down panel under it (none: a plain link). */
  items?: NavLink[];
}

export const HEADER_NAV: NavGroup[] = [
  {
    label: "Receptionist",
    href: "/receptionist",
    items: [
      { label: "Features", href: "/receptionist/features", hint: "Calls, texts, booking and routing" },
      { label: "How it works", href: "/receptionist/how-it-works", hint: "Live in about 15 minutes" },
      { label: "Integrations", href: "/receptionist/integrations", hint: "Calendar, CRM and more" },
      { label: "Solutions", href: "/solutions", hint: "Eight ways it helps your front desk" },
      { label: "Industries", href: "/industries", hint: "Set up for your kind of business" },
      { label: "ROI calculator", href: "/receptionist/roi", hint: "What missed calls cost you" },
    ],
  },
  {
    label: "Automation",
    href: "/automation",
  },
  {
    label: "Consultancy",
    href: "/consultancy",
    items: [
      { label: "Opportunity Audit", href: "/opportunity-audit", hint: "Fixed price, delivered in a week" },
      { label: "Fit check", href: "/fit-check", hint: "Three minutes, no obligation" },
    ],
  },
  { label: "Pricing", href: "/#pricing" },
  { label: "About", href: "/about" },
];

export interface FooterColumn {
  title: string;
  links: NavLink[];
}

export const FOOTER_COLUMNS: FooterColumn[] = [
  {
    title: "Services",
    links: [
      { label: "AI Receptionist", href: "/receptionist" },
      { label: "AI Automation", href: "/automation" },
      { label: "AI Consultancy", href: "/consultancy" },
      { label: "Opportunity Audit", href: "/opportunity-audit" },
      { label: "Pricing", href: "/#pricing" },
    ],
  },
  {
    title: "Receptionist",
    links: [
      { label: "Features", href: "/receptionist/features" },
      { label: "How it works", href: "/receptionist/how-it-works" },
      { label: "Integrations", href: "/receptionist/integrations" },
      { label: "Call forwarding", href: "/receptionist/forwarding" },
      { label: "FAQ", href: "/receptionist/faq" },
      { label: "ROI calculator", href: "/receptionist/roi" },
    ],
  },
  {
    title: "Solutions",
    links: [
      { label: "Answering service", href: "/solutions/answering" },
      { label: "Appointment scheduling", href: "/solutions/scheduling" },
      { label: "Message taking", href: "/solutions/messages" },
      { label: "Lead capture", href: "/solutions/leads" },
      { label: "After-hours calls", href: "/solutions/afterhours" },
      { label: "All solutions", href: "/solutions" },
    ],
  },
  {
    title: "Industries",
    links: [
      { label: "Clinics", href: "/industries/clinics" },
      { label: "Real estate", href: "/industries/realtors" },
      { label: "Legal", href: "/industries/legal" },
      { label: "Hospitality", href: "/industries/hospitality" },
      { label: "Home services", href: "/industries/hvac" },
      { label: "Medical tourism", href: "/industries/medical-tourism" },
      { label: "Dropshipping", href: "/industries/dropshipping" },
      { label: "All industries", href: "/industries" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Blog", href: "/blog" },
      { label: "AI vs human receptionist", href: "/receptionist/ai-vs-human" },
      { label: "Compliance", href: "/receptionist/compliance" },
      { label: "Compare: Smith.ai", href: "/compare/smith-ai" },
      { label: "Compare: Ruby", href: "/compare/ruby" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/about" },
      { label: "Contact", href: "/contact" },
      { label: "Security", href: "/security" },
      { label: "Privacy", href: "/privacy" },
      { label: "Terms of Use", href: "/terms" },
      { label: "Sign in", href: "/login" },
    ],
  },
];

export const CONTACT_EMAIL = "hello@meetklaros.com";
