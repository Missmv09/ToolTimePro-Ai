/**
 * Website leads as the platform admin reads them.
 *
 * Pure functions, no I/O: turns growth_leads rows, and the demo requests that
 * were saved to the contractors' `leads` table before the demo form was fixed,
 * into one list for /admin/leads.
 */

export interface WebsiteLead {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  trade: string | null;
  /** What they asked from: 'demo', 'compare', 'tool_calculator'... */
  source: string;
  sourceDetail: string | null;
  /** The page their latest form was sent from. */
  page: string | null;
  /** The page their first visit began on. */
  landingPage: string | null;
  /** Plain words for how they reached the site. */
  cameFrom: string;
  language: string | null;
  wantsTips: boolean;
  signedUp: boolean;
  timesInTouch: number;
  firstSeen: string;
  lastSeen: string;
}

type Row = Record<string, unknown>;

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.trim() : null;

const record = (value: unknown): Row =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Row) : {};

/** How they reached the site, in words. Campaign tags beat the referrer. */
export function describeOrigin(row: Row): string {
  const utmSource = text(row.utm_source);
  const campaign = text(row.utm_campaign);
  if (utmSource) return campaign ? `${utmSource} (${campaign})` : utmSource;
  if (text(row.gclid) || text(row.gbraid) || text(row.wbraid)) return 'Google ad';
  const referrer = text(row.referrer);
  if (referrer) {
    try {
      return new URL(referrer).hostname.replace(/^www\./, '');
    } catch {
      return referrer;
    }
  }
  return 'Direct or unknown';
}

export function fromGrowthLead(row: Row): WebsiteLead {
  const metadata = record(row.metadata);
  const touches = Array.isArray(metadata.touches) ? metadata.touches.map(record) : [];
  const latest = touches[touches.length - 1] ?? {};
  const firstSeen = String(row.first_seen_at ?? row.created_at ?? '');

  return {
    id: String(row.id),
    name: text(row.name),
    email: text(row.email),
    phone: text(metadata.phone),
    company: text(row.company_name),
    trade: text(row.trade),
    source: text(latest.source) ?? text(row.source) ?? 'unknown',
    sourceDetail: text(latest.source) ? text(latest.source_detail) : text(row.source_detail),
    page: text(latest.page),
    landingPage: text(row.landing_page),
    cameFrom: describeOrigin(row),
    language: text(metadata.language),
    wantsTips: row.marketing_consent === true && !row.unsubscribed_at,
    signedUp: Boolean(row.converted_company_id),
    timesInTouch: Math.max(touches.length, 1),
    firstSeen,
    lastSeen: String(row.last_seen_at ?? firstSeen),
  };
}

/** A demo request from before the fix: no page or origin was recorded. */
export function fromOldDemoRequest(row: Row): WebsiteLead {
  const createdAt = String(row.created_at ?? '');
  return {
    id: `old-${String(row.id)}`,
    name: text(row.name),
    email: text(row.email),
    phone: text(row.phone),
    company: null,
    trade: null,
    source: 'demo',
    sourceDetail: text(row.service_requested),
    page: null,
    landingPage: null,
    cameFrom: 'Not recorded',
    language: null,
    wantsTips: false,
    signedUp: false,
    timesInTouch: 1,
    firstSeen: createdAt,
    lastSeen: createdAt,
  };
}

/** One list, newest first. Someone in both places appears once. */
export function buildWebsiteLeads(growthRows: Row[], oldRows: Row[]): WebsiteLead[] {
  const current = growthRows.map(fromGrowthLead);
  const known = new Set(current.map((lead) => lead.email?.toLowerCase()).filter(Boolean));
  const old = oldRows
    .map(fromOldDemoRequest)
    .filter((lead) => !lead.email || !known.has(lead.email.toLowerCase()));
  return [...current, ...old].sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
}

const SOURCE_LABELS: Record<string, string> = {
  tool_final_wage: 'Final wage tool',
  tool_calculator: 'Pay calculator tool',
  tool_checklist: 'Compliance checklist tool',
  tool_classification: 'Worker classification tool',
  newsletter: 'Newsletter',
  blog: 'Blog',
  pricing: 'Pricing page',
  demo: 'Demo',
  compare: 'Comparison page',
  home: 'Home page',
  industry: 'Trade page',
};

/** 'demo' + 'estimator_demo' -> "Demo: estimator". */
export function describeSource(lead: Pick<WebsiteLead, 'source' | 'sourceDetail'>): string {
  const label = SOURCE_LABELS[lead.source] ?? lead.source;
  const detail = lead.sourceDetail?.replace(/_demo$/, '').replace(/[_-]/g, ' ');
  return detail ? `${label}: ${detail}` : label;
}
